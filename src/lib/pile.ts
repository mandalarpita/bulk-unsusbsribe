import Matter from "matter-js";

const { Bodies, Body, Composite, Constraint, Engine, Sleeping } = Matter;

export interface PieceSize {
  width: number;
  height: number;
}

/**
 * Sizes for a pile, where area stands for weight. Together they cover about
 * `fill` of the space, so a few senders look as full as many.
 */
export function pieceSizes(
  items: { weight: number; ratio?: number }[],
  area: PieceSize,
  { fill, min, max }: { fill: number; min: number; max: number },
): PieceSize[] {
  const sideOf = (weight: number, scale: number) => Math.min(Math.max(Math.sqrt(weight) * scale, min), max);
  const target = area.width * area.height * fill;
  // Never past the point where the heaviest reaches `max`, or sizes would stop meaning anything.
  let [low, high] = [0, max / Math.sqrt(Math.max(...items.map((item) => item.weight), 1))];
  for (let i = 0; i < 24; i++) {
    const scale = (low + high) / 2;
    const covered = items.reduce((sum, { weight }) => sum + sideOf(weight, scale) ** 2, 0);
    if (covered <= target) low = scale;
    else high = scale;
  }
  return items.map(({ weight, ratio = 1 }) => {
    const side = sideOf(weight, low);
    return { width: side * Math.sqrt(ratio), height: side / Math.sqrt(ratio) };
  });
}

/** Where a piece was when it landed in a zone, from the zone's top left corner. */
export interface Landing {
  x: number;
  y: number;
  width: number;
  angle: number;
}

interface Piece extends PieceSize {
  body: Matter.Body;
  element: HTMLElement;
  /** Until when a thrown piece may still land in a zone. */
  flying: number;
}

const STEP = 1000 / 60;
const FLIGHT_MS = 1600;
const TOP_SPEED = 38;
const WALL = 200;

/** Page elements that fall, stack, and can be picked up and thrown. */
export class PileWorld {
  private engine = Engine.create({ enableSleeping: true });
  private pieces = new Map<string, Piece>();
  private walls: Matter.Body[] = [];
  private area: PieceSize = { width: 0, height: 0 };
  private held: { key: string; string: Matter.Constraint } | null = null;
  private frame = 0;
  private last = 0;
  private spare = 0;
  private born = 0;
  private still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  constructor(
    private box: HTMLElement,
    /** A piece was let go over, or thrown into, an element with `data-zone`. */
    private onZone: (key: string, zone: string, from: Landing) => void,
  ) {
    this.engine.gravity.scale = 0.0016;
  }

  sync(area: PieceSize, wanted: { key: string; size: PieceSize; element: HTMLElement }[]): void {
    if (area.width === 0 || area.height === 0) return;
    if (area.width !== this.area.width || area.height !== this.area.height) this.build(area);

    const keys = new Set(wanted.map(({ key }) => key));
    for (const [key, piece] of this.pieces) {
      if (keys.has(key)) continue;
      if (this.held?.key === key) this.letGo();
      Composite.remove(this.engine.world, piece.body);
      this.pieces.delete(key);
    }

    let fresh = 0;
    for (const { key, size, element } of wanted) {
      const { width, height } = size;
      const piece = this.pieces.get(key);
      if (piece) {
        const grow = width / piece.width;
        if (Math.abs(grow - 1) > 0.004) {
          Body.scale(piece.body, grow, height / piece.height);
          Object.assign(piece, { width, height });
        }
        piece.element = element;
      } else {
        // Spread evenly over the width, and poured in from above one after another.
        const along = (0.5 + this.born++ * 0.618) % 1;
        const x = width / 2 + along * Math.max(area.width - width, 0);
        const y = -height - fresh++ * 34;
        const body = Bodies.rectangle(x, y, width, height, {
          angle: (along - 0.5) * 0.4,
          restitution: 0.22,
          friction: 0.55,
          frictionAir: 0.012,
          density: 0.001,
        });
        this.pieces.set(key, { body, element, width, height, flying: 0 });
        Composite.add(this.engine.world, body);
      }
      element.style.width = `${width}px`;
      element.style.height = `${height}px`;
      element.style.visibility = "visible";
    }
    this.wake();
  }

  /** Walls and a floor. There is no lid, so pieces can be thrown up and fall back. */
  private build(area: PieceSize) {
    const { width, height } = area;
    for (const wall of this.walls) Composite.remove(this.engine.world, wall);
    const tall = height * 2 + 8000;
    const fixed = { isStatic: true, friction: 0.6 };
    this.walls = [
      Bodies.rectangle(width / 2, height + WALL / 2, width + WALL * 2, WALL, fixed),
      Bodies.rectangle(-WALL / 2, height - tall / 2, WALL, tall, fixed),
      Bodies.rectangle(width + WALL / 2, height - tall / 2, WALL, tall, fixed),
    ];
    Composite.add(this.engine.world, this.walls);
    for (const { body, width: w, height: h } of this.pieces.values()) {
      Body.setPosition(body, {
        x: Math.min(Math.max(body.position.x, w / 2), Math.max(width - w / 2, w / 2)),
        y: Math.min(body.position.y, height - h / 2),
      });
    }
    this.area = area;
  }

  private pointIn(event: { clientX: number; clientY: number }) {
    const { left, top } = this.box.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top };
  }

  grab(key: string, event: { clientX: number; clientY: number }): void {
    const piece = this.pieces.get(key);
    if (!piece) return;
    this.letGo();
    const point = this.pointIn(event);
    const { x, y } = piece.body.position;
    const string = Constraint.create({
      pointA: point,
      bodyB: piece.body,
      pointB: { x: point.x - x, y: point.y - y },
      length: 0,
      stiffness: 0.14,
      damping: 0.12,
    });
    Composite.add(this.engine.world, string);
    this.held = { key, string };
    piece.element.style.zIndex = "10";
    this.wake();
  }

  drag(event: { clientX: number; clientY: number }): void {
    if (!this.held) return;
    this.held.string.pointA = this.pointIn(event);
    this.wake();
  }

  letGo(): void {
    if (!this.held) return;
    const { key, string } = this.held;
    this.held = null;
    Composite.remove(this.engine.world, string);
    this.light(null);
    const piece = this.pieces.get(key);
    if (!piece) return;
    piece.element.style.zIndex = "";
    const { x, y } = piece.body.velocity;
    const speed = Math.hypot(x, y);
    if (speed > TOP_SPEED) Body.setVelocity(piece.body, { x: (x / speed) * TOP_SPEED, y: (y / speed) * TOP_SPEED });
    piece.flying = performance.now() + FLIGHT_MS;
    this.wake();
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.pieces.clear();
    Engine.clear(this.engine);
  }

  private wake() {
    for (const { body } of this.pieces.values()) Sleeping.set(body, false);
    if (this.still && !this.held) {
      // No falling: work out where everything ends up, then show that.
      for (let i = 0; i < 260; i++) Engine.update(this.engine, STEP);
      this.draw();
      this.land(performance.now());
      return;
    }
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.spare = Math.min(this.spare + now - this.last, STEP * 3);
    this.last = now;
    for (; this.spare >= STEP; this.spare -= STEP) Engine.update(this.engine, STEP);
    this.draw();
    this.land(now);
    const moving = this.held !== null || [...this.pieces.values()].some(({ body }) => !body.isSleeping);
    this.frame = moving ? requestAnimationFrame(this.tick) : 0;
  };

  private draw() {
    for (const { body, element, width, height } of this.pieces.values()) {
      const { x, y } = body.position;
      element.style.transform = `translate(${(x - width / 2).toFixed(1)}px, ${(y - height / 2).toFixed(1)}px) rotate(${body.angle.toFixed(3)}rad)`;
    }
  }

  private zones() {
    const { left, top } = this.box.getBoundingClientRect();
    return [...this.box.querySelectorAll<HTMLElement>("[data-zone]")].map((element) => {
      const box = element.getBoundingClientRect();
      return { element, left: box.left - left, right: box.right - left, top: box.top - top, bottom: box.bottom - top };
    });
  }

  private light(zone: HTMLElement | null) {
    for (const { element } of this.zones()) element.toggleAttribute("data-over", element === zone);
  }

  /** Lights up the zone under a held piece, and takes in the ones let go there. */
  private land(now: number) {
    const flying = [...this.pieces].filter(([, piece]) => piece.flying > now);
    const held = this.held && this.pieces.get(this.held.key);
    if (!held && flying.length === 0) return;
    const zones = this.zones();
    const under = ({ body: { position: at } }: Piece) =>
      zones.find((zone) => at.x > zone.left && at.x < zone.right && at.y > zone.top && at.y < zone.bottom);
    if (held) this.light(under(held)?.element ?? null);
    for (const [key, piece] of flying) {
      const zone = under(piece);
      if (!zone) continue;
      piece.flying = 0;
      const { position: at, angle } = piece.body;
      const from = { x: at.x - zone.left, y: at.y - zone.top, width: piece.width, angle };
      // Whatever isn't taken out drops back in from above, clear of the zones.
      Body.setPosition(piece.body, { x: this.area.width / 2, y: -piece.height });
      Body.setVelocity(piece.body, { x: 0, y: 0 });
      this.onZone(key, zone.element.dataset.zone!, from);
    }
  }
}
