import { use_test, log } from './main.ts';
import { readFileSync } from 'fs';

const input = readFileSync('day1-input.txt', `utf-8`);

type counts = Record<string, number>;
type pair = [string, number];

function parsed(): number[] {
  const numbers = input.split('\n').filter(Boolean);
  log(numbers);

  // find the three most common ids and multiply them together
  const idCounts: counts = {};
  for (const item of numbers) {
    idCounts[item] ??= 0;
    idCounts[item]++;
  }
  log(idCounts);

  const sorted: number[] = [...Object.entries(idCounts).sort((a: pair, b: pair) => b[1] - a[1])].map(([val, count]) =>
    Number(val),
  );
  return sorted;
}

function d1(data: number[]) {
  return (data[0] ?? 1) * (data[1] ?? 1) * (data[2] ?? 1);
}

function d2(data: number[]) {
  data.reverse();
  return (data[0] ?? 1) * (data[1] ?? 1) * (data[2] ?? 1);
}

function Day1() {
  const data = parsed();

  return [d1(data), d2(data)];
}

log(Day1());
