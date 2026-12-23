export type TypedArray =
  | Int8Array
  | Uint8Array
  | Uint8ClampedArray
  | Int16Array
  | Uint16Array
  | Int32Array
  | Uint32Array
  | Float32Array
  | Float64Array
  | BigInt64Array
  | BigUint64Array;

export function make2DArray<T extends TypedArray>(
  dim_i: number,
  dim_j: number,
  constructor: new (size: number) => T,
): T[] {
  const size = dim_i * dim_j;
  const buffer: T = new constructor(size);
  const grid: T[] = new Array(dim_i);
  for (let i = 0; i < dim_i; i++) {
    const start = i * dim_j;
    const row = buffer.subarray(start, start + dim_j) as T;
    grid[i] = row;
  }
  return grid;
}

export function try_numeric(arg: string): number | false {
  try {
    return num(arg);
  } catch {
    return false;
  }
}

export function num(arg: string | number): number {
  const e = Number(arg);
  if (isNaN(e)) throw new Error('received non-numeric value: ' + arg);
  return e;
}

export function appendEach(source: string[][], incoming: string[]): string[][] {
  const ret = [];
  for (const row of source) {
    for (const elem of incoming) {
      ret.push([...row, elem]);
    }
  }
  return ret;
}

export function empty(a: any) {
  if (!a) return true;
  if (typeof a == 'object') return Object.keys(a).length == 0;
}

export class Grid<T extends TypedArray> {
  data: T[];
  #_builder: new (size: number) => T;
  constructor(
    public width: number,
    public height: number,
    constructor: new (size: number) => T,
  ) {
    this.#_builder = constructor;
    this.data = make2DArray<T>(this.width, this.height, constructor);
  }

  set(i: number, j: number, value: number) {
    // if (i >= this.height || j >= this.width) {}
    this.data[i]![j]! = value;
  }

  // transform(m: Matrix): Grid<T> {
  //   const new_width =
  //   const next = new Grid<T>(this.width, this.height, this.#_builder);

  //   for (let y = 0; y < next.height; y++) {
  //     for (let x = 0; x < next.width; x++) {
  //       const [newx, newy] = m.apply(x, y);
  //       this.set();
  //     }
  //   }
  // }
}

export class Matrix {
  dx1: number;
  dx2: number;
  dy1: number;
  dy2: number;
  tx: number;
  ty: number;
  constructor(public m: number[][]) {
    this.dx1 = m[0]![0]!;
    this.dy1 = m[0]![1]!;
    this.dx2 = m[1]![0]!;
    this.dy2 = m[1]![1]!;
    this.tx = m[0]![2]!;
    this.ty = m[1]![2]!;
  }
  static identity() {
    return new Matrix([
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ]);
  }
  static from(transforms: [input: [x: number, y: number], output: [x: number, y: number]][]) {
    if (transforms.length < 3) {
      throw new Error('To compute a transform, we need at least three pairings');
    }
    // affine matrix : translation, rotation, scale, shear
    // M = Y (X^-1)
    // Y = | x1  x2  x3 |
    //     | y1  y2  y3 |
    //     |  1   1   1 |
    //
    // X = | x'1 x'2 x'3 |
    //     | y'1 y'2 y'3 |
    //     |   1   1   1 |
    // outx1 = x1 * a + y1 * b + tx
    // outx2 = x2 * a + y2 * b + tx
    // outx3 = x3 * a + y3 * b + tx

    // outx1 - x1 * a - y1 * b = tx
    // outx2 - x2 * a - y2 * b = tx
    // -----------------------------
    // (outx1 - outx2) - (y1 + y2)b = a
    // ----------------------------
    //        (x1 + x2)

    // outx2 - x2 * a - y2 * b = tx
    // outx3 - x3 * a - y3 * b = tx

    // outy = x * c + y * d + ty
    /*

    input:
    4--9--2
    |  |  |
    1--6--5
    |  |  |
    3--8--7

    transform results:
    '1' 0,1 => 11,20
    '2' 2,0 => 10,22
    '3' 0,2 => 12,20

    dx
    11 = 0 * a + 1 * b + tx
    10 = 2 * a + 0 * b + tx
    12 = 0 * a + 2 * b + tx

    11 - 0 * a - 1 * b = tx
    10 - 2 * a - 0 * b = tx
    12 - 0 * a - 2 * b = tx

    a = 0
    b = 1
    tx = 10

    dy
    20 - 0 * c - 1 * d = ty
    22 - 2 * c - 0 * d = ty
    20 - 0 * c - 2 * d = ty

    c = 1
    d = 0
    ty = 20

    0 1 10
    1 0 20
    0 0 1
    
    */
  }

  /*
  x' = | a  b  tx || x |
  y'   | c  d  ty || y |
       | 0  0   1 ||
  x' = ax + by + tx
  y' = cx + dy + ty
  */
  apply(x: number, y: number, t: number = 1): [x: number, y: number] {
    const m = this.m;
    const x1 = x * this.dx1 + y * this.dy1 + this.tx;
    const y1 = x * this.dx2 + y * this.dy2! + this.ty;
    return [x1, y1];
  }
}

export class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}

  // return the point midway between the two points
  static between(a: Point, b: Point) {
    const midx = (a.x + b.x) / 2;
    const midy = (a.y + b.y) / 2;
    return new Point(midx, midy);
  }

  static otherside(side: Point, mid: Point): Point {
    // midx * 2 - a.x = b.x
    const { dx, dy } = side.offsetTo(mid);
    return side.translated(dx * 2, dy * 2);
  }

  // point.translated(point.offsetTo(other)) == other
  offsetTo(other: Point) {
    return { dx: other.x - this.x, dy: other.y - this.y };
  }

  translated(dx: number, dy: number): Point {
    return new Point(this.x + dx, this.y + dy);
  }

  scaled(factor: number, rounder: (e: number) => number = Number) {
    return new Point(rounder(this.x * factor), rounder(this.y * factor));
  }

  d2from(other: Point): number {
    const { dx, dy } = this.offsetTo(other);
    return dx ** 2 + dy ** 2;
  }

  toString() {
    return [this.x, this.y].join(',');
  }
}
