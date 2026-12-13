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
  constructor: new (size: number) => T
): T[] {
  const size = dim_i * dim_j;
  const buffer: T = new constructor(size);
  const grid: T[] = [];
  for (let i = 0; i < dim_i; i++) {
    const start = i * dim_j;
    const row = buffer.subarray(start, start + dim_j) as T;
    grid.push(row);
  }
  return grid as T[];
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
