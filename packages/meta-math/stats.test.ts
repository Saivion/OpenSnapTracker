import { expect, test } from "vitest";
import { aggregate, rank, summarize, wilson } from "./dist/index.js";

test("10,000 deterministic outcomes", () => {
  const sample = Array.from({ length: 10000 }, (_, i) => ({
    isBot: i % 10 === 0,
    won: i % 2 === 0,
    cubesDelta: i % 2 === 0 ? 2 : -1,
  }));
  const a = aggregate(sample);
  expect(a).toMatchObject({
    games: 9000,
    wins: 4000,
    cubesSum: 3000,
    shrunkCubeRate: 3000 / 9400,
    shrunkWinRate: 4200 / 9400,
    isProvisional: false,
  });
  expect(aggregate(sample, { includeBots: true })).toMatchObject({
    games: 10000,
    wins: 5000,
    cubesSum: 5000,
  });
  expect(aggregate([{ ...sample[1], quarantined: true }]).games).toBe(0);
});
test("Wilson boundary and symmetric examples", () => {
  expect(wilson(0, 0)).toBeNull();
  expect(wilson(0, 10)?.high).toBeCloseTo(0.27754, 4);
  expect(wilson(50, 100)?.low).toBeCloseTo(0.40383, 4);
  expect(wilson(10, 10)?.high).toBeCloseTo(1);
  expect(() => wilson(2, 1)).toThrow();
});
test("ranking guards", () => {
  const points = (games: number, cubesSum: number) => summarize({ games, wins: games, cubesSum });
  const a = points(49, 80),
    b = points(50, 1),
    c = points(60, 8);
  expect(rank([a, b, c])).toEqual([c, b]);
  expect(rank([a, b], true)).toEqual([a, b]);
  expect(() => points(1, 9)).toThrow();
});
