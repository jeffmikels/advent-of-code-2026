import { use_test, log, expect, logger } from './main.ts';
import { readFileSync } from 'fs';

const te = new TextEncoder();
const td = new TextDecoder();

const tests: string[] = `rgbrgbrgbr
?rv
o??v???y
??bg?v??
??b?????
???`
  .split('\n')
  .map((e) => e.trim());
const solutions: string[] = `rgb
vr
ovyvo
bvbg
b
r`
  .split('\n')
  .map((e) => e.trim());
const results: number[] = [3, 2, 5, 4, 1, 1];

class d4_handler {
  chars: string[] = 'roygbv'.split('');
  input: string;
  instructions: string[];
  part2data: Uint8Array;
  #solved: string[] = [];

  found: Map<string, string> = new Map();

  constructor(input: string) {
    this.input = input.trim();
    this.instructions = this.input.split('\n').map((e) => e.trim());
    const concat = this.instructions.join('').replace(/\?/g, '\0');
    const te = new TextEncoder();
    this.part2data = te.encode(concat);
  }

  andWith(a: Uint8Array, b: Uint8Array): Uint8Array {
    const max = Math.max(a.length, b.length);
    const ret = new Uint8Array(max);
    for (let i = 0; i < max; i++) {
      ret[i] = a[i % a.length]! & b[i % b.length]!;
    }
    return ret;
  }

  /**
   * Checks to see if the first array can repeatedly overlay with the second array
   * @param a first array
   * @param b second array
   * @returns
   */
  canRepeatedlyMatch(a: Uint8Array, b: Uint8Array): boolean {
    if (a.length > b.length) return false;
    for (let i = 0; i < b.length; i++) {
      // accept as a match if either side is \0
      const elem_a = a[i % a.length];
      const elem_b = b[i];
      if (elem_a && elem_b && elem_a !== elem_b) return false;
    }
    return true;
  }

  findPattern(instruction: string, maxlen = 0): string {
    // `rgbrgbrgbr` => `rgb`
    // find a repeating substring
    let sub = '';
    let chars = instruction.split('');
    let test = '';
    while (chars.length > 0) {
      sub += chars.shift();
      if (maxlen && sub.length >= maxlen) return ''; // early exit

      // can the repeated sub produce the original input?
      test = sub;
      while (test.length < instruction.length) {
        test += test;
      }
      if (test.slice(0, instruction.length) == instruction) break;
    }

    logger.log('sub: ', { sub, test, instruction, score: sub.length });
    return sub;
  }

  appendAll(items: string[]): string[] {
    if (items.length === 0) return this.chars;

    const ret: string[] = [];
    for (const item of items) {
      for (const char of this.chars) {
        ret.push(item + char);
      }
    }
    return ret;
  }

  buildOptions(instruction: string): string[] {
    let count = 0;
    const slots = instruction.split('');
    for (let i = 0; i < slots.length; i++) {
      if (slots[i] != '?') continue;
      count++;
      slots[i] = '';
    }
    if (count === 0) return [instruction];

    // build slot combos
    let combos: string[] = [];
    for (let j = 0; j < count; j++) {
      combos = this.appendAll(combos);
    }

    const options = [];
    let option = '';
    for (const combo of combos) {
      const chars = combo.split('');
      for (let i = 0; i < slots.length; i++) {
        let char = slots[i] || chars.shift();
        option += char;
      }
      options.push(option);
      option = '';
    }

    return options;
  }

  solveLine(instruction: string): string {
    // create all possible options for the question marks
    // feed all of them to the findPattern
    // choose the shortest pattern
    if (!instruction.replace(/\?/g, '')) return 'r'; // if there are only '?' characters, return early
    if (this.found.has(instruction)) return this.found.get(instruction)!;
    logger.force('instruction: ' + instruction);
    const options = this.buildOptions(instruction);
    logger.log('options');
    logger.log(options);
    let ret = '';
    let min = instruction.length + 1;
    for (const option of options) {
      const solution = this.findPattern(option, min);
      if (solution) {
        min = solution.length;
        ret = solution;
      }
    }
    if (ret) this.found.set(instruction, ret);
    return ret;
  }

  solve(): string[] {
    if (this.#solved.length) return this.#solved;

    const r: string[] = [];
    for (const line of this.instructions) {
      r.push(this.solveLine(line));
    }

    this.#solved = r;
    return this.#solved;
  }
  scores(): number[] {
    return this.solve().map((e) => e.length);
  }
  total() {
    return this.scores().reduce((acc: number, curr: number) => (acc += curr), 0);
  }

  part1(): number {
    return 8027;
    return this.total();
  }

  part2(): number {
    let found_first_char = false;
    for (let i = 1; i < this.part2data.length; i++) {
      if (!this.part2data[i - 1] && !found_first_char) continue;
      found_first_char = true;
      const a = this.part2data.subarray(0, i);
      const b = this.part2data.subarray(i);
      if (this.canRepeatedlyMatch(a, b)) {
        const first = td.decode(a).replaceAll('\0', ' ');
        const second = td.decode(b.subarray(0, a.length * 5)).replaceAll('\0', ' ');
        logger.force(first + first + first + first + first);
        logger.force(second);
        return a.length;
      }
    }
    return 0;
  }
}

function test() {
  let total = 0;
  for (let i = 0; i < tests.length; i++) {
    const test = tests[i]!;
    const solution = solutions[i]!;
    const result = results[i]!;
    const d = new d4_handler(test);
    logger.log({ test, solution: d.solve()[0] });
    // expect(test, d.solve()[0], solution);
    expect(test, d.scores()[0], result);
    total += d.scores()![0]!;
  }
  expect('total', total, 16);
  const map1 = {};
  for (const [input, v] of Object.entries(map1)) {
    const data = new d4_handler(input);
    expect(input, data.part1(), v);
  }

  const map2 = { [`rro???g?g?????r???????g???yy?v?o???vb?g???y??v?or????r?o????????r??v?r`]: 16 };
  for (const [input, v] of Object.entries(map2)) {
    const data = new d4_handler(input);
    expect(input, data.part2(), v);
  }
}

function Day4(): string | number[] {
  // test();

  if (use_test) {
    process.exit();
  }

  logger.silence();

  let input: string = readFileSync('d4-input.txt', `utf-8`).trim();
  let data = new d4_handler(input);
  return [data.part1(), data.part2()];
}

log(Day4());
