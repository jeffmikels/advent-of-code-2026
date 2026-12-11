import { use_test, log, expect, logger } from './main.ts';
import { readFileSync } from 'fs';

function try_numeric(arg: string): number | false {
  try {
    return num(arg);
  } catch {
    return false;
  }
}

function num(arg: string | number): number {
  const e = Number(arg);
  if (isNaN(e)) throw new Error('received non-numeric value: ' + arg);
  return e;
}

function appendEach(source: string[][], incoming: string[]): string[][] {
  const ret = [];
  for (const row of source) {
    for (const elem of incoming) {
      ret.push([...row, elem]);
    }
  }
  return ret;
}

// generator yielding all n-long combinations of the source material
function getNCombo(source: string[], n: number): string[][] {
  if (n == 1) return source.slice().map((e) => [e]);
  const current = getNCombo(source, n - 1);
  return appendEach(current, source);
}

class microwave {
  buttons: string[];
  current: string;

  // the buttons that will cause a numeric increase
  append_buttons: Set<string>;
  start_buttons: Set<string>;
  mult_buttons: string[] = [];
  replace_buttons: Map<string, string> = new Map();
  has_oct = false;
  has_back = false;

  get numeric() {
    return num(this.current);
  }

  constructor(input: string) {
    // build the buttons from the string
    this.current = '0';
    this.buttons = input.split(' ').map((e) => e.replace(/[\[\]]/g, ''));
    this.append_buttons = new Set(this.buttons.filter((e) => try_numeric(e) !== false));
    this.start_buttons = new Set(this.buttons.filter((e) => try_numeric(e) !== false || e.startsWith('0->')));
    this.mult_buttons = this.buttons.filter((e) => e.match(/^[\/\*]/));
    this.replace_buttons = new Map(
      this.buttons.map((e) => {
        const m = e.match(/(\d+)->/);
        return [m ? m[1]! : ' ', e];
      })
    );
    this.replace_buttons.delete(' ');
    this.has_back = this.buttons.includes('bksp');
    this.has_oct = this.buttons.includes('oct');
  }

  // based on the current value, which buttons will do something
  // ALWAYS ignore buttons that will make the result go back to 0
  // because if we ever get back to 0, it's the same as starting over
  // which will end this sequence
  get_effective_next_buttons(): string[] {
    const n = this.numeric;
    const c = this.current;
    if (c == '0') return this.start_buttons.values().toArray();
    let effective = [];
    if (n > 1) effective.push(...this.mult_buttons); // allow mult/divide only if over 1
    if (c.length > 1 && this.has_back) effective.push('bksp'); // ignore bksp if c.length == 1
    if (c.length < 4) effective.push(...this.append_buttons); // ignore append if already too long
    if (n > 7 && this.has_oct) effective.push('oct'); // ignore oct if it wouldn't change anything
    for (const [k, v] of this.replace_buttons.entries()) {
      if (this.current.includes(k)) effective.push(v); // ignore replace buttons if their target is missing
    }
    return effective;
  }

  // return the sequences <= maxlen that result in a number
  get_effective_sequences(maxlen: number): string[][] {
    // the first button press must be an increment button or we are wasting a press
    let combos: string[][] = this.buttons.filter((e) => this.start_buttons.has(e)).map((e) => [e]);
    let accum = combos.slice();
    for (let i = 0; i < maxlen - 1; i++) {
      const next = appendEach(accum, this.buttons);
      // keep the original non-appended sequences too
      combos = [...combos, ...next];
      accum = next;
    }
    return combos;
  }

  press(index: number) {
    const button = this.buttons[index];
    if (!button) return;
    this.op(button);
  }
  #do_op(input: string): string {
    const n = try_numeric(input);
    if (n !== false) {
      if (this.current === '0') return input;
      return this.current + input;
    }
    if (input == 'bksp') {
      if (this.current.length == 1) return '0';
      return this.current.slice(0, -1);
    }
    if (input == 'oct') {
      let final = 0;
      let n = this.numeric;
      let exp = 0;
      while (n > 0) {
        // we are constructing the digits as if they are decimal to convert to string
        final += (n % 8) * 10 ** exp;
        exp++;
        n = Math.floor(n / 8);
      }
      return final.toString();
    }
    const prefix = input.slice(0, 1);
    if (prefix == '*') {
      const value = num(input.slice(1));
      return (this.numeric * value).toString();
    }
    if (prefix == '/') {
      const value = num(input.slice(1));
      return Math.floor(this.numeric / value).toString();
    }
    // last option
    const match = input.match(/(\d+)->(\d+)/);
    if (match) {
      const a = match[1]!;
      const b = match[2]!;
      return this.current.replaceAll(a, b);
    }
    throw new Error('invalid button! ' + input);
  }

  op(input: string) {
    const check = this.#do_op(input);
    if (check.length <= 4) {
      this.current = check;
    }
  }

  do_sequence(sequence: string[]) {
    for (const op of sequence) {
      this.op(op);
    }
  }

  clear() {
    this.current = '0';
  }
}
class d5_handler {
  input: string;
  m: microwave;

  constructor(input: string) {
    this.input = input;
    this.m = new microwave(input);
  }

  part1(): number {
    const m = this.m;
    const sequences = m.get_effective_sequences(3);
    for (const seq of sequences) {
      logger.log(seq);
    }
    const results = new Set<number>();
    for (const sequence of sequences) {
      m.clear();
      m.do_sequence(sequence);
      if (results.has(m.numeric)) continue;

      results.add(m.numeric);
      logger.log(sequence, m.current);
    }
    // sum the results
    return results.values().reduce((previous, current) => previous + current, 0);
  }

  part2(): number {
    const seen = new Set<string>(['0']);
    this.p2_recursive(seen);
    const sum = seen.values().reduce((prev, curr) => num(prev)! + num(curr)!, 0);
    return sum;
  }

  p2_recursive(seen: Set<string>, from: string = '0') {
    const m = this.m;
    seen.add(from); // make sure the from is in the seen values
    const queue = new Set<string>();

    // depth-first
    m.current = from;
    const sequences = m.get_effective_next_buttons();
    for (const sequence of sequences) {
      m.current = from;
      m.op(sequence);
      if (!seen.has(m.current) && m.current != from && m.current != '0') {
        logger.log('from:', from, 'seq', sequence, 'result', m.current);
        seen.add(m.current);
        queue.add(m.current);
      }
    }
    for (const f of queue.values()) {
      this.p2_recursive(seen, f);
    }
  }
}

function test() {
  const map1 = { [`[9] [*9] [/2] [1->9] [oct] [bksp]`]: 4268 };
  for (const [input, v] of Object.entries(map1)) {
    const h = new d5_handler(input);
    expect(input, h.part1(), v);
  }

  const map2 = { [`[9] [*9] [/2] [1->9] [oct] [bksp]`]: 35332647 };
  for (const [input, v] of Object.entries(map2)) {
    const data = new d5_handler(input);
    expect(input, data.part2(), v);
  }
}

function Day5(): string | number[] {
  test();

  if (use_test) {
    process.exit();
  }

  let input: string = readFileSync('d5-input.txt', `utf-8`).trim();
  let h = new d5_handler(input);
  return [h.part1(), h.part2()];
}

log(Day5());
