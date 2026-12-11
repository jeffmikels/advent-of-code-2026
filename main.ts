export const logger = {
  on: true,
  dbg(...args: any[]) {
    this.on && console.log(...args);
  },
  out(...args: any[]) {
    const out = args.map(String).join(', ');
    this.on && process.stdout.write(out + '\n');
  },
  force: console.log,
  log: console.log,
  silence() {
    this.on = false;
    this.log = () => {};
  },
};

export const use_test = process.argv.includes('test');
export const log = logger.log;

export function expect(name: string, a: any, b: any) {
  if (a !== b) {
    log(`\n${name}: ${a} DOES NOT EQUAL ${b}`);
    process.exit();
  }
  log(`\n${name}: ${a} EQUALS ${b}`);
}
