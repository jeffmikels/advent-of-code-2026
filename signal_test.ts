import { Point } from './helpers';
import { computed, effect, signal } from './signal';

/*
A is at 10606,13707
F is at 9960,13817
E is at 10379,13888
B is +17,-161 from A
D is between E and B
C is -91,+60 from D
G is +0,-0 from H
SHOVEL is between F and C
*/

const a = signal<Point>(new Point(10606, 13707));
const f = signal<Point>(new Point(9960, 13817));
const e = signal<Point>(new Point(10379, 13888));
const b = computed<Point>(() => {
  return a.value.translated(17, -161);
});
const d = computed<Point>(() => {
  return Point.between(e.value, b.value);
});
const c = computed<Point>(() => {
  return d.value.translated(-91, +60);
});
const shovel = computed<Point>(() => {
  return Point.between(f.value, c.value);
});

effect(() => {
  console.log(shovel.value);
});
