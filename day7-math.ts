import { empty, make2DArray, num, Point } from './helpers.ts';
import { use_test, log, expect, logger } from './main.ts';
import { readFileSync, writeFileSync } from 'fs';
import { DependencyTree } from './dependency.ts';
import {
  checkTriads,
  findVectorGroup,
  getVector,
  getVectorGroup,
  Line,
  processTriad,
  resetVectorData,
  setTriad,
  setVectorRelationship,
  Triad,
  TriadGroup,
  Vector,
  VectorGroup,
} from './vectorgroup.ts';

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
type instruction = triplet;
// const resolvers: Map<string, (Point | instruction)[]> = new Map();

Triad;
TriadGroup;
Vector;
Line;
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

  // list of instructions keyed by referenced name
  instructions: Array<instruction> = [];

  root = new DependencyTree('root');

  vgroups: VectorGroup[] = [];
  trios: Map<string, Triad> = new Map();

  constructor(input: string) {
    resetVectorData();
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
      ogroup.origin.addrelative(name, p.x, p.y);
    }

    // finish the loop to register all equivalencies
    for (const relmatch of relmatches) {
      const [line, name, dx_s, dy_s, from] = relmatch;
      const dx = num(dx_s);
      const dy = num(dy_s);
      setVectorRelationship(from, name, dx, dy);
    }

    for (const midmatch of midmatches) {
      const [line, mid, a, b] = midmatch;
      const instruction = { mid, a, b };
      if (a == 'RRJ' || b == 'RRJ' || mid == 'RRJ') {
        console.log();
      }
      this.instructions.push(instruction);
      setTriad(a, mid, b);
    }

    let try_again = true;
    while (this.instructions.length && try_again) {
      try_again = false;
      const next: instruction[] = [];
      for (const instruction of this.instructions) {
        // try to resolve the instruction
        const { a, mid, b } = instruction;
        const result = processTriad(a, mid, b);
        if (result) {
          try_again = true;
        } else {
          next.push(instruction);
        }
      }
      this.instructions = next;
    }

    // are there any items in the trios that are also in vector groups?
    checkTriads();

    // this.root.get('SHOVEL').resolve();
    // DependencyTree.check_all_cycles();
    // // X == RRJ == KPHPQC == CDTBG
    logger.log('parsing instructions done');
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
    return Vector.all().get('SHOVEL')?.offset?.toString() ?? '';
  }

  part2(): string {
    return getVector('X').offset?.toString() ?? '';
    // return this.locations.get('X')!.toString();
  }
}

function test() {
  const map1 = {
    //     [`A is at 10606,13707
    // B is +17,-161 from A
    // C is -91,+60 from D
    // E is at 10379,13888
    // G is +0,-0 from H
    // SHOVEL is between F and C
    // F is at 9960,13817
    // D is between E and B`]: '10185,13797',
  };
  for (const [input, v] of Object.entries(map1)) {
    const data = new d7_handler(input);
    data.print('d7-2-test.html');
    expect(input, data.part1(), v);
    logger.log('SUCCESS');
  }

  const map2 = {
    [`
    A is at 0,0
    D is at 2,0
    A is between B and C
    D is between B and X
    C is between D and X`]: '10,0',
    [`A is at 0,0
C is +1,+1 from B
E is +1,+1 from F
A is between B and F
X is between C and E`]: '1,1',
  };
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
