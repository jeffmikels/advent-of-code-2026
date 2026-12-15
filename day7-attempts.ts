import { resolve } from 'dns';
import { empty, make2DArray, num, Point } from './helpers.ts';
import { use_test, log, expect, logger } from './main.ts';
import { readFileSync, writeFileSync } from 'fs';
import { signal } from './signal.ts';
import { DependencyTree } from './dependency.ts';

/*
X is at 123,456 means that location X is at coordinates 123,456.
Y is -2,+8 from X means that location Y's coordinates can be found by starting at location X and then going -2,+8 from there. (So, if X were at 123,456, then Y would be at 121,464.)
Z is between X and Y means that location Z is exactly halfway between locations X and Y. (So, if X were at 123,456 and Y were at 121,464, then Z would be at 122,460.)
*/

const at_re = /([A-Z]+) is at (\d+),(\d+)/;
const rel_re = /([A-Z]+) is ([-+]\d+),([-+]\d+) from ([A-Z]+)/;
const mid_re = /([A-Z]+) is between ([A-Z]+) and ([A-Z]+)/;

type triplet = { a: string; b: string; mid: string };
type relative = { dx: number; dy: number; from: string; to: string };
type instruction = triplet | relative;
type recursive_stack = { name: string; instruction: instruction }[];
const resolvers: Map<string, (Point | instruction)[]> = new Map();

function recursive_resolve(name: string, stack: recursive_stack = []): Point | null {
  logger.log(name, 'stack size', stack.length);
  const seen = new Set(stack.map((e) => e.name));
  if (seen.has(name)) return null;

  const options = resolvers.get(name);
  if (!options) return null;

  // are any of these a Point?
  const point = options.find((o) => o instanceof Point);
  if (point) {
    resolvers.set(name, [point]);
    return point;
  }

  for (const instruction of options) {
    const newstack: recursive_stack = [...stack, { name, instruction: instruction as instruction }];
    if ('dx' in instruction) {
      // this is a relative instruction
      const { dx, dy, from, to } = instruction;
      // ordering matters, so we need to attempt both
      recursive_resolve(to, newstack);
      const fromP = recursive_resolve(from, newstack);
      const toP = recursive_resolve(to, newstack);
      if (fromP) {
        resolvers.set(from, [fromP]);
        const p = fromP.translated(dx, dy);
        resolvers.set(name, [p]);
        return p;
      } else if (toP) {
        resolvers.set(to, [toP]);
        const p = toP.translated(-dx, -dy);
        resolvers.set(name, [p]);
        return p;
      }
    } else if ('mid' in instruction) {
      const { a, b, mid } = instruction;
      // ordering matters, so attempt all three first
      recursive_resolve(mid, newstack);
      recursive_resolve(b, newstack);
      recursive_resolve(a, newstack);
      const a_p = a == name ? null : recursive_resolve(a, newstack);
      const b_p = b == name ? null : recursive_resolve(b, newstack);
      const mid_p = mid == name ? null : recursive_resolve(mid, newstack);
      if (a_p) resolvers.set(a, [a_p]);
      if (b_p) resolvers.set(a, [b_p]);
      if (mid_p) resolvers.set(a, [mid_p]);

      let computed: Point | null = null;
      if (name == mid && a_p && b_p) {
        computed = Point.between(a_p, b_p);
      } else if (name == b && a_p && mid_p) {
        computed = Point.otherside(a_p, mid_p);
      } else if (name == a && b_p && mid_p) {
        computed = Point.otherside(b_p, mid_p);
      }
      if (computed) {
        // override all other resolvers since we have computed this one
        resolvers.set(name, [computed]);
        return computed;
      }
    }
  }
  return null;
}

class d7_handler {
  input: string;

  offset: Point = new Point(0, 0);
  minx = Number.MAX_SAFE_INTEGER;
  miny = Number.MAX_SAFE_INTEGER;
  maxx = 0;
  maxy = 0;
  width = 0;
  height = 0;
  locations: Map<string, Point> = new Map();
  items_by_loc: Map<string, string> = new Map();
  equivalencies: Map<string, Set<string>> = new Map();

  unresolvedFrom: Map<string, Set<string>> = new Map();
  signals: Map<string, signal<Point>> = new Map();

  root = new DependencyTree('root');

  // callback functions for when a location is found
  callbacks = new Map<string, (() => boolean)[]>();
  pushcallback = (name: string, cb: () => boolean) => {
    const cbs = this.callbacks.getOrInsert(name, []);
    cbs.push(cb);
  };
  docallbacks = (name: string) => {
    const cbs = this.callbacks.get(name);
    const retry = [];
    if (cbs) {
      logger.log('running callbacks for', name);
      for (const c of cbs) {
        if (!c()) {
          retry.push(c);
        }
      }
    }

    if (empty(retry)) this.callbacks.delete(name);
    else this.callbacks.set(name, retry);
  };

  constructor(input: string) {
    this.input = input.trim();
    const lines = this.input.split('\n').map((e) => e.trim());
    const atmatches: [full: string, name: string, x: string, y: string][] = [];
    let relmatches: [full: string, name: string, dx: string, dy: string, from: string][] = [];
    let midmatches: [full: string, name: string, a: string, b: string][] = [];

    for (const line of lines) {
      let receiver: unknown = null;
      let re: RegExp | null = null;
      if (line.includes('at')) ((receiver = atmatches), (re = at_re));
      else if (line.includes('bet')) ((receiver = midmatches), (re = mid_re));
      else ((receiver = relmatches), (re = rel_re));
      //@ts-ignore
      receiver.push(line.match(re));
    }

    // do all the lines we know for certain
    for (const match of atmatches) {
      const [line, name, i, j] = match;
      const p = new Point(num(i), num(j));
      logger.log(line);
      this.set(name, p);
      this.root.addchild(name);
    }

    // go through all the other lines to see if we can resolve anything
    let try_again = true;
    let relpending = [...relmatches];
    let midpending = [...midmatches];
    while (try_again) {
      try_again = false;
      const relnext: typeof relmatches = [];
      for (const relmatch of relpending) {
        // save dependencies
        const [line, name, dx_s, dy_s, from] = relmatch;
        const did_work = this.setRelative(from, name, num(dx_s), num(dy_s));
        if (!did_work) relnext.push(relmatch);
        try_again ||= did_work;
      }
      relpending = relnext.toSorted(() => (Math.random() * 10 < 5 ? -1 : 1));

      const midnext: typeof midmatches = [];
      for (const midmatch of midpending) {
        const [line, mid, a, b] = midmatch;
        const did_work = this.setBetween(mid, a, b);
        if (!did_work) midnext.push(midmatch);
        try_again ||= did_work;
      }
      midpending = midnext.toSorted(() => (Math.random() * 10 < 5 ? -1 : 1));

      for (const [name, depends] of this.unresolvedFrom.entries()) {
        // do we know the name already
        if (this.locations.has(name)) {
          this.unresolvedFrom.delete(name);
          try_again = true;
          continue;
        }
        for (const d of depends) {
          if (d.includes(':')) {
            const [a, mid, b] = d.split(':') as [string, string, string];
            try_again ||= this.setBetween(mid, a, b);
          } else {
            if (this.locations.has(d)) {
              logger.log('we can solve', name, 'from', d);
              try_again = true;
            }
          }
        }
      }
    }

    // for (const relmatch of relmatches) {
    //   const [line, name, dx_s, dy_s, from] = relmatch;
    //   const dx = num(dx_s);
    //   const dy = num(dy_s);
    //   resolvers.getOrInsert(name, []).push({ dx, dy, from, to: name });
    //   resolvers.getOrInsert(from, []).push({ dx, dy, from, to: name });

    //   this.root.addchild(name).addchild(from);
    //   this.root.addchild(from).addchild(name);
    //   logger.log(line);

    //   let done = false;
    //   const onfound = () => {
    //     if (done) return true;
    //     // have we found at least one side?
    //     const fromloc = this.locations.get(from);
    //     const nameloc = this.locations.get(name);

    //     if (!fromloc && !nameloc) {
    //       logger.log('relative callback failed for', name, from);
    //       return false;
    //     }

    //     // set now before any other copies of this callback run
    //     done = true;

    //     if (fromloc) {
    //       const loc = fromloc.translated(num(dx), num(dy));
    //       this.set(name, loc);
    //     } else {
    //       const loc = nameloc!.translated(-num(dx), -num(dy));
    //       this.set(from, loc);
    //     }

    //     return true;
    //   };
    //   logger.log('pushing relative callbacks for', name, from);
    //   this.pushcallback(from, onfound);
    //   this.pushcallback(name, onfound);
    // }

    // // push callbacks for 'between' matches
    // for (const midmatch of midmatches) {
    //   const [line, name, a, b] = midmatch;
    //   resolvers.getOrInsert(name, []).push({ mid: name, a, b });
    //   resolvers.getOrInsert(a, []).push({ mid: name, a, b });
    //   resolvers.getOrInsert(b, []).push({ mid: name, a, b });
    //   const n = this.root.addchild(name);
    //   n.addchild(a);
    //   n.addchild(b);

    //   logger.log(line);
    //   const betweenstring = [a, b].join(':');

    //   let done = false;
    //   const onBetweenFound = () => {
    //     if (done) return true; // no need to run again
    //     const loca = this.locations.get(a)!;
    //     const locb = this.locations.get(b)!;
    //     if (!loca || !locb) return false; // not ready to run yet

    //     done = true;
    //     const mid = Point.between(loca, locb);
    //     this.set(name, mid);
    //     return true;
    //   };

    //   logger.log('pushing callback for', a, b);
    //   if (!this.locations.has(a)) this.pushcallback(a, onBetweenFound);
    //   if (!this.locations.has(b)) this.pushcallback(b, onBetweenFound);
    // }

    // // now, there might be some callbacks that have never been called back

    // // // attempt to handle every remaining callback
    // // for (let i = 0; i < 10; i++) {
    // //   for (const search of this.callbacks.keys()) {
    // //     logger.log('uncalled callback, maybe it will succeed now', search);
    // //     this.docallbacks(search);
    // //   }
    // // }

    // // X == RRJ == KPHPQC == CDTBG
    logger.log('parsing instructions done');
  }

  setRelative(from: string, name: string, dx: number, dy: number): boolean {
    const toP = this.locations.get(name);
    const fromP = this.locations.get(from);
    // if we don't have enough information continue
    if (!toP && !fromP) {
      this.unresolvedFrom.getOrInsert(name, new Set()).add(from);
      this.unresolvedFrom.getOrInsert(from, new Set()).add(name);
      return false;
    }

    if (fromP) this.set(name, fromP.translated(dx, dy));
    else this.set(from, toP!.translated(-dx, -dy));
    return true;
  }

  setBetween(mid: string, a: string, b: string): boolean {
    const key = [a, mid, b].toSorted().join(':');

    // do we have at least two?
    const aP = this.locations.get(a);
    const bP = this.locations.get(b);
    const midP = this.locations.get(mid);
    const count = [aP, bP, midP].filter(Boolean).length;
    if (count < 2) {
      if (!midP) this.unresolvedFrom.getOrInsert(mid, new Set()).add(key);
      if (!aP) this.unresolvedFrom.getOrInsert(a, new Set()).add(key);
      if (!bP) this.unresolvedFrom.getOrInsert(b, new Set()).add(key);
      return false;
    }
    if (!midP) this.set(mid, Point.between(aP!, bP!));
    if (!aP) this.set(a, Point.otherside(midP!, bP!));
    if (!bP) this.set(b, Point.otherside(midP!, aP!));
    return true;
  }

  set(name: string, p: Point) {
    logger.log(name, p.toString());
    this.unresolvedFrom.delete(name);
    this.minx = Math.min(this.minx, p.x);
    this.miny = Math.min(this.miny, p.y);
    this.maxx = Math.max(this.maxx, p.x);
    this.maxy = Math.max(this.maxy, p.y);
    // width and height include the zero element
    this.width = 1 + this.maxx - this.minx;
    this.height = 1 + this.maxy - this.miny;

    const loc = p.toString();
    this.locations.set(name, p);
    this.items_by_loc.set(loc, name);

    const eq = this.equivalencies.getOrInsert(loc, new Set());
    for (const others of eq.values()) {
      this.docallbacks(others);
    }
    this.docallbacks(name);
  }

  get(name: string): Point | null {
    // return this.locations.get(name) ?? this.locations.get(this.equivalencies.get(name) ?? name);
    return null;
  }

  print(file: string = '') {
    logger.log('creating grid');
    const scale = 0.05;
    const grid = make2DArray(Math.ceil(this.height * scale), Math.ceil(this.width * scale), Uint8Array);
    for (const [name, point] of this.locations.entries()) {
      const tr = point.translated(-this.minx, -this.miny);
      const scaled = tr.scaled(scale, Math.floor);
      grid[scaled.y]![scaled.x] = 1;
    }

    let out = '';
    for (const row of grid) {
      for (const cell of row) {
        out += cell ? '#' : '.';
      }
      out += '\n';
    }

    // for (let y = 0; y < this.height; y++) {
    //   logger.log('creating row ', y, '/', this.height);
    //   for (let x = 0; x < this.width; x++) {
    //     const loc = new Point(x + this.minx, y + this.miny).toString();
    //     const name = this.items_by_loc.get(loc) ?? ' ';
    //     if (name == 'B') {
    //       debugger;
    //     }
    //     if (name.length > 1) {
    //       // remove name.length / 2 from the current output
    //       const halflen = Math.floor(name.length / 2);
    //       out = out.slice(0, -halflen);
    //     }
    //     out += name;
    //   }
    //   logger.log(out);
    //   // out += grid[y]?.join('') + '\n';
    //   out += '\n';
    // }

    out = '<html><body><pre>\n' + out + '</pre></body></html>';

    if (file) {
      logger.log('writing to file', file);
      writeFileSync(file, out);
    }
    logger.force(out);
  }

  part1(): string {
    this.print('d7-1-output.html');
    return this.locations.get('SHOVEL')!.toString();
  }

  part2(): string {
    const r = recursive_resolve('X');
    if (r) return r.toString();
    this.print('d7-2-output.html');
    const avgx = (this.minx + this.maxx) / 2;
    const avgy = (this.miny + this.maxy) / 2;
    return new Point(avgx, avgy).toString();
    // return this.locations.get('X')!.toString();
  }
}

function test() {
  const map1 = {
    [`A is at 10606,13707
B is +17,-161 from A
C is -91,+60 from D
E is at 10379,13888
G is +0,-0 from H
SHOVEL is between F and C
F is at 9960,13817
D is between E and B`]: '10185,13797',
  };
  for (const [input, v] of Object.entries(map1)) {
    const data = new d7_handler(input);
    data.print('d7-2-test.html');
    expect(input, data.part1(), v);
    logger.log('SUCCESS');
  }

  const map2 = {};
  for (const [input, v] of Object.entries(map2)) {
    const data = new d7_handler(input);
    expect(input, data.part2(), v);
  }
}

function Day7(): (string | number)[] {
  test();

  if (use_test) {
    process.exit();
  }

  let input: string = readFileSync('d7-input.txt', `utf-8`).trim();
  let data = new d7_handler(input);
  return [data.part1(), data.part2()];
}

log(Day7());
