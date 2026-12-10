import { use_test, log, expect } from './main.ts';
import { readFileSync } from 'fs';

type d2_data = any;

const positions = 'roygbv'.split('');
const position_map = new Map();
for (const [k, v] of Object.entries(positions)) {
  position_map.set(v, Number(k));
}
const position_count = positions.length;

function d2_parse(input: string): d2_data {
  let retval: d2_data = {};
  return retval;
}

// given a starting position, how far to the next position
function distance(from: string, to: string) {
  if (from === to) return position_count;
  const startv = position_map.get(from);
  const targetv = position_map.get(to);
  const d = (position_count + targetv - startv) % position_count;
  return d ? d : position_count;
}

function measure_sequence(sequence: string, starts_on = 'r') {
  let sum = 0;
  const steps = sequence.split('');
  for (let step of steps) {
    sum += distance(starts_on, step);
    starts_on = step;
  }
  log(`${sequence} => ${sum}`);
  return sum;
}

function maximize_sequence(sequence: string, starts_on = 'r'): number {
  // re-arrange the input to maximize the distance
  // or select the items that will maximize the distance
  // all we need to do is to get the counts of each instruction
  // and decrement those counts as we use them
  const steps = sequence.split('');
  const counts = new Map<string, number>();
  for (const step of steps) {
    counts.set(step, (counts.get(step) ?? 0) + 1);
  }
  log(counts);

  // from r, the greatest distance is r... do all the r's
  // then do all the v's, then all the b's and so on
  const stack: string[] = 'oygbvr'.split('');
  let sum = 0;

  let cursor = 'r';
  while (true) {
    const step = stack.pop();
    if (!step) break;
    log(`Doing all ${step} steps`);
    while (true) {
      // have we used all these moves from the instruction list?
      const steps_left = counts.get(step);
      if (!steps_left) break;

      // travel that far
      sum += distance(cursor, step);
      cursor = step;
      counts.set(step, steps_left - 1);
    }
    // we have traveled to all the matching letters
  }
  return sum;
}

function d2(data: d2_data, part: number): number {
  if (part == 1) {
    return measure_sequence(data);
  }
  return maximize_sequence(data);
}

function test() {
  const map = { obbvb: 16, roygbv: 11, vbgyor: 30, vvvvvv: 35 };
  for (const [k, v] of Object.entries(map)) {
    expect(k, measure_sequence(k), v);
  }

  const map2 = { vrvbvg: 33, groovyyoyo: 55, roygbvroygbvroygbv: 103 };
  for (const [k, v] of Object.entries(map2)) {
    expect(k, maximize_sequence(k), v);
  }
}

function Day2(): string | number[] {
  const waypoint_order = `roygb`;
  let input: string = readFileSync('d2-input.txt', `utf-8`).trim();
  test();

  if (use_test) {
    process.exit();
  }

  return [d2(input, 1), d2(input, 2)];
}

log(Day2());
