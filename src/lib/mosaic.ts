/** Places cards of different sizes in full rows. The more emails, the bigger the card. */

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The smallest card that is still easy to read. A phone fits two, so they are narrower there. */
export const MIN_WIDTH = 196;
export const MIN_HEIGHT = 236;
const GAP = 12;
/** What the smallest card takes up, with its gap. */
const CELL = { width: MIN_WIDTH + GAP, height: MIN_HEIGHT + GAP };
const LARGEST = 3.2;
/** From this size, a card can stand as tall as two others. */
const TALL = 2.6;

/** 1 for the fewest emails. Softened, or one busy sender would fill the page. */
export const sizeOf = (emails: number, fewest: number) =>
  Math.min(LARGEST, Math.max(1, emails / Math.max(1, fewest)) ** 0.35);

const widthOf = (size: number) => CELL.width * (1 + 0.3 * (size - 1));
const heightOf = (size: number) => CELL.height * (1 + 0.14 * (size - 1));
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** On a phone, busy senders get a whole row and the others share one. */
function phoneRow(sizes: number[], width: number): Box[] {
  const count = sizes[0] >= 2 ? 1 : Math.min(2, sizes.length);
  const height = count === 1 ? Math.max(CELL.height, heightOf(sizes[0]) * 0.95) : heightOf(sizes[0]);
  return sizes.slice(0, count).map((_, i) => ({ x: (i * width) / 2, y: 0, width: width / (sizes[0] >= 2 ? 1 : 2), height }));
}

/** One or two tall cards, then wide ones in stacks of two. Null when there isn't enough room or cards for it. */
function tallRow(sizes: number[], width: number): Box[] | null {
  const leads = sizes[1] >= TALL && width > CELL.width * 5 ? 2 : 1;
  const height = CELL.height * 2.12;
  const widths = sizes.slice(0, leads).map((size) => widthOf(size) * 1.2);
  const next = sizes[leads] ?? 1;
  const stack = (widthOf(next) * heightOf(next) * 2) / height;
  const stacks = Math.max(1, Math.floor((width - sum(widths)) / stack));
  if (sizes.length < leads + stacks * 2) return null;

  const scale = width / (sum(widths) + stacks * stack);
  if (stack * scale < CELL.width) return null;
  const boxes: Box[] = [];
  let x = 0;
  for (const natural of widths) {
    boxes.push({ x, y: 0, width: natural * scale, height });
    x += natural * scale;
  }
  for (let i = leads; i < leads + stacks * 2; i += 2) {
    const share = (height * sizes[i]) / (sizes[i] + sizes[i + 1]);
    const top = Math.min(height - CELL.height, Math.max(CELL.height, share));
    boxes.push({ x, y: 0, width: stack * scale, height: top });
    boxes.push({ x, y: top, width: stack * scale, height: height - top });
    x += stack * scale;
  }
  return boxes;
}

/** As many as fit, stretched to fill the row. `loose` is how far to stretch a last row that isn't full. */
function plainRow(sizes: number[], width: number, loose: number): Box[] {
  let count = 0;
  let used = 0;
  while (count < sizes.length && (count === 0 || used + widthOf(sizes[count]) <= width)) used += widthOf(sizes[count++]);
  const full = count < sizes.length;
  const scale = full ? width / used : Math.min(width / used, loose);
  const row = sizes.slice(0, count);
  const height = heightOf(sum(row) / count);
  let x = 0;
  return row.map((size) => {
    const box = { x, y: 0, width: widthOf(size) * scale, height };
    x += box.width;
    return box;
  });
}

/** Places every card, in order. `sizes` come from `sizeOf`. */
export function mosaic(sizes: number[], available: number): { boxes: Box[]; height: number } {
  const width = available + GAP;
  const boxes: Box[] = [];
  let y = 0;
  let stretch = 1.15;
  let wasTall = false;
  while (boxes.length < sizes.length) {
    const rest = sizes.slice(boxes.length);
    let row: Box[] | null = null;
    if (width < CELL.width * 3) row = phoneRow(rest, width);
    else if (!wasTall && rest[0] >= (y === 0 ? 1.5 : TALL)) row = tallRow(rest, width);
    wasTall = row !== null;
    if (!row) {
      row = plainRow(rest, width, stretch);
      stretch = row[0].width / widthOf(rest[0]);
    }
    for (const box of row) {
      const [x, top] = [Math.round(box.x), Math.round(y + box.y)];
      boxes.push({
        x,
        y: top,
        width: Math.round(box.x + box.width) - x - GAP,
        height: Math.round(y + box.y + box.height) - top - GAP,
      });
    }
    y += Math.max(...row.map((box) => box.y + box.height));
  }
  return { boxes, height: Math.max(0, Math.round(y) - GAP) };
}
