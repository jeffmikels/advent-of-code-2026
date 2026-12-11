import { Edge, Graph, Node } from './graph.ts';
import { use_test, log, expect, logger } from './main.ts';
import { readFileSync } from 'fs';

type position = { col: number; row: number };
type square_result = { from: position; widths: number[] };
type square = [a: position, b: position, c: position, d: position];

type d3_data = { trees: Set<string>; grid: string[][]; width: number };

function cmp(a: number, b: number) {
  return a - b;
}

class d3_handler {
  input: string;
  trees: Uint8Array;
  grid: string[][];
  width: number;
  height: number;
  squares: string[] = [];
  pairs_by_distance: Map<number, [a: position, b: position][]> = new Map();
  tree_positions: position[] = [];

  constructor(input: string) {
    this.input = input;
    // build a grid of the full input
    this.grid = input.split('\n').map((e) => e.trim().split(''));
    this.height = this.grid.length;
    this.width = this.grid[0]!.length;
    this.trees = new Uint8Array(this.width * this.height);
    this.trees.fill(0);
    for (let row = 0; row < this.grid.length; row++) {
      for (let col = 0; col < this.grid[0]!.length; col++) {
        if (this.grid[row]![col] == '#') {
          const loc = row * this.width + col;
          this.trees[loc] = 1;
          this.tree_positions.push({ row, col });
        }
      }
    }
  }

  print(points: position[]) {
    if (!logger.on) return;
    let out = '';
    const locations = new Set(points.map(({ row, col }) => row * this.width + col));
    for (let i = 0; i < this.grid.length; i++) {
      for (let j = 0; j < this.width; j++) {
        const loc = i * this.width + j;
        const c = locations.has(loc) ? '?' : this.grid[i]![j]!;
        out += c;
      }
      out += '\n';
    }
    logger.log(out);
  }

  print_nodes(nodes: Node[] = []) {
    if (!logger.on) return;
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    let charcount = 0;
    const nextchar = () => chars[charcount++ % chars.length];
    let out = '';
    const locations = new Set(nodes.map((n) => Number(n.id)));
    for (let i = 0; i < this.grid.length; i++) {
      for (let j = 0; j < this.width; j++) {
        const loc = i * this.width + j;
        const c = locations.has(loc) ? nextchar() : this.grid[i]![j]!;
        out += c;
      }
      out += '\n';
    }
    logger.log(out);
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
    const loc = at.row * this.width + at.col;
    if (loc >= this.trees.byteLength) return false;
    return this.trees[loc] === 1;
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

  is_square(s: square): boolean {
    for (const { row, col } of s) {
      const loc = row * this.width + col;
      if (!this.trees[loc]) return false;
    }
    return true;
  }

  compute_square(row: number, col: number, width = 1, rotation = 0): [id: string, square: square] | [] {
    // const inc = [
    //   [0, 0],
    //   [rotation, 0],
    //   [rotation, -rotation],
    //   [-rotation, -rotation],
    // ];
    // const cells = [
    //   { row: row + 0, col: col },
    //   { row: row + rotation, col: col + width },
    //   { row: row + width + rotation, col: col + width - rotation },
    //   { row: row + width - rotation, col: col - rotation },
    // ];
    const in_bounds = row + rotation < this.height && row + width < this.height;
    if (!in_bounds) return [];

    const square: square = [
      { row, col: col + rotation },
      { row: row + rotation, col: col + width },
      { row: row + width, col: col + width - rotation },
      { row: row + width - rotation, col },
    ];
    const id = square
      .map(({ row, col }) => row * this.width + col)
      .sort(cmp)
      .join(':');
    // const id =  `${row.toString().padStart(3, '0')}:${col.toString().padStart(3, '0')}:${width}:${rotation}`;
    this.print(square);
    logger.log(`width: ${width}, rotation: ${rotation}`);
    return [id, square];
  }

  get_squares_loops(): Map<string, square> {
    const squares = new Map<string, square>();
    for (let row = 0; row < this.height - 1; row++) {
      for (let col = 0; col < this.width; col++) {
        for (let width = 1; width < this.width - col; width++) {
          for (let rot = 0; rot < width; rot++) {
            // logger.log(row, col, width, rot);
            const [id, s] = this.compute_square(row, col, width, rot);
            if (id && s && this.is_square(s)) squares.set(id, s);
          }
        }
      }
    }
    return squares;
  }

  part1(): number {
    return this.find_all_squares();
  }

  part2(): number {
    const squares = this.get_squares_loops();
    return squares.size;
  }

  part2_old(): number {
    const squares = this.get_squares_graph();
    return squares.size;
  }

  get_squares_graph(): Map<string, square> {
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

    logger.log('input grid');
    this.print_nodes([]);

    let count = 0;
    const isSquare = (edges: Edge[]) => {
      logger.log('\nchecking square:');
      const set = new Set<Node>();
      for (const edge of edges) {
        set.add(edge.a);
        set.add(edge.b);
      }
      this.print_nodes(Array.from(set));
      // square if diagonals are equal
      // diagonal is min_loc -- max_loc or mid_1 -- mid_2
      // pairs that share no edge
      const [min, mid1, mid2, max] = Array.from(
        new Set(edges.map((e) => [e.a.id, e.b.id]).flat()).values().map(Number),
      ).sort(cmp);
      let d1 = g?.get_edge(min!.toString(), max!.toString())!.distance;
      let d2 = g?.get_edge(mid1!.toString(), mid2!.toString())!.distance;
      logger.log(d1, d2);
      const square = d1 === d2;
      // if (square) ++count;
      logger.log(square ? 'SQUARE ' + ++count : 'NOPE');
      return square;
    };

    // const _5cycle = g?._root?.findcycle(4, 5);
    // 2 - 11 - 15 - 2
    // 2 - 11:2 - 11 - 11:24 - 24 - 15:24 - 15 - 15:2 - 2
    const cycles = g?.findAllCycles(4) ?? [];
    const candidates = cycles.filter(isSquare);

    const squares = new Map<string, square>();

    for (const candidate of candidates) {
      // convert the edges to four locations
      const locations = new Set(candidate.map((edge) => [Number(edge.a.id), Number(edge.b.id)]).flat())
        .values()
        .toArray()
        .sort(cmp);
      const id = locations.join(':');
      const s: square = locations.map((loc) => ({ row: (loc / this.width) << 0, col: loc % this.width })) as square;
      squares.set(id, s);
    }

    return squares;

    // // logger.log(' groupings ');
    // // for (const group of [candidates, non_squares]) {
    // //   if (group.length == 0) continue;
    // //   logger.log(`--- ${group == candidates ? 'squares' : 'non-squares'} ---- `);
    // //   for (const edges of group) {
    // //     const set = new Set<Node>();
    // //     for (const edge of edges) {
    // //       set.add(edge.a);
    // //       set.add(edge.b);
    // //     }
    // //     this.print_nodes(Array.from(set));
    // //   }
    // //   logger.log('======== done ===========================');
    // // }

    // logger.log('squares:    ', candidates.length);
    // logger.log('non-squares:', non_squares.length);
    // return candidates.length;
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
    //     [`#...#
    // .....
    // .....
    // .....
    // #...#`]: 1,
    //     [`.#...
    // ....#
    // .....
    // #....
    // ...#.`]: 1,
    //     [`..#..
    // .....
    // #...#
    // .....
    // ..#..`]: 1,
    //     [`....#..
    // .......
    // #......
    // .......
    // ......#
    // .......
    // ..#....`]: 1,

    //     [`..#....
    // ....#..
    // .#....#
    // ...#...
    // #....#.
    // ..#....
    // ....#..`]: 6,
    //     [`#.###
    // .##.#
    // ##.##
    // .#.#.
    // .##.#`]: 5,
    //     [`...#...
    // .#...#.
    // ..#.#..
    // ..#.#..
    // .......
    // .......
    // .......`]: 2,
    [`...#...
......#
.......
..#....
.....#.
.......
.......`]: 1,
  };
  for (const [input, v] of Object.entries(map2)) {
    let i = input
      .split('\n')
      .map((e) => e.trim())
      .join('\n');
    logger.log('testing input:');
    logger.log(input);
    const h = new d3_handler(input);
    logger.log('');
    expect(input, h.part2(), v);
    expect(input, h.part2_old(), v);
  }
}

function compare() {
  // compare the work of day three's two methods
  const answer = 196;
  const input = `#######
#######
#######
#######
#######
#######
#######`;
  const h = new d3_handler(input);
  const s1 = h.get_squares_loops();
  const s2 = h.get_squares_graph();
  const loopset = new Set(s1.keys());
  const graphset = new Set(s2.keys());
  const diff = loopset.difference(graphset);
  for (const id of diff.values()) {
    logger.log(id);
    const s: square = s1.get(id)!;
    h.print(s);

    logger.log();
  }
  logger.log('done');
}

function Day3(): string | number[] {
  test();
  compare();

  if (use_test) {
    process.exit();
  }

  logger.log('Doing the real input');
  logger.silence();

  let input: string = readFileSync('d3-input.txt', `utf-8`).trim();
  let data = new d3_handler(input);
  return [data.part1(), data.part2()];
}

logger.log(Day3());
