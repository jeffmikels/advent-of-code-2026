import { use_test, log, expect } from './main.ts';
import { readFileSync } from 'fs';

class d6_handler {
  input: string;

  constructor(input: string) {
    this.input = input;
  }

  part1(): number {
    return 0;
  }

  part2(): number {
    return 0;
  }
}

function test() {
  const map1 = {};
  for (const [input, v] of Object.entries(map1)) {
    const data = new d6_handler(input);
    expect(input, data.part1(), v);
  }

  const map2 = {};
  for (const [input, v] of Object.entries(map2)) {
    const data = new d6_handler(input);
    expect(input, data.part2(), v);
  }
}

function Day6(): string | number[] {
  test();

  if (use_test) {
    process.exit();
  }

  let input: string = readFileSync('d6-input.txt', `utf-8`).trim();
  let data = new d6_handler(input);
  return [data.part1(), data.part2()];
}

log(Day6());
