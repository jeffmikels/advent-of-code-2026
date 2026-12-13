import { log, logger } from './main';
import { num } from './tools';
import { make2DArray } from './typed2d';

export class MinGraph {
  nodes: Map<string, Set<string>> = new Map();
  pathcache: Map<string, string[]> = new Map();
  dij_table: Map<string, [distance: number, prev: string]> = new Map();
  floyd: Record<'dist' | 'prev', Uint16Array[]> = { dist: [], prev: [] };
  nodelist: Array<string> = [];
  name2index: Record<string, number> = {};

  get(n: string) {
    if (this.nodes.has(n)) {
      return this.nodes.get(n)!;
    }
    this.nodes.set(n, new Set());
    this.name2index[n] = this.nodelist.length;
    this.nodelist.push(n);
    return this.nodes.get(n)!;
  }
  link(a: string, b: string) {
    const na = this.get(a);
    const nb = this.get(b);
    na.add(b);
    nb.add(a);
  }

  do_floyd() {
    logger.log('starting Floyd Warshall');
    const size = this.nodelist.length;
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
    for (let i = 0; i < this.nodelist.length; i++) {
      const name = this.nodelist[i]!;
      const edges = this.get(name)!;
      for (const other of edges) {
        const j = this.name2index[other]!;
        const keya = [name, other].join(':');
        const keyb = [other, name].join(':');
        if (visited.has(keya)) continue;
        visited.add(keya);
        visited.add(keyb);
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

    // procedure Path(u, v) is
    //     if prev[u][v] = null then
    //         return []
    //     path = [v]
    //     while u ≠ v do
    //         v = prev[u][v]
    //         path.prepend(v)
    //     return path
    this.floyd = { dist, prev };
  }
  dij(start: string) {
    this.dij_table = new Map();
    // set the start node to 0
    this.dij_table.set(start, [0, '']);

    // keep track of the nodes we have visited
    const visited = new Set<string>();
    // keep track of the nodes we want to visit
    const unvisited = new Set<string>(this.nodes.keys().filter((e) => e != start));
    const distances = new Map<string, number>();

    let level = 0; // there are no weights, so we measure the 'steps' from the start node

    // we are now "visiting" the start node
    while (unvisited.size > 0) {
      level++;
      // measure from start to siblings
      const siblings = this.nodes.get(start) ?? [];
      for (const sib of siblings) {
        const [prev_distance, _] = this.dij_table.get(sib) ?? [Number.MAX_SAFE_INTEGER, ''];
        if (level < prev_distance) {
          this.dij_table.set(sib, [level, start]);
          distances.set(sib, level); // to help us find the next node to visit
        }
      }
      visited.add(start);
      // pick a new node
      let min_next = Number.MAX_SAFE_INTEGER;
      let next = '';
      for (const candidate of unvisited.values()) {
        const distance = distances.get(candidate) ?? Number.MAX_SAFE_INTEGER;
        if (distance < min_next) {
          next = candidate;
          min_next = distance;
        }
      }

      unvisited.delete(next);
      if (next) start = next;
      else {
        throw new Error('could not choose a next node');
      }
    }
  }

  minpath(
    from: string,
    to: string,
    stack: string[] = [],
    exclude: Set<string> = new Set(),
    maxlen = Number.MAX_SAFE_INTEGER,
  ): string[] | null {
    const pathkey = [from, to].join(':');
    if (this.pathcache.has(pathkey)) return this.pathcache.get(pathkey)!;

    // did some other caller already compute this path
    const first = stack[0];
    if (first) {
      let pk = [first, to].join(':');
      if (this.pathcache.has(pk)) return this.pathcache.get(pk)!;
    }

    stack.push(from);
    logger.log(stack);
    if (stack.length >= maxlen) return null;

    const seen = new Set(stack);
    if (seen.size != stack.length) {
      throw new Error('doing a backtrack on a node already visited!');
    }

    let minpath: string[] | null = null;

    const start = this.get(from);
    if (start.has(to)) minpath = [...stack, to];

    if (!minpath) {
      for (const next of start.values()) {
        if (seen.has(next) || exclude.has(next)) continue;
        const path = this.minpath(next, to, stack.slice(), exclude, maxlen);
        if (path && path.length <= maxlen) {
          minpath = path;
          maxlen = path.length;
        }
      }
    }

    if (minpath) {
      this.pathcache.set(pathkey, minpath);
      // also set the backwards direction
      const pk = [to, from].join(':');
      this.pathcache.set(pk, minpath.toReversed());
    }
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
