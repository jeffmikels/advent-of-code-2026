import { use_test, log, expect } from './main.ts';
import { readFileSync } from 'fs';

class dx_handler {
  input: string;

  constructor(input: string) {
    this.input = input;
  }

  part1(): number | string {
    return 0;
  }

  part2(): number | string {
    return 0;
  }
}

function test() {
  const map1 = {};
  for (const [input, v] of Object.entries(map1)) {
    const data = new dx_handler(input);
    expect(input, data.part1(), v);
  }

  const map2 = {};
  for (const [input, v] of Object.entries(map2)) {
    const data = new dx_handler(input);
    expect(input, data.part2(), v);
  }
}

function DayX(): (string | number)[] {
  test();

  if (use_test) {
    process.exit();
  }

  let input: string = readFileSync('dx-input.txt', `utf-8`).trim();
  let data = new dx_handler(input);
  return [data.part1(), data.part2()];
}

log(DayX());
