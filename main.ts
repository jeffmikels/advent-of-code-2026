export const use_test = process.argv.includes('test');
export const p = console.log;

export function expect(name: string, a: any, b: any) {
  if (a !== b) {
    p(`${name}: ${a} DOES NOT EQUAL ${b}`);
    process.exit();
  }
  p(`${name}: ${a} EQUALS ${b}`);
}
