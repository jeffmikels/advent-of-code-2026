import { Point } from './helpers';
import { logger } from './main';

const _triads = new Map<string, Triad>();
const _triadgroups: Set<TriadGroup> = new Set();
const _triadCallbacks = new Map<string, () => void>();
const _lines: Map<string, Line> = new Map();
const _vectors: Map<string, Vector> = new Map();
const _groups: Map<number, VectorGroup> = new Map();
const _distances: Map<string, number> = new Map();
const _polygons: Map<string, Polygon> = new Map();
const _offset_cache: Map<string, Point> = new Map();
const _offset_fn: Map<string, PointFunction> = new Map();

// function getTriadGroup(s: string[]) {
//   const id = [a, mid, b].join(':');
//   return _triads.getOrInsert(id, new Triad(a, mid, b));
// }

export function getOffset(name: string): Point | null {
  // check the offset cache
  let o: Point | null | undefined = _offset_cache.get(name);
  if (o) return o;

  // check the saved vectors
  let v: Vector | undefined = _vectors.get(name);
  if (v && v.group && v.offset && v.group.offset) {
    const p = v.position!;
    _offset_cache.set(name, p);
    return p;
  }

  let ofn = _offset_fn.get(name);
  if (ofn) o = ofn();
  if (o) {
    _offset_cache.set(name, o);
  }
  return o ?? null;
}
export function setOffsetFunction(name: string, ofn: PointFunction) {
  _offset_fn.set(name, ofn);
}

export function resetVectorData() {
  _triads.clear();
  _triadCallbacks.clear();
  _triadgroups.clear();
  _lines.clear();
  _vectors.clear();
  _groups.clear();
  _distances.clear();
  _polygons.clear();
  _offset_cache.clear();
  _offset_fn.clear();
}

// a triad is a special case of a vector group?
export class Triad {
  static all() {
    return _triads;
  }

  id: string;

  // other string ids for callback names relevant to this triad
  amid: string;
  bmid: string;
  ab: string;

  a: Vector;
  b: Vector;
  mid: Vector;

  // slope: number | undefined; // if we can figure out a slope
  // distance: number | undefined;

  constructor(a: string, mid: string, b: string) {
    const ab = [a, b].toSorted();
    this.id = [ab[0], mid, ab[1]].join(':');
    this.ab = ab.join(':');
    this.amid = [a, mid].toSorted().join(':');
    this.bmid = [b, mid].toSorted().join(':');

    const va = Vector.withUnknownOffset(a);
    const vb = Vector.withUnknownOffset(b);
    const vmid = Vector.withUnknownOffset(mid);
    this.a = _vectors.getOrInsert(a, va);
    this.b = _vectors.getOrInsert(b, vb);
    this.mid = _vectors.getOrInsert(mid, vmid);

    if (!this.a.offset) {
      this.a.offset = () => {
        let ao = getOffset(a);
        if (!ao) {
          let bo = getOffset(b);
          let mo = getOffset(mid);
          if (bo && mo) {
            ao = Point.otherside(bo, mo);
            _offset_cache.set(a, ao);
          }
        }
        return ao;
      };
    }
    if (!this.b.offset) {
      this.b.offset = () => {
        let bo = getOffset(b);
        if (!bo) {
          let ao = getOffset(a);
          let mo = getOffset(mid);
          if (ao && mo) {
            bo = Point.otherside(ao, mo);
            _offset_cache.set(b, bo);
          }
        }
        return bo;
      };
    }
    if (!this.mid.offset) {
      this.mid.offset = () => {
        let mo = getOffset(mid);
        if (!mo) {
          let bo = getOffset(b);
          let ao = getOffset(a);
          if (bo && ao) {
            mo = Point.between(ao, bo);
            _offset_cache.set(mid, mo);
          }
        }
        return mo;
      };
    }
  }

  has(s: string): boolean {
    return this.a.name === s || this.b.name === s || this.mid.name === s;
  }
}

// a triad group is a collection of triads that
// share at least one vector name but we don't know ordering
export class TriadGroup {
  static all() {
    return _triadgroups;
  }
  names: Set<string> = new Set();
  triads: Set<Triad> = new Set();

  static with(t: Triad) {
    const tg = new TriadGroup();
    tg.#push(t, true);
    return tg;
  }

  #push(t: Triad, force = false): boolean {
    const [a, mid, b] = [t.a.name, t.mid.name, t.b.name];
    // make sure we have at least one of these vectors already

    const can_add = this.has(a) || this.has(mid) || this.has(b);
    if (!can_add && !force) return false;
    this.names.add(a);
    this.names.add(mid);
    this.names.add(b);
    this.triads.add(t);
    this.names.add(t.id);
    return true;
  }

  push(t: Triad): boolean {
    if (!this.#push(t)) return false;

    const [a, mid, b] = [t.a.name, t.mid.name, t.b.name];

    // // look for other triad groups to merge
    // const others = _triadgroups.values().filter((tg) => tg.has(a) || tg.has(mid) || tg.has(b));
    // for (const other of others) {
    //   this.mergeOther(other);
    // }

    return true;
  }

  has(s: string): boolean {
    return this.names.has(s);
  }

  // mergeOther(tg: TriadGroup) {
  //   if (tg === this) return;
  //   for (const t of tg.triads) {
  //     this.#push(t);
  //   }
  //   _triadgroups.delete(tg.id);
  // }
}

export class LinePoint {
  vector: Vector;
  name: string;
  distance: number;
  constructor(v: Vector, d: number = 1 / 2) {
    this.vector = v;
    this.name = v.name;
    this.distance = d;
  }
}

// a Polygon is a vector group that doesn't
export class Polygon {
  triads: Set<Triad> = new Set();
  points: string[] = [];
  constructor(t: Triad) {
    this.triads.add(t);
    this.points.push(t.a.name, t.mid.name, t.b.name);
  }

  try_add(t: Triad) {}
}

// for when we can put triads together into a line
export class Line {
  static all() {
    return _lines;
  }
  id: string;
  basis: number = 1;
  triads: Triad[] = [];
  points: LinePoint[] = [];

  origin: Vector;

  constructor(t: Triad) {
    this.id = t.id;
    this.origin = t.mid;
    this.triads = [t];
    this.points = [new LinePoint(t.a, -0.5), new LinePoint(t.mid, 0), new LinePoint(t.b, 0.5)];
    _lines.set(this.id, this);
  }

  getPoint(name: string): { index: number; p: LinePoint } | undefined {
    const idx = this.points.findIndex((e) => e.name == name);
    if (idx > -1) return { index: idx, p: this.points[idx]! };
    return undefined;
  }

  try_insert(t: Triad): boolean {
    const { a, mid, b } = t;
    const [aname, midname, bname] = [a.name, mid.name, b.name];

    // do we already have this triad?
    if (this.triads.find((test) => test.id == t.id)) {
      return false;
    }

    // get the current order of the vectors
    let alp = this.getPoint(aname);
    let mlp = this.getPoint(midname);
    let blp = this.getPoint(bname);

    const found_count = [alp, mlp, blp].filter(Boolean).length;

    // we can only guarantee the incoming triad is colinear with this line
    // if two incoming vectors match two existing vectors
    if (found_count == 2) {
      // we can insert the new element into this line!
      // but we also need to know which order is correct.
      // the incoming triad has a, mid, b
      // but the existing line might have b, mid, a
      const order_correct =
        (alp && blp && alp.index < blp.index) ||
        (alp && mlp && alp.index < mlp.index) ||
        (mlp && blp && mlp.index < blp.index);

      // the incoming values have a different ordering than the line we have now
      // so flip the incoming triad to honor what we currently have
      if (!order_correct) {
        // swap the triad
        const tmp = t.a;
        t.a = t.b;
        t.b = tmp;

        // swap our local vectors
        const tmp2 = alp;
        alp = blp;
        blp = tmp2;
      }

      const ap = alp?.p;
      const mp = mlp?.p;
      const bp = blp?.p;

      let lp: LinePoint | undefined;
      if (ap && mp) {
        const d = mp.distance - ap.distance;
        // the new point b is on the other side of mid
        lp = new LinePoint(b, mp.distance + d);
      } else if (bp && mp) {
        // this is going in the reverse direction, so we use negative distance compared to a & m
        const d = bp.distance - mp.distance;
        lp = new LinePoint(b, mp.distance - d);
      } else if (ap && bp) {
        const d = (ap.distance + bp.distance) / 2;
        lp = new LinePoint(mid, d);
      }
      if (lp) {
        _lines.delete(this.id);
        this.triads.push(t);
        this.points.push(lp);
        this.id = this.triads
          .map((t) => t.id)
          .toSorted()
          .join('::');
        _lines.set(this.id, this);
        this.sort();
        this.checkPoints();
        return true;
      }
    }

    // in order to get the new triad into a line, we need to match at least
    // two of the incoming items to the existing items.
    return false;
  }

  // the b point must always have a higher value than a
  sort() {
    this.points.sort((a, b) => a.distance - b.distance);
  }

  // flip the ordering of the line
  flip() {
    // for every item in the line, flip around the origin by multiplying the distance by -1
    // and then resort the points
    for (const p of this.points) {
      p.distance *= -1;
    }
    this.sort();
  }

  has(s: string): boolean {
    return this.triads.some((t) => t.has(s));
  }

  checkPoints() {
    // are all of these points already in the same vectorgroup?
    const vg = this.points[0]?.vector?.group;
    if (vg && this.points.every((p) => p.vector.group == vg)) {
      // every item in this line is already in a shared group, nothing to do
      return;
    }

    // if any two are in the same vector group already
    // then, all of them can go into that vector group
    let done: boolean = false;
    for (let i = 0; i < this.points.length - 1; i++) {
      const lp1 = this.points[i]!;
      for (let j = i + 1; j < this.points.length; j++) {
        const lp2 = this.points[j]!;
        const v1 = lp1.vector;
        const v2 = lp2.vector;

        const o1 = v1.offset;
        const o2 = v2.offset;
        const g1 = v1.group;
        const g2 = v2.group;

        // if these two vectors have the same group, they should also have offsets
        // and indicate that the entire line can also be placed in the group.
        if (o1 && o2 && g1 && g1 === g2) {
          // now, get the real distance between v1 and v2
          // the dx, dy needed to go from v1 to v2
          const { dx, dy } = o1.offsetTo(o2);
          const d = Math.sqrt(dx ** 2 + dy ** 2); // real distance
          // all the items can go into the vector group shared by lp1 and lp2
          // make v1 the new origin of this line
          this.shiftOriginTo(lp1);

          // now that we know the distance from lp1 to lp2, we can calculate the
          // size basis for the entire line
          const sizefactor = lp2.distance - lp1.distance;
          this.basis = d / sizefactor;

          const y_ratio = dx == 0 ? 1 : dy / dx;
          const x_ratio = dy == 0 ? 1 : dx / dy;
          for (const lp of this.points) {
            if (lp.vector.group === g1) continue; // already in the group
            if (!this.origin.offset) continue; // offsets aren't known
            // how far away?
            const d = lp.distance * this.basis;
            const dx = d * x_ratio;
            const dy = d * y_ratio;

            lp.vector.offset = new Point(this.origin.offset.x + dx, this.origin.offset.y + dy);
            g1.add(lp.vector);
          }

          done = true;
          break;
        }
      }
      if (done) break;
    }
  }

  shiftOriginTo(lp: LinePoint) {
    if (this.origin === lp.vector) return; // already the origin
    // all we need to do is recompute the distances.
    const d = lp.distance;
    // recalculate the distances
    for (const p of this.points) {
      p.distance -= d;
    }
    this.origin = lp.vector;
    this.sort();
  }
}

export class Vertex {
  name: string;
  polygon: Polygon;
  constructor(name: string, x: number, y: number, polygon: Polygon) {
    this.name = name;
    this.polygon = polygon;
  }
}

type PointFunction = () => Point | null;
const emptypoint = new Point(0, 0);

export class Vector {
  static all() {
    return _vectors;
  }

  static distances() {
    return _distances;
  }

  name: string;
  group: VectorGroup | undefined;

  static withUnknownOffset(name: string) {
    const v = new Vector(name, 0, 0);
    v.offset = null;
    return v;
  }

  constructor(name: string, x: number, y: number, group: VectorGroup | undefined = undefined) {
    this.name = name;
    this.group = group;
    this.offset = new Point(x, y);
  }

  #off_fn: PointFunction | null = null;
  #offset: Point | null = null;
  get offset(): Point | null {
    if (this.#offset) return this.#offset;
    if (this.#off_fn) {
      this.#offset = this.#off_fn();
    }
    return this.#offset;
  }

  set offset(o: Point | PointFunction | null) {
    if (typeof o == 'function') {
      this.#off_fn = o;
      this.#offset = this.#off_fn();
    } else {
      this.#off_fn = null;
      this.#offset = o;
    }
  }

  get position(): Point | null {
    // if (!this.group?.offset) return null;
    const o = this.offset;
    if (!o) return null;
    const { x: dx = 0, y: dy = 0 } = (this.group?.offset as Point) ?? {};
    const { x: ox = 0, y: oy = 0 } = (this.group?.origin.offset as Point) ?? {};
    return new Point(ox + dx + o.x, oy + dy + o.y);
  }

  addrelative(other: string, dx: number, dy: number) {
    return this.group?.addrelation(this.name, other, dx, dy);
  }

  plus(other: Vector): Point {
    if (!this.offset || !other.offset) {
      throw new Error('vectors without offsets cannot be added together');
    }
    return this.offset?.translated(other.offset.x, other.offset.y);
  }

  toString(): string {
    return this.group?.toString() ?? '-no-group-' + ':' + this.toPartialString();
  }
  toPartialString(): string {
    return `${this.name}:` + this.offset ? [this.offset!.x, this.offset!.y].join(',') : ' unknown';
  }
  distanceTo(other: Vector): number | undefined {
    let r: number | undefined = undefined;
    if (this.group && this.group === other.group && this.offset && other.offset) {
      const id = [this.name, other.name].toSorted().join(':');
      r = _distances.get(id);
      if (r) return r;

      const { dx, dy } = this.offset.offsetTo(other.offset);
      const d = Math.sqrt(dx ** 2 + dy ** 2);
      _distances.set(id, d);
      r = d;
    }
    return r;
  }
}

export class KnownVector extends Vector {
  override group: VectorGroup;
  #offset: Point = new Point(0, 0);
  constructor(name: string, x: number, y: number, group: VectorGroup) {
    super(name, x, y, group);
    this.group = group;
  }
  override get offset(): Point {
    return this.#offset;
  }
}

export function getVector(name: string) {
  // make sure a vector group with this name exists
  const g = getVectorGroup(name);
  return _vectors.get(name)!;
}

export function getVectorGroup(name: string) {
  const r = _groups.values().find((g) => g.has(name));
  if (r) return r;
  const g = new VectorGroup(name);
  _groups.set(g.id, g);
  return g;
}

// return the vector groups that have this name
export function findVectorGroup(name: string): VectorGroup | undefined {
  return _groups.values().find((g) => g.has(name));
}

export function setVectorRelationship(from: string, to: string, dx: number, dy: number) {
  const fgroup = findVectorGroup(from);
  const tgroup = findVectorGroup(to);

  // the vector group will automatically merge if it can, so we only need to assign one
  if (fgroup) {
    fgroup.addrelation(from, to, dx, dy);
  } else if (tgroup) {
    tgroup.addrelation(to, from, -dx, -dy);
  } else {
    // this pairing needs a new vectorgroup, so the first node is the origin
    const g = getVectorGroup(from);
    g.addrelation(from, to, dx, dy);
  }
}

export function setTriad(a: string, mid: string, b: string) {
  if (a == 'RRJ' || b == 'RRJ' || mid == 'RRJ') {
    console.log();
  }
  let t = new Triad(a, mid, b);
  t = _triads.getOrInsert(t.id, t);
  const seen = new Set<TriadGroup>();
  const tgs = _triadgroups
    .values()
    .filter((e) => e.has(a) || e.has(b) || e.has(mid))
    .toArray();

  let used = false;
  for (const tg of tgs) {
    if (seen.has(tg)) continue;
    used = true;
    seen.add(tg);
    tg.push(t);
  }
  if (!used) {
    const tg = TriadGroup.with(t);
    _triadgroups.add(tg);
  }

  processTriad(a, mid, b);
}

export function processTriad(a: string, mid: string, b: string) {
  // now, we try to process this triad as much as we can

  if (mid == 'RRJ' || mid == 'X') {
    logger.log();
  }

  // first, get the triad... it should already be in the system
  let t = new Triad(a, mid, b); // computes the id for us
  t = _triads.getOrInsert(t.id, t);

  // next, see if this triad extends any known lines
  const lines = _lines.values().filter((l) => l.has(a) || l.has(b) || l.has(mid));
  let found = false;
  for (const l of lines) {
    found ||= l.try_insert(t);
  }
  if (!found) {
    // will insert itself into the global lines
    new Line(t);
  }

  // let's see if any of these elements are in any vectorgroups
  let ag = findVectorGroup(a);
  let midg = findVectorGroup(mid);
  let bg = findVectorGroup(b);

  let found_count = [ag, midg, bg].filter(Boolean).length;
  if (found_count < 2) {
    // I don't know how to deal with this yet.
    // one of the items is in a vector group, but we can't
    // compute relative values from it to the other items yet
    logger.log(`Processing:`, t.id, `but found`, found_count, `vector groups.`);
    // register a callback for each pair, and for an unknown offset
    const cb = () => {
      // delete the callbacks first before attempting a reprocess
      for (const c of [a, b, mid, t.ab, t.amid, t.bmid]) {
        _triadCallbacks.delete(c);
      }
      processTriad(a, mid, b);
    };
    for (const c of [a, b, mid, t.ab, t.amid, t.bmid]) {
      _triadCallbacks.set(c, cb);
    }
  }

  // two items are in a vector group, add the third
  let used = false;
  let all_the_same = ag == bg && bg == midg;
  if (found_count >= 2 && !all_the_same) {
    // easy logic -- two are known in the same group, add the third
    // if a vector group changes, be sure to reload
    // since the previous instance might have been merged & deleted
    if (ag && ag === bg) {
      used = true;
      // a and b are in the same group, put mid in there now
      ag.addbetween(mid, a, b);
      // reload the mid group
      midg = findVectorGroup(mid);
    } else if (ag && ag === midg) {
      used = true;
      // a and mid are in the same group
      ag.addotherside(b, mid, a);
      // reload the b group
      bg = findVectorGroup(b);
    } else if (bg && bg === midg) {
      used = true;
      // mid and b are in the same group
      bg.addotherside(a, mid, b);
      // reload the a group
      ag = findVectorGroup(a);
    }

    if (!used) {
      // if we are here, then all the vector groups are distinct
      logger.log(`Processing:`, t.id, `but found only disjointed groups`);
      logger.log(a, mid, b);
      logger.log(ag?.origin.name, midg?.origin.name, bg?.origin.name);
      // do any of these groups have absolute positions?
      const offsets: (Point | undefined)[] = [ag?.offset, midg?.offset, bg?.offset];
      // if two of them have
      if (offsets.filter(Boolean).length) {
        logger.log(
          'one of the groups has absolute position!',
          offsets.map((p) => p?.toString()),
        );
      }
      logger.log(`What do we do when we have two disjoint vector groups for a triad?`);
    }
    found_count = 3;
  }

  if (found_count === 3) {
  }

  // also check to see if any triad groups need to get merged

  // second logic -- if the items are in different groups, can we join them?
  return used;
}

export function checkTriads() {
  // get all the triads and make sure they are all in groups
  for (const t of _triads.values()) {
    // Can we compute valid distances for the triads vectors?

    const abd = _distances.get(t.ab) ?? t.a.distanceTo(t.b);
    const amd = _distances.get(t.amid) ?? t.a.distanceTo(t.mid);
    const bmd = _distances.get(t.bmid) ?? t.b.distanceTo(t.mid);
    const side = amd || bmd;

    // if we know any one of these distances, we know all of them
    if (abd) {
      _distances.set(t.ab, abd);
      _distances.set(t.amid, abd / 2);
      _distances.set(t.bmid, abd / 2);
    } else if (side) {
      _distances.set(t.ab, side * 2);
      _distances.set(t.amid, side);
      _distances.set(t.bmid, side);
    }

    // make sure this triad is in any triad group that mentions one of its vectors
    const tgs = _triadgroups
      .values()
      .filter((e) => e.has(t.a.name) || e.has(t.b.name) || e.has(t.mid.name))
      .toArray();

    for (const tg of tgs) {
      tg.push(t);
    }
  }
  // const names = _triads
  //   .values()
  //   .map((e) => [e.a, e.mid, e.b])
  //   .toArray()
  //   .flat();
  // for (const n of names) {
  //   const g = findVectorGroup(n);
  //   if (g) {
  //     console.log(`found triad ${n} in group`);
  //   }
  // }
  console.log('');
}

export class VectorGroup {
  static id: number = 0;
  static all(): VectorGroup[] {
    return _groups.values().toArray();
  }
  id: number;
  origin: Vector; // the local origin of this vector group
  items: Map<string, Vector> = new Map();
  offset: Point | undefined; // distance of this group from the absolute origin (0,0)

  get size() {
    return this.items.size;
  }

  constructor(name: string) {
    this.id = VectorGroup.id++;
    this.origin = new Vector(name, 0, 0, this);
    this.items.set(name, this.origin);
    _vectors.set(name, this.origin);
  }

  setOffset(dx: number, dy: number) {
    this.offset = new Point(dx, dy);
  }

  has(name: string): boolean {
    return this.items.has(name);
  }

  get(name: string): Vector | undefined {
    return this.items.get(name);
  }
  add(v: Vector) {
    _vectors.set(v.name, v);
    const other = findVectorGroup(v.name);
    this.items.set(v.name, v);
    v.group = this;
    if (other && other !== this) {
      // if either has an offset, prefer it as the kept group
      const from = this.offset ? other : this;
      const to = from === this ? other : this;
      to.mergeFrom(from, v.name);
    }

    // set the distance from this vector to each other vector in this group
    for (const other of this.items.values()) {
      if (other === v) continue;
      const id = [v.name, other.name].toSorted().join(':');
      const d = v.distanceTo(other);
      if (d) _distances.set(id, d);
    }

    // does this group now have enough information to trigger a callback?
    const names = this.items.keys();
    const nameset = new Set<string>();
    for (const a of names) {
      for (const b of names) {
        if (b == a) continue;
        const ab = [a, b].toSorted().join(':');
        nameset.add(ab);
      }
    }
    for (const ab of nameset.values()) {
      _triadCallbacks.get(ab)?.();
    }
  }

  // rebalance this entire vector group around the origin named by 'around'
  rebalance(around: string) {
    if (!this.has(around)) throw new Error('vector with name ' + around + ' not found in this vector group');
    const new_origin = this.get(around)!;
    const { dx, dy } = new_origin.offset!.offsetTo(this.origin.offset!);
    for (const v of this.items.values()) {
      v.offset = v.offset!.translated(dx, dy);
    }
    this.origin = new_origin;
  }

  addrelation(from: string, to: string, dx: number, dy: number) {
    const v = this.items.get(from);
    if (!v) {
      throw new Error("vector doesn't exist");
    }
    const target = new Vector(to, v.offset!.x + dx, v.offset!.y + dy, this);
    this.add(target);
  }

  toString(): string {
    return (this.offset ? `offset:${this.offset.toString()}` : '') + this.origin.toPartialString();
  }

  addbetween(name: string, a: string, b: string) {
    if (!this.has(a) && !this.has(b)) {
      throw new Error('provided vector names do not exist in this group');
    }
    // these offsets are already relative to our origin, so no other math needed here
    const p = Point.between(this.get(a)!.offset!, this.get(b)!.offset!);
    const v = new Vector(name, p.x, p.y);
    this.add(v);
  }

  addotherside(name: string, mid: string, side: string) {
    if (!this.has(mid) && !this.has(side)) {
      throw new Error('provided vector names do not exist in this group');
    }
    // these offsets are already relative to our origin, so no other math needed here
    const p = Point.otherside(this.get(side)!.offset!, this.get(mid)!.offset!);
    const v = new Vector(name, p.x, p.y);
    this.add(v);
  }

  mergeFrom(other: VectorGroup, around: string) {
    if (!this.has(around) && !other.has(around)) throw new Error('merge requires the same vector name in both groups');

    const here = this.get(around)!;
    const there = other.get(around)!;
    // get the offset from the there vector to the here vector and then translate all there vectors to here locations
    const offset = there.offset!.offsetTo(here.offset!);
    for (const v of other.items.values()) {
      v.offset = v.offset!.translated(offset.dx, offset.dy);
      v.group = this;
      this.items.set(v.name, v); // don't use the simple set() function
      other.items.delete(v.name);
    }
    _groups.delete(other.id);
  }
}
