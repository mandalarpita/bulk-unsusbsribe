import { expect, it } from "vitest";

import { MIN_HEIGHT, MIN_WIDTH, mosaic, sizeOf, type Box } from "./mosaic";

const REAL = [178, 28, 14, 12, 12, 12, 11, 10, 10, 9, 9, 9, 8, 8, 6, 5, 5, 4, 3, 3, 3, 2, 2, 2, 2, 1, 1, 1, 1, 1];
const place = (emails: number[], width: number) =>
  mosaic(emails.map((n) => sizeOf(n, Math.min(...emails))), width);
const area = (box: Box) => box.width * box.height;

it("gives 12, 8 and 3 emails clearly different sizes", () => {
  const { boxes } = place(REAL, 1384);
  const of = (emails: number) => area(boxes[REAL.lastIndexOf(emails)]);
  expect(of(178)).toBeGreaterThan(of(12) * 2);
  expect(of(12)).toBeGreaterThan(of(8) * 1.1);
  expect(of(8)).toBeGreaterThan(of(3) * 1.05);
});

it("never makes a card too small, or lets two overlap", () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let run = 0; run < 400; run++) {
    const lean = 1 + random() * 4;
    const emails = Array.from({ length: 1 + Math.floor(random() * 60) }, () => Math.ceil(300 ** (random() ** lean)));
    if (run % 3) emails.sort((a, b) => b - a); // the rest are like a list sorted by name
    const width = 343 + Math.floor(random() * 2000);
    const { boxes, height } = place(emails, width);
    expect(boxes).toHaveLength(emails.length);
    boxes.forEach((box, i) => {
      expect(box.width).toBeGreaterThanOrEqual(width < MIN_WIDTH * 3 ? 160 : MIN_WIDTH - 1);
      expect(box.height).toBeGreaterThanOrEqual(MIN_HEIGHT - 1);
      expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
      expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
      const overlapping = boxes
        .slice(i + 1)
        .filter(
          (other) =>
            box.x + box.width > other.x &&
            other.x + other.width > box.x &&
            box.y + box.height > other.y &&
            other.y + other.height > box.y,
        );
      expect(overlapping).toHaveLength(0);
    });
  }
});

it("handles an empty list and a single sender", () => {
  expect(place([], 1000)).toEqual({ boxes: [], height: 0 });
  expect(place([5], 1000).boxes[0].width).toBeLessThan(300);
});
