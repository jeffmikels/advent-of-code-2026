import { Graph } from './graph.ts';
import { use_test, p, expect } from './main.ts';
import { readFileSync } from 'fs';

type position = { col: number; row: number };
type square_result = { from: position; widths: number[] };
type square = [a: position, b: position, c: position, d: position];

type d3_data = { trees: Set<string>; grid: string[][]; width: number };

class d3_handler {
  input: string;
  trees: Set<string>;
  grid: string[][];
  width: number;
  squares: string[] = [];
  pairs_by_distance: Map<number, [a: position, b: position][]> = new Map();
  tree_positions: position[] = [];

  constructor(input: string) {
    this.input = input;
    // build a grid of the full input
    this.grid = input.split('\n').map((e) => e.trim().split(''));
    this.width = this.grid[0]!.length;
    this.trees = new Set<string>();
    for (let row = 0; row < this.grid.length; row++) {
      for (let col = 0; col < this.grid[0]!.length; col++) {
        if (this.grid[row]![col] == '#') {
          this.trees.add(`${col}:${row}`);
          this.tree_positions.push({ row, col });
        }
      }
    }
  }

  get_loc_id(locations: position | position[]): string {
    if (Array.isArray(locations)) {
      const ids = new Set<number>();
      for (const l of locations) {
        ids.add(l.row * this.width + l.col);
      }
      return [...ids.values()].toSorted().join('-');
    } else {
      return this.get_loc_id([locations]);
    }
  }

  // compute the squaredistance
  get_d2(from: position, to: position) {
    return (to.row - from.row) ** 2 + (to.col - from.col) ** 2;
  }

  get_char(at: position): string {
    return this.grid?.[at.row]?.[at.col] ?? '';
  }

  is_tree(at: position): boolean {
    // p(at, this.trees.has(`${at.col}:${at.row}`));
    return this.trees.has(`${at.col}:${at.row}`);
  }

  check_square(from: position, width: number): boolean {
    // assume the top row has been figured out already
    return false;
  }

  find_squares(from: position): square_result {
    const widths: number[] = [];
    if (!this.is_tree(from)) return { from, widths };

    const row = this.grid[from.row]!;
    const candidates: number[] = [];
    for (let col = from.col + 1; col < row.length; col++) {
      // this should be slightly faster than the set lookup, I'd think
      if (row[col] == '#') {
        candidates.push(col - from.col);
      }
    }
    // p('widths,', candidates);

    // each candidate has a potential square width
    for (const width of candidates) {
      const below = this.is_tree({ row: from.row + width, col: from.col });
      const diag = this.is_tree({ row: from.row + width, col: from.col + width });
      if (below && diag) {
        widths.push(width);
      }
    }

    return { from, widths };
  }

  find_all_squares() {
    let count = 0;
    for (let row = 0; row < this.grid.length; row++) {
      for (let col = 0; col < this.width; col++) {
        // p('checking', row, col);
        if (this.grid[row]![col] == '#') {
          count += this.find_squares({ row, col }).widths.length;
          // p('count is', count);
        }
      }
    }
    return count;
  }

  part1(): number {
    return this.find_all_squares();
  }

  part2(): number {
    // find all squares based on distance pairings
    // now that we know all the trees, let's calculate all distances
    // pairs will only be calculated from left to right and top to bottom
    let g: Graph | null = null;
    for (let i = 0; i < this.tree_positions.length; i++) {
      const start = this.tree_positions[i]!;
      g ??= new Graph();
      const a = g.get_node(this.get_loc_id(start));
      for (let j = i + 1; j < this.tree_positions.length; j++) {
        const next = this.tree_positions[j]!;
        const d = this.get_d2(start, next);
        const b = g.get_node(this.get_loc_id(next));
        g.link(a, b, d);
      }
    }

    // const _5cycle = g?._root?.findcycle(4, 5);
    // 2 - 11 - 15 - 2
    // 2 - 11:2 - 11 - 11:24 - 24 - 15:24 - 15 - 15:2 - 2
    const squares = g?.findAllCycles(4) ?? [];
    return squares.length;

    // // clean out all pairs that can't be in squares
    // this.squares = [];
    // const filtered: Map<number, [a: position, b: position][]> = new Map();
    // for (const [distance, pairs] of this.pairs_by_distance.entries()) {
    //   p('Checking Distance:', { distance, count: pairs.length, pairs });
    //   if (pairs.length < 4) continue;

    //   if (pairs.length === 4) {
    //     // this is one square, process and move on
    //     const locations = [];
    //     for (const p of pairs) {
    //       locations.push(...p);
    //     }
    //     const id = this.get_loc_id(locations);
    //     this.squares.push(id);
    //     continue;
    //   }
    // }
    // return this.squares.length;
  }
}

function test() {
  const map1 = {
    [`#####
  #####
  #####
  #####
  #####`]: 30,
  };
  for (const [input, v] of Object.entries(map1)) {
    const data = new d3_handler(input);
    expect(input, data.part1(), v);
  }

  const map2 = {
    [`....#..
.......
#......
.......
......#
.......
..#....`]: 1,

    [`..#....
....#..
.#....#
...#...
#....#.
..#....
....#..`]: 6,
    [`#.###
.##.#
##.##
.#.#.
.##.#`]: 5,
    [`#######
    #######
    #######
    #######
    #######
    #######
    #######`]: 196,
  };
  for (const [input, v] of Object.entries(map2)) {
    p('testing input:');
    p(input);
    const data = new d3_handler(input);
    expect(input, data.part2(), v);
  }
}

function Day3(): string | number[] {
  test();

  if (use_test) {
    process.exit();
  }

  let input: string = readFileSync('d3-input.txt', `utf-8`).trim();
  let data = new d3_handler(input);
  return [data.part1(), data.part2()];
}

p(Day3());
