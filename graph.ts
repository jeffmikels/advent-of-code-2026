import { p } from './main';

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
    // this.siblings.set(other.id, other);
    // const existing = this.siblingsByDistance.get(distance) ?? new Map();
    // existing.set(other.id, other);
    // this.siblingsByDistance.set(distance, existing);

    const edge = new Edge(this, other, distance);
    this.graph?.add(other);
    this.edges.set(other.id, edge);
    other.edges.set(this.id, edge);
  }

  findpath(length: number, distance: number, target: Node, seen: Set<string> = new Set()): null | Edge[] {
    // if (target === this || target.id == this.id) return [];

    if (length == 1) {
      // do we have a direct connection to the other node with the right distance?
      const edge = this.edges.get(target.id);
      if (edge && edge.distance == distance) {
        return [edge];
      }
    }
    const edges = this.edges
      .values()
      .filter((e) => e.distance === distance && !seen.has(e.other(this).id))
      .toArray();

    seen.add(this.id);
    seen.delete(target.id);
    for (const edge of edges) {
      const other = edge.other(this);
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
  constructor(
    public a: Node,
    public b: Node,
    public distance: number,
  ) {
    this.id = `${a.id}:${b.id}`;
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
  add(node: Node) {
    node.graph = this;
    this._root ??= node;
    this.nodes.set(node.id, node);
  }

  findAllCycles(count: number): Edge[][] {
    let ret: Edge[][] = [];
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
        ret.push(cycle);
      }
    }
    return ret;
  }
}
