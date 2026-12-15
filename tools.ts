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
