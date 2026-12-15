type TypedArray =
  | Int8Array
  | Uint8Array
  | Uint8ClampedArray
  | Int16Array
  | Uint16Array
  | Int32Array
  | Uint32Array
  | Float32Array
  | Float64Array;

export function make2DArray<T extends TypedArray>(
  rows: number,
  cols: number,
  constructor: new (size: number) => T,
): T[] {
  const size = rows * cols;

  const buffer = new constructor(size);
  const grid: T[] = new Array(rows);
  for (let r = 0; r < rows; r++) {
    const start = r * cols;
    // subarray() returns a view sharing the same ArrayBuffer (zero-copy)
    grid[r] = buffer.subarray(start, start + cols) as T;
  }

  return grid;
}
