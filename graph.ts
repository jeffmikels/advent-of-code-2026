import { log, logger } from './main';
import { num, make2DArray, empty } from './helpers';

export type NodeListItem = { index: number; name: string; edges: Set<string> };

export class MinGraph {
  // nodes: Map<string, Set<string>> = new Map();
  pathcache: Map<string, string[]> = new Map();
  dij_table: Map<string, [distance: number, prev: string]> = new Map();
  floyd: Record<'dist' | 'prev', Uint16Array[]> = { dist: [], prev: [] };
  nodes: Array<NodeListItem> = [];
  node_name_map: Map<string, number> = new Map();

  get(name: string) {
    if (this.node_name_map.has(name)) {
      const index = this.node_name_map.get(name)!;
      return this.nodes[index]!;
    }
    const index = this.nodes.length;
    const n = { index, name, edges: new Set<string>() };
    this.node_name_map.set(name, this.nodes.length);
    this.nodes.push(n);
    return n;
  }
  link(a: string, b: string) {
    const na = this.get(a);
    const nb = this.get(b);
    na.edges.add(b);
    nb.edges.add(a);
  }

  do_floyd() {
    logger.log('starting Floyd Warshall');
    const size = this.nodes.length;
    const dist = make2DArray<Uint16Array>(size, size, Uint16Array);
    for (const row of dist) {
      row.fill(Number.MAX_SAFE_INTEGER);
    }
    const prev = make2DArray<Uint16Array>(size, size, Uint16Array);
    // procedure FloydWarshallWithPathReconstruction() is
    //     for each edge (u, v) do
    //         dist[u][v] = w(u, v)  // The weight of the edge (u, v)
    //         prev[u][v] = u
    //     for each vertex v do
    //         dist[v][v] = 0
    //         prev[v][v] = v
    //     for k from 1 to |V| do // standard Floyd-Warshall implementation
    //         for i from 1 to |V|
    //             for j from 1 to |V|
    //                 if dist[i][j] > dist[i][k] + dist[k][j] then
    //                     dist[i][j] = dist[i][k] + dist[k][j]
    //                     prev[i][j] = prev[k][j]
    // for (let i = 0; i < this.nodes.size; i++) {
    //   for (let j = 0; j < this.nodes.size; j++) {
    //     prev[i]![j] = i;
    //   }
    // }
    const visited = new Set<string>();
    for (let i = 0; i < this.nodes.length; i++) {
      const { name, edges } = this.nodes[i]!;
      for (const other of edges) {
        const j = this.node_name_map.get(other)!;
        // const keya = [name, other].join(':');
        // const keyb = [other, name].join(':');
        // if (visited.has(keya)) continue;
        // visited.add(keya);
        // visited.add(keyb);
        dist[i]![j] = 1;
        prev[i]![j] = i;
        dist[j]![i] = 1;
        prev[j]![i] = j;
      }
    }

    for (let i = 0; i < size; i++) {
      dist[i]![i] = 0;
      prev[i]![i] = i;
    }
    for (let k = 0; k < size; k++) {
      for (let i = 0; i < size; i++) {
        for (let j = 0; j < size; j++) {
          if (dist[i]![j]! > dist[i]![k]! + dist[k]![j]!) {
            dist[i]![j]! = dist[i]![k]! + dist[k]![j]!;
            prev[i]![j] = prev[k]![j]!;
          }
        }
      }
    }
    this.floyd = { dist, prev };
  }

  path(from: string, to: string, include_names = true): (number | { name: string; index: number })[] {
    // procedure Path(u, v) is
    //     if prev[u][v] = null then
    //         return []
    //     path = [v]
    //     while u ≠ v do
    //         v = prev[u][v]
    //         path.prepend(v)
    //     return path
    if (empty(this.floyd)) {
      this.do_floyd();
    }
    const u = this.get(from).index;
    let v = this.get(to).index;
    const prev = this.floyd.prev!;
    const path: number[] = [v];
    while (u != v) {
      v = prev[u]![v]!;
      path.push(v);
    }
    const ret = path.toReversed();
    if (!include_names) return ret;
    return ret.map((i) => {
      const { name, index } = this.nodes[i]!;
      return { name, index };
    });
  }

  minpath(
    from: string,
    to: string,
    stack: string[] = [],
    exclude: Set<string> = new Set(),
    maxlen = Number.MAX_SAFE_INTEGER,
  ): string[] | null {
    if (empty(this.floyd)) {
      this.do_floyd();
    }
    const minpath = null;
    return minpath;
  }
}
export class Node {
  static _id: number = 0;
  __id: number; // internal id to see if we are duplicating objects
  graph: Graph | undefined;
  edges: Map<string, Edge> = new Map();

  // siblings: Map<string, Node> = new Map();
  // siblingsByDistance: Map<number, Map<string, Node>> = new Map();

  constructor(
    public id: string,
    public content: string,
  ) {
    this.__id = Node._id++;
  }
  link(other: Node, distance: number) {
    this.graph!.link(this, other, distance);
  }

  minpath(target: Node, stack: Node[] = []): Edge[] | null {
    stack.push(this);
    const seen = new Set<string>(stack.map((e) => e.id));

    if (!this.graph?.nodes.has(target.id)) throw new Error('target node does not exist in graph: ' + target.id);
    // check current edges for direct path first
    const queue = [];
    for (const e of this.edges.values()) {
      const other = e.other(this);
      if (other == target) return [e];
      if (seen.has(other.id)) continue;
      queue.push(e);
    }
    let minpath: Edge[] | null = [];
    for (const e of queue) {
      const other = e.other(this);
      const next_stack = stack.slice(); // use a copy for the next iteration
      const path = other.minpath(target, next_stack); // use a copy
      // we will prepend the edge to the path, so compare to length - 1
      if (path && (minpath.length == 0 || path.length < minpath.length - 1)) {
        minpath = [e, ...path];
      }
    }
    return minpath;
  }

  findpath(length: number, distance: number, target: Node, seen: Set<string> = new Set()): null | Edge[] {
    if (length == 1) {
      // do we have a direct connection to the other node with the right distance?
      const edge = this.edges.get(target.id);
      if (edge && edge.distance == distance) {
        return [edge];
      }
      return null;
    }

    seen.add(this.id); // only consider the target when length = 1
    const edges = this.edges
      .values()
      .filter((e) => e.distance == distance && !seen.has(e.other(this).id))
      .toArray();
    // p('edges to check: ', edges.map((e) => e.id).join(' '));
    for (const edge of edges) {
      const other = edge.other(this);
      if (seen.has(other.id)) continue;
      // p('following edge', edge.id);
      const path = other.findpath(length - 1, distance, target, seen);
      if (path) {
        return [edge, ...path];
      }
    }

    return null;
  }

  findcycle(count: number, distance: number, exclude: Set<string> = new Set()): null | Edge[] {
    return this.findpath(count, distance, this, exclude);
  }
}

export class Edge {
  id: string;

  static id(id1: string, id2: string) {
    return [id1.padStart(3, '0'), id2.padStart(3, '0')].sort().join(':');
  }
  constructor(
    public a: Node,
    public b: Node,
    public distance: number,
  ) {
    this.id = Edge.id(a.id, b.id);
  }
  other(n: Node): Node {
    if (n !== this.a && n !== this.b) {
      throw new Error('node not connected to edge');
    }
    return this.a === n || this.a.id === n.id ? this.b : this.a;
  }
}

export class Cycle {}

export class Graph {
  _root: Node | undefined;
  nodes: Map<string, Node> = new Map();
  edges: Map<string, Edge> = new Map();

  #upsert_node(n: Node) {
    const existing = this.nodes.get(n.id);
    if (existing) {
      existing.content = n.content;
      existing.edges = n.edges;
      existing.graph = this;
      return existing;
    }
    this.nodes.set(n.id, n);
    return n;
  }
  #upsert_edge(e: Edge) {
    e.a = this.#upsert_node(e.a);
    e.b = this.#upsert_node(e.b);
    const existing = this.edges.get(e.id);
    if (existing) {
      existing.a = e.a;
      existing.b = e.b;
      existing.distance = e.distance;
      return existing;
    }
    this.edges.set(e.id, e);
    e.a.edges.set(e.b.id, e);
    e.b.edges.set(e.a.id, e);
    return e;
  }
  get_node(id: string) {
    const existing = this.nodes.get(id);
    if (existing) {
      return existing;
    }

    const n = new Node(id, '');
    n.graph = this;
    this._root ??= n;

    this.nodes.set(n.id, n);
    return n;
  }
  get_edge(id1: string, id2: string) {
    const id = Edge.id(id1, id2);
    return this.edges.get(id);
  }

  link(a: Node, b: Node, distance: number) {
    // a = this.#upsert_node(a);
    // b = this.#upsert_node(b);
    const edge = new Edge(a, b, distance);
    this.#upsert_edge(edge);
  }

  findNCycles(limit: number): Edge[][] {
    let ret: Edge[][] = [];
    return ret;
  }

  findAllCycles(count: number): Edge[][] {
    let ret: Edge[][] = [];
    // keep track of found cycles to avoid duplicates
    const found = new Set<string>();
    for (const node of this.nodes.values()) {
      const distances = new Set(node.edges.values().map((e) => e.distance));
      for (const distance of distances) {
        let exclude = new Set<string>();
        const cycles = [];
        while (true) {
          const cycle = node.findcycle(count, distance, new Set(exclude.values()));
          if (!cycle) break;
          cycles.push(cycle);
          for (const edge of cycle) {
            exclude.add(edge.a.id);
            exclude.add(edge.b.id);
          }
        }
        if (cycles.length == 0) {
          continue;
        }
        for (const cycle of cycles) {
          const cycleId = cycle
            .map((e) => [e.a.id, e.b.id])
            .flat()
            .sort()
            .join(',');
          if (!found.has(cycleId)) {
            found.add(cycleId);
            ret.push(cycle);
          }
        }
      }
    }
    return ret;
  }
}
