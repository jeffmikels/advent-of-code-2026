import { Edge, Graph, MinGraph, Node } from './graph.ts';
import { make2DArray, num } from './helpers.ts';
import { use_test, log, expect, logger } from './main.ts';
import { readFileSync } from 'fs';

class d6_handler {
  input: string;
  lines: string[];
  graph: MinGraph = new MinGraph();
  grid: Uint16Array[];
  grid_loc_by_name = new Map<string, [i: number, j: number]>();

  width: number;
  g_old: Graph = new Graph();
  grid_old: Node[][];

  constructor(input: string) {
    this.input = input.trim();
    this.lines = this.input.split('\n').map((e) => e.trim());

    logger.log('building graph');
    for (const line of this.lines) {
      const [a = '', b = ''] = line.split('-');
      if (!a || !b) throw new Error('faulty input line');
      const targets = b.split(',');
      for (const t of targets) {
        this.graph.link(a, t);
      }
    }
    logger.log('done building graph');
    this.grid = [];
    this.grid_old = [];
    this.width = Math.sqrt(this.graph.nodes.length);

    // this.graph_to_grid();
  }

  loc(i: number, j: number): number {
    return i * this.width + j;
  }

  pos(loc: number): [i: number, j: number] {
    const j = loc % this.width;
    const i = (loc / this.width) << 0;
    return [i, j];
  }

  graph_to_grid() {
    logger.log('graph to grid');
    this.grid = make2DArray(this.width, this.width, Uint16Array);

    // the corners are the ones that have only two edges, get the first one
    let corners: string[] = [];
    for (const { name, index, edges } of this.graph.nodes) {
      if (edges.size == 2) {
        corners.push(name);
      }
    }
    if (corners.length != 4) throw new Error('could not find four corners');

    logger.log('getting the corners');

    // figure out the top row
    let tl: string = corners[0]!;
    let tr: string | null = null;
    let row: number[] | null = null;
    logger.log('checking top left and top right');
    for (const candidate of corners.slice(1)) {
      logger.log(tl, candidate);
      const path_indexes = this.graph.path(tl, candidate, false) as number[];
      logger.log(path_indexes);
      // if the shortest path is along an edge, it will be exactly equal to the width
      if (path_indexes && path_indexes.length == this.width) {
        tr = candidate;
        row = path_indexes;
        break;
      }
    }

    const used = new Set<string>();

    // for each row, put the items into the grid
    for (let i = 0; i < this.width; i++) {
      if (!row || !tr) {
        throw new Error('could not find top path');
      }
      for (let j = 0; j < this.width; j++) {
        const next = row[j]!;
        const name = this.graph.nodes[next]!.name;
        this.grid[i]![j] = next;
        this.grid_loc_by_name.set(name, [i, j]);
        used.add(this.graph.nodes[next]!.name);
      }

      // this row is done
      // pick a new tl, tr, and row path
      const next: string[] = [];
      for (const node of [tl, tr]) {
        for (const sibling of this.graph.get(node).edges) {
          if (used.has(sibling)) continue;
          next.push(sibling);
          break;
        }
      }

      // if we are out of nodes, then we are done
      if (next.length < 2) break;
      [tl, tr] = next as [a: string, b: string];
      // the shortest path should still be straight across
      row = this.graph.path(tl, tr, false) as number[];
    }
  }

  // attempt to transform the grid so name goes to i,j
  transform_grid(name: string, to_i: number, to_j: number) {
    // find the current location of name
    const [i, j] = this.get_grid_loc(name);
    // get the diff between
    const delta_i = to_i - i;
    const delta_j = to_j - j;
    logger.log(`${name} at (${i},${j}) ==> ${to_i},${to_j}`);
  }

  fix_grid(correction: Record<string, string>) {
    // don't create a new grid, build a transform matrix
    // from the corrections
    for (const [name, loc] of Object.entries(correction)) {
      const [i, j] = loc.split(',').map(num);
      this.transform_grid(name, i!, j!);
    }
  }

  get_grid_loc(name: string): [i: number, j: number] {
    return this.grid_loc_by_name.get(name)!;
    // const n = num(name);
    // for (let i = 0; i < this.grid.length; i++) {
    //   for (let j = 0; j < this.width; j++) {
    //     if (this.grid[i]![j] == n) return [i, j];
    //   }
    // }
    // return [0, 0];
  }

  old_graph_to_grid() {
    logger.log('old graph to grid');
    this.grid_old = [];

    // the corners are the ones that have only two edges, get the first one
    let corners: Node[] = [];
    for (const n of this.g_old.nodes.values()) {
      if (n.edges.size == 2) {
        corners.push(n);
      }
    }
    if (corners.length != 4) throw new Error('could not find four corners');

    // figure out the top row
    let tl: Node = corners[0]!;
    let tr: Node | null = null;
    let row: Edge[] | null = null;
    for (const candidate of corners.slice(1)) {
      const path = tl?.minpath(candidate);
      logger.log(path?.map((e) => e.id));
      if (path && path.length == this.width - 1) {
        tr = candidate;
        row = path;
        break;
      }
    }

    // for each row, put the items into the grid
    const used = new Set<string>();
    for (let i = 0; i < this.width; i++) {
      let cur: Node = tl;
      if (!row || !tr) {
        throw new Error('could not find top path');
      }
      this.grid_old[i] = new Array(this.width);
      this.grid_old[i]![0] = tl;
      this.grid_old[i]![this.width - 1] = tr;
      used.add(tl.id);
      used.add(tr.id);
      // there's one less edge than there are nodes, and we did the last col already
      for (let j = 0; j < this.width - 2; j++) {
        const edge = row[j]!;
        used.add(edge.id);
        const next = edge.other(cur);
        this.grid_old[i]![j + 1] = next;
        used.add(next.id);
        cur = next;
      }

      // this row is done
      // pick a new tl, tr, and row path
      const next: Node[] = [];
      for (const node of [tl, tr]) {
        for (const edge of node.edges.values()) {
          if (used.has(edge.id)) continue;
          if (used.has(edge.a.id) && used.has(edge.b.id)) continue;
          next.push(edge.other(node));
          break;
        }
      }

      // if we are out of nodes, then we are done
      if (next.length < 2) break;
      [tl, tr] = next as [a: Node, b: Node];
      row = tl.minpath(tr);
    }
  }

  print_grid() {
    // put items from the graph into the grid according to their edges
    let out = '';
    for (let row = 0; row < this.width; row++) {
      for (let col = 0; col < this.width; col++) {
        const index = this.grid[row]![col]!;
        const name = this.graph.nodes[index]!.name;
        out += '+' + name.padStart(3, '0') + '+';
      }
      out += '\n';
    }
    logger.force(out);
  }

  part1(): number {
    this.graph.do_floyd();
    // find the floyd node with the smallest total distance to all other nodes
    let smallmax = Number.MAX_SAFE_INTEGER;
    let minnode: number = 0;
    const dist = this.graph.floyd.dist;
    for (let i = 0; i < dist.length; i++) {
      const row = dist[i]!;
      const max = row.reduce((prev, curr) => Math.max(prev, curr), 0);
      if (max < smallmax) {
        minnode = num(this.graph.nodes[i]!.name);
        smallmax = max;
      }
    }
    // this.graph_to_grid();
    // this.print_grid();
    // get the middle item
    // const mid = Math.floor(this.width / 2);
    // return Number(this.grid[mid]![mid]!);
    return minnode;
  }

  part2(correction: Record<string, string>, target: string): string {
    this.graph_to_grid();
    this.fix_grid(correction);
    const [i, j] = this.get_grid_loc('7');
    return [i, j].join(',');
  }
}

function test() {
  const input = `7-8
6-9,8
1-4,6
5-7,6,2
9-2,4
3-1
8-3`;
  const expected = 6;
  const data = new d6_handler(input);
  // const a = data.g_old.get_node('7');
  // const b = data.g_old.get_node('8');
  // const c = data.g_old.get_node('6');
  // logger.log(a.minpath(b)!.map((e) => e.id));
  // logger.log(a.minpath(c)!.map((e) => e.id));
  // logger.log(data.graph.minpath('7', '8'));
  // logger.log(data.graph.minpath('7', '6'));
  data.graph.do_floyd();
  data.graph_to_grid();
  data.print_grid();
  logger.log(data.graph.path('7', '8'));
  logger.log(data.graph.path('7', '6'));
  logger.log(data.graph.path('7', '4'));
  expect(input, data.part1(), expected);

  // reuse the same data
  const correction = {
    '1': '11,20',
    '2': '10,22',
    '3': '12,20',
    '7': '12,22',
  };
  expect(input, data.part2(correction, '7'), '12,22');
}

function Day6(): (string | number)[] {
  test();

  if (use_test) {
    process.exit();
  }

  let input: string = readFileSync('d6-input.txt', `utf-8`).trim();
  let data = new d6_handler(input);
  let correction = {};
  let target = '2026';
  return [data.part1(), data.part2(correction, target)];
}

log(Day6());
