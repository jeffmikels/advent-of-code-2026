import { p } from './main';

class Node {
  graph: Graph | undefined;
  edges: Map<string, Edge> = new Map();

  // siblings: Map<string, Node> = new Map();
  // siblingsByDistance: Map<number, Map<string, Node>> = new Map();

  constructor(
    public id: string,
    public content: string
  ) {}
  link(other: Node, distance: number) {
    this.graph!.link(this, other, distance);
  }

  findpath(length: number, distance: number, target: Node, seen: Set<string> = new Set()): null | Edge[] {
    // if (target === this || target.id == this.id) return [];
    p(`Finding ${length} path, size ${distance} from: ${this.id} to: ${target.id}`);
    p({ id: this.id, length, distance, target: target.id });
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
    p('edges to check: ', edges.map((e) => e.id).join(' '));
    for (const edge of edges) {
      const other = edge.other(this);
      if (seen.has(other.id)) continue;
      p('following edge', edge.id);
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

class Edge {
  id: string;
  constructor(
    public a: Node,
    public b: Node,
    public distance: number
  ) {
    this.id = [a.id, b.id].sort().join(':');
  }
  other(n: Node): Node {
    if (n !== this.a && n !== this.b) {
      throw new Error('node not connected to edge');
    }
    return this.a === n || this.a.id === n.id ? this.b : this.a;
  }
}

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

  link(a: Node, b: Node, distance: number) {
    a = this.#upsert_node(a);
    b = this.#upsert_node(b);
    const edge = new Edge(a, b, distance);
    this.#upsert_edge(edge);
  }

  findAllCycles(count: number): Edge[][] {
    let ret: Edge[][] = [];
    // keep track of found cycles to avoid duplicates
    const found = new Set<string>();
    const visited = new Set<string>();
    for (const node of this.nodes.values()) {
      visited.add(node.id);
      const distances = new Set(node.edges.values().map((e) => e.distance));
      for (const distance of distances) {
        const cycle = node.findcycle(count, distance);
        if (!cycle) {
          p('No cycle: ', { from: node.id, distance });
          continue;
        }
        const cycleId = cycle
          .map((e) => e.id)
          .sort()
          .join(',');
        if (!found.has(cycleId)) {
          found.add(cycleId);
          ret.push(cycle);
        }
      }
    }
    return ret;
  }
}
