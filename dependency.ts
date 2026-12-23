import { num, Point } from './helpers';

export class DependencyTree {
  static _nodes = new Map<string, DependencyTree>();

  name: string;

  // _cycles: Set<DependencyTree> = new Set();
  _children: Set<DependencyTree> = new Set();
  _parents: Set<DependencyTree> = new Set();

  ancestor_stack: Array<string> = [];

  // if this dependency can be resolved, set the value here
  resolved: Point | null = null;
  resolver: () => Point | null = () => null;

  get parents(): DependencyTree[] {
    return this._parents.values().toArray();
    // return this._children
    //   .values()
    //   .map((e) => DependencyTree.get(e))
    //   .toArray();
  }

  get children(): DependencyTree[] {
    return this._children.values().toArray();
    // return this._children
    //   .values()
    //   .map((e) => DependencyTree.get(e))
    //   .toArray();
  }

  constructor(name: string) {
    if (DependencyTree.has(name)) {
      throw new Error('cannot create multiple instances of a dependency item');
    }
    this.name = name;
  }

  static set(parent: string, child: string) {
    const p = DependencyTree.get(parent);
    p.addchild(child);
    return p;
  }

  static get(name: string): DependencyTree {
    const e = DependencyTree._nodes.get(name);
    if (e) {
      return e;
    }
    const n = new DependencyTree(name);
    DependencyTree._nodes.set(name, n);
    return n;
  }

  static has(name: string): boolean {
    return DependencyTree._nodes.has(name);
  }

  get(name: string): DependencyTree {
    return this.addchild(name);
  }

  set(parent: string, child: string) {
    return DependencyTree.set(parent, child);
  }

  addchild(child: string) {
    const c = DependencyTree.get(child); // create if needed
    if (this.ancestor_stack.includes(child)) {
      console.warn(`${child} is ancestor of ${this.name}. Not adding as child.`);
      return c;
    }
    this._children.add(c);
    // c.ancestor_stack.push(this.name);
    c._parents.add(this);
    return c;
  }

  addparent(parent: string) {
    const p = DependencyTree.get(parent);
    this._parents.add(p);
    p._children.add(this);
    return p;
  }

  check_cycles(stack: string[] = []) {
    const set = new Set(stack);
    stack.push(this.name);
    for (const child of this._children) {
      if (set.has(child.name)) {
        // this._cycles.add(child);
        this._children.delete(child);
        // this._parents.delete(child);
        // child._cycles.add(this);
        child._parents.delete(this);
        // child._children.delete(this);
      } else {
        child.check_cycles([...stack]);
      }
    }
  }

  static check_all_cycles() {
    for (const node of DependencyTree._nodes.values()) {
      node.check_cycles();
    }
  }

  resolve(stack: string[] = []): Point | null {
    if (stack.includes(this.name)) return null;
    stack.push(this.name);
    if (this.resolved) return this.resolved;
    const r = this.resolver();
    if (!r) {
      for (const child of this._children) {
        const r2 = child.resolve([...stack]);
        if (r2) {
          this.resolved = r2;
          return r2;
        }
      }
    }
    return null;
  }
}
