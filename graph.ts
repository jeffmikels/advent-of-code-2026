import { log } from './main';

export class Node {
  graph: Graph | undefined;
  edges: Map<string, Edge> = new Map();

  // siblings: Map<string, Node> = new Map();
  // siblingsByDistance: Map<number, Map<string, Node>> = new Map();

  constructor(
    public id: string,
    public content: string,
  ) {}
  link(other: Node, distance: number) {
    this.graph!.link(this, other, distance);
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
    a = this.#upsert_node(a);
    b = this.#upsert_node(b);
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
