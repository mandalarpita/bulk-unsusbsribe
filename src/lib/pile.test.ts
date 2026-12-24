import { expect, it } from "vitest";

import { pieceSizes } from "./pile";

const AREA = { width: 1000, height: 500 };
const LIMITS = { fill: 0.4, min: 40, max: 200 };
const areaOf = (sizes: { width: number; height: number }[]) => sizes.reduce((sum, s) => sum + s.width * s.height, 0);

it("gives a sender with four times the emails four times the space", () => {
  const items = [80, 20, ...Array<number>(20).fill(40)].map((weight) => ({ weight }));
  const [big, small] = pieceSizes(items, AREA, LIMITS);
  expect((big.width * big.height) / (small.width * small.height)).toBeCloseTo(4);
});

it("fills the space as asked, within the size limits", () => {
  const many = pieceSizes(Array.from({ length: 40 }, () => ({ weight: 10 })), AREA, LIMITS);
  expect(areaOf(many) / (AREA.width * AREA.height)).toBeCloseTo(0.4);
  const [only] = pieceSizes([{ weight: 5 }], AREA, LIMITS);
  expect(only.width).toBeCloseTo(200);
  const [tiny] = pieceSizes([{ weight: 1 }, { weight: 1e6 }], AREA, LIMITS);
  expect(tiny.width).toBe(40);
});

it("keeps the shape of wide pieces", () => {
  const [wide] = pieceSizes([{ weight: 5, ratio: 2 }], AREA, LIMITS);
  expect(wide.width / wide.height).toBeCloseTo(2);
});
