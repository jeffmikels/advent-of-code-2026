export class DependencyTree {
  static _depends_on = new Map<string, DependencyTree>();

  _children: Set<DependencyTree> = new Set();
  _parents: Set<DependencyTree> = new Set();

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

  constructor(public name: string) {
    if (DependencyTree.has(name)) {
      throw new Error('cannot create multiple instances of a dependency item');
    }
  }

  static set(parent: string, child: string) {
    const p = DependencyTree.get(parent);
    p.addchild(child);
    return p;
  }

  static get(name: string): DependencyTree {
    const e = DependencyTree._depends_on.get(name);
    if (e) {
      return e;
    }
    const n = new DependencyTree(name);
    DependencyTree._depends_on.set(name, n);
    return n;
  }

  static has(name: string): boolean {
    return DependencyTree._depends_on.has(name);
  }

  addchild(child: string) {
    const c = DependencyTree.get(child); // create if needed
    this._children.add(c);
    c._parents.add(this);
    return c;
  }

  addparent(parent: string) {
    const p = DependencyTree.get(parent);
    this._parents.add(p);
    p._children.add(this);
    return p;
  }
}
