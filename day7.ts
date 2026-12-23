import { empty, make2DArray, num, Point } from './helpers.ts';
import { use_test, log, expect, logger } from './main.ts';
import { readFileSync, writeFileSync } from 'fs';
import { DependencyTree } from './dependency.ts';
import { findVectorGroup, getVectorGroup, VectorGroup } from './vectorgroup.ts';

/*
X is at 123,456 means that location X is at coordinates 123,456.
Y is -2,+8 from X means that location Y's coordinates can be found by starting at location X and then going -2,+8 from there. (So, if X were at 123,456, then Y would be at 121,464.)
Z is between X and Y means that location Z is exactly halfway between locations X and Y. (So, if X were at 123,456 and Y were at 121,464, then Z would be at 122,460.)
*/

const at_re = /([A-Z]+) is at (\d+),(\d+)/;
const rel_re = /([A-Z]+) is ([-+]\d+),([-+]\d+) from ([A-Z]+)/;
const mid_re = /([A-Z]+) is between ([A-Z]+) and ([A-Z]+)/;

type assign = { name: string; point: Point };
type triplet = { a: string; b: string; mid: string };
type relative = { dx: number; dy: number; from: string; to: string };
type instruction = assign | triplet | relative;
// const resolvers: Map<string, (Point | instruction)[]> = new Map();

// Generate unique keys for different types of instructions
// so we can determine if two names are the same location or relationship
function assign_backlink(i: assign): string {
  return i.point.toString();
}
function triplet_backlinks(i: triplet): [no_mid: string, no_a: string, no_b: string] {
  const [a, b] = [i.a, i.b].toSorted();
  return [[a, '', b].join(':'), ['', i.mid, i.b].sort().join(':'), [i.a, i.mid, ''].sort().join(':')];
}
function relative_backlink(i: relative): [main_order: string, reversed: string] {
  const suffixa = ':' + i.dx + ':' + i.dy;
  const suffixb = ':' + -i.dx + ':' + -i.dy;
  return [[i.from, i.to].sort().join(':') + suffixa, [i.to, i.from].sort().join(':') + suffixb];
}

VectorGroup; // make sure it's in scope for the debugger

class d7_handler {
  input: string;

  // will automatically update from the `set` method
  minx = Number.MAX_SAFE_INTEGER;
  miny = Number.MAX_SAFE_INTEGER;
  maxx = 0;
  maxy = 0;
  width = 0;
  height = 0;

  // cache of resolved locations for each item
  locations: Map<string, Point> = new Map();

  // backlinks for each instruction_key, storing all names that reference it
  // a point is "x,y"
  // a triplet is [a, mid, b].toSorted().join(':')
  // a relative is [from,to].toSorted().join(':') + ':' + |dx| + ':' + |dy|
  backLinks: Map<string, Set<string>> = new Map();

  // list of name equivalencies
  // if the key is a simple name, it will store all the equivalent names for that location
  equivalencies: Map<string, Set<string>> = new Map();

  // if the key is a composite name like "a:b", it will store all all the instructions for that relationship
  // if the key is a relative instruction like "from:to:dx:dy", it will store all the equivalent relative instructions for that relationship
  dependencies: Map<string, Set<instruction>> = new Map();

  // list of instructions keyed by referenced name
  instructions: Array<instruction> = [];

  root = new DependencyTree('root');

  vgroups: VectorGroup[] = [];

  // callback functions for when a location is found
  callbacks = new Map<string, (() => boolean)[]>();
  pushcallback = (key: string, cb: () => boolean) => {
    const cbs = this.callbacks.getOrInsert(key, []);
    cbs.push(cb);
  };
  docallbacksFor = (name: string) => {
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
  // doAllCallbacks = () => {
  //   for (const key of this.callbacks.keys()) {
  //     logger.log('doing callbacks for', key);
  //     if (key.includes(':')) {
  //       // this is a a:mid:b callback
  //       const [a, mid, b] = key.split(':') as [string, string, string];
  //       // do we have any of these resolved already?
  //       const aP = this.locations.get(a);
  //       const midP = this.locations.get(mid);
  //       const bP = this.locations.get(b);
  //     }
  //     this.docallbacksFor(key);
  //   }
  // };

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

    // create the special "origin" vector group
    const ogroup = getVectorGroup('ORIGIN');
    ogroup.setOffset(0, 0);

    // do all the lines we know for certain
    for (const match of atmatches) {
      const [line, name, i, j] = match;
      const p = new Point(num(i), num(j));
      this.register_equivalencies({ name, point: p });
      const c = this.root.addchild(name);
      c.resolved = p;
      ogroup.origin.addrelative(name, p.x, p.y);
    }

    // finish the loop to register all equivalencies
    for (const relmatch of relmatches) {
      const [line, name, dx_s, dy_s, from] = relmatch;
      const dx = num(dx_s);
      const dy = num(dy_s);
      const instruction = { dx, dy, from, to: name };
      this.instructions.push(instruction);
      const [main_order, reversed] = relative_backlink(instruction);
      this.register_equivalencies(instruction);
      this.root.addchild(from).addchild(reversed).addchild(name);
      this.root.addchild(name).addchild(main_order).addchild(from);

      const fgroups = findVectorGroup([from]);
      const tgroups = findVectorGroup([name]);
      // do we need to create a new grouping?
      if (fgroups.length == 0 && tgroups.length == 0) {
        const g = getVectorGroup(from);
        g.origin.addrelative(name, instruction.dx, instruction.dy);
      } else {
        for (const g of fgroups) {
          g.get(from)?.addrelative(name, dx, dy);
        }
        for (const g of tgroups) {
          g.get(name)?.addrelative(from, -dx, -dy);
        }
      }
    }

    for (const midmatch of midmatches) {
      const [line, mid, a, b] = midmatch;
      const instruction = { mid, a, b };
      this.instructions.push(instruction);
      const [no_mid, no_a, no_b] = triplet_backlinks(instruction);
      const mid_tree = this.root.addchild(mid).addchild(no_mid);
      const a_tree = this.root.addchild(a).addchild(no_a);
      const b_tree = this.root.addchild(b).addchild(no_b);
      mid_tree.addchild(a);
      mid_tree.addchild(b);
      a_tree.addchild(b);
      a_tree.addchild(mid);
      b_tree.addchild(a);
      b_tree.addchild(mid);
      this.register_equivalencies(instruction);
    }

    // now, let's work through all the instructions to see if we can resolve them
    // start with actually running the assignments
    for (const match of atmatches) {
      const [line, name, i, j] = match;
      logger.log(line);
      const p = new Point(num(i), num(j));
      this.run_instruction({ name, point: p });
    }

    let try_again = 3;
    while (this.instructions.length && try_again > 0) {
      try_again--;
      const next: instruction[] = [];
      for (const instruction of this.instructions) {
        // try to resolve the instruction
        const result = this.run_instruction(instruction);
        if (!result) next.push(instruction);
        if (result) try_again = 3;
      }
      this.instructions = next;
    }

    for (const instruction of this.instructions) {
      // try to resolve the instruction
      const result = this.run_instruction(instruction, true);
      if (!result) {
        // explain why the instruction didn't work
      }
    }

    // can we merge any of the vector groups?
    for (const name of VectorGroup.all()
      .filter((g) => g.items.size > 0)
      .map((g) => g.items.keys().toArray())
      .flat()) {
      const groups = findVectorGroup([name]);
      if (groups.length < 2) continue;
      const first = groups.shift();
      for (const g of groups) {
        first?.mergeFrom(g, name);
      }
    }

    this.fix_equivalencies();
    // this.root.get('SHOVEL').resolve();
    // DependencyTree.check_all_cycles();
    // // X == RRJ == KPHPQC == CDTBG
    logger.log('parsing instructions done');
  }

  get_equivalent_names(name: string, stack: string[] = []): Set<string> {
    if (stack.includes(name)) return new Set(); // prevent infinite recursion
    stack.push(name);
    // return all names that are equivalent to the given name
    const directequivalencies = this.equivalencies.get(name) ?? new Set();
    const allequivalencies = new Set(directequivalencies);
    for (const other of directequivalencies) {
      for (const transitive of this.get_equivalent_names(other, stack)) {
        allequivalencies.add(transitive);
      }
    }
    return allequivalencies;
  }

  fix_equivalencies() {
    // make sure the key is registered as an equivalence to all of the others
    for (const [key, set] of this.equivalencies.entries()) {
      const gathered = this.get_equivalent_names(key);
      gathered.delete(key);
      this.equivalencies.set(key, gathered);
    }
  }

  register_equivalencies(i: instruction) {
    if ('point' in i) {
      // this is an assign instruction
      const { name, point } = i;
      const key = assign_backlink(i);
      const s = this.backLinks.getOrInsert(key, new Set());
      // this name is equivalent to all other names in this set
      s.values().forEach((other) => {
        this.equivalencies.getOrInsert(name, new Set()).add(other);
        this.equivalencies.getOrInsert(other, new Set()).add(name);
      });
      s.add(name);
    } else if ('dx' in i) {
      // this is a relative instruction
      const { dx, dy, from, to } = i;
      const [main, reversed] = relative_backlink(i);
      const main_equivalencies = this.backLinks.getOrInsert(main, new Set()); // the main order computes `to`
      main_equivalencies.values().forEach((other) => {
        this.equivalencies.getOrInsert(to, new Set()).add(other);
        this.equivalencies.getOrInsert(other, new Set()).add(to);
      });
      main_equivalencies.add(to);

      const reversed_equivalencies = this.backLinks.getOrInsert(reversed, new Set()); // reversed order computes `from`
      reversed_equivalencies.values().forEach((other) => {
        this.equivalencies.getOrInsert(from, new Set()).add(other);
        this.equivalencies.getOrInsert(other, new Set()).add(from);
      });
      reversed_equivalencies.add(from);
    } else if ('mid' in i) {
      const { a, b, mid } = i;
      const [keymid, keya, keyb] = triplet_backlinks(i);
      const mid_equivalencies = this.backLinks.getOrInsert(keymid, new Set());
      const a_equivalencies = this.backLinks.getOrInsert(keya, new Set());
      const b_equivalencies = this.backLinks.getOrInsert(keyb, new Set());
      mid_equivalencies.values().forEach((other) => {
        this.equivalencies.getOrInsert(mid, new Set()).add(other);
        this.equivalencies.getOrInsert(other, new Set()).add(mid);
      });
      mid_equivalencies.add(mid);

      a_equivalencies.values().forEach((other) => {
        this.equivalencies.getOrInsert(a, new Set()).add(other);
        this.equivalencies.getOrInsert(other, new Set()).add(a);
      });
      a_equivalencies.add(a);
      b_equivalencies.values().forEach((other) => {
        this.equivalencies.getOrInsert(b, new Set()).add(other);
        this.equivalencies.getOrInsert(other, new Set()).add(b);
      });
      b_equivalencies.add(b);
    }
  }

  run_instruction(i: instruction, log_reason = false): boolean {
    if ('point' in i) {
      // this is an assign instruction
      const { name, point } = i;
      this.set(name, point);
      return true;
    } else if ('dx' in i) {
      // this is a relative instruction
      const { dx, dy, from, to } = i;
      const success = this.trySetRelative(from, to, dx, dy);
      if (!success && log_reason) {
        logger.force(`We can't resolve ${from} or ${to} for instruction ${relative_backlink(i)[0]}`);
      }
      return success;
    } else if ('mid' in i) {
      const { a, b, mid } = i;
      return this.trySetBetween(mid, a, b, log_reason);
    }
    return false;
  }

  trySetRelative(from: string, name: string, dx: number, dy: number): boolean {
    const toP = this.get(name);
    const fromP = this.get(from);
    // if we don't have enough information continue
    if (!toP && !fromP) {
      return false;
    }

    if (fromP) this.set(name, fromP.translated(dx, dy));
    else this.set(from, toP!.translated(-dx, -dy));
    return true;
  }

  trySetBetween(mid: string, a: string, b: string, log_reason = false): boolean {
    const midg = findVectorGroup([mid]);
    const ag = findVectorGroup([a]);
    const bg = findVectorGroup([b]);
    // find a vector group that has two of the three
    const canmid = findVectorGroup([a, b]);
    const cana = findVectorGroup([b, mid]);
    const canb = findVectorGroup([a, mid]);

    // include logic for moving a vector from one group to another
    // which really is a vector merge operation around that common vector
    for (const g of canmid) {
      g.addbetween(mid, a, b);
    }
    for (const g of cana) {
      g.addotherside(a, mid, b);
    }
    for (const g of canb) {
      g.addotherside(b, mid, a);
    }

    const key = [a, mid, b].toSorted().join(':');

    // do we have at least two?
    const aP = this.get(a);
    const bP = this.get(b);
    const midP = this.get(mid);
    const count = [aP, bP, midP].filter(Boolean).length;
    if (count < 2) {
      if (log_reason) {
        logger.force(`We can't resolve instruction ${[a, mid, b].join(':')}`);
        if (!aP) logger.force(`failed to resolve ${a}`);
        if (!bP) logger.force(`failed to resolve ${b}`);
        if (!midP) logger.force(`failed to resolve ${mid}`);
      }
      return false;
    }
    if (!midP) this.set(mid, Point.between(aP!, bP!));
    if (!aP) this.set(a, Point.otherside(midP!, bP!));
    if (!bP) this.set(b, Point.otherside(midP!, aP!));
    return true;
  }

  set(name: string, p: Point) {
    logger.log(name, p.toString());
    this.minx = Math.min(this.minx, p.x);
    this.miny = Math.min(this.miny, p.y);
    this.maxx = Math.max(this.maxx, p.x);
    this.maxy = Math.max(this.maxy, p.y);
    // width and height include the zero element
    this.width = 1 + this.maxx - this.minx;
    this.height = 1 + this.maxy - this.miny;

    this.locations.set(name, p);

    const key = assign_backlink({ name, point: p });
    this.backLinks.getOrInsert(key, new Set()).add(name);
    const eq = this.equivalencies.getOrInsert(key, new Set());
    eq.add(name);
    for (const other of eq.values()) {
      this.docallbacksFor(other);
    }
  }

  get(name: string): Point | null {
    const p = this.locations.get(name);
    if (p) return p;
    for (const other of this.get_equivalent_names(name)) {
      const op = this.locations.get(other);
      if (op) return op;
    }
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
