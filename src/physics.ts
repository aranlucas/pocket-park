import { World, Vec2, Circle, Edge } from "planck";
import type { Body } from "planck";
import type { Line, Park, XY } from "./park-layouts";
import { LAUNCH_ANGLE, PUSH_STRENGTH, MAX_RUN_TIME } from "./rules";

export const FIXED_TIME_STEP = 1 / 120;

export const PUCK_RADIUS = 0.28;

export type Status = "ready" | "rolling" | "landed" | "missed";

export interface RunView {
  readonly status: Status;
  readonly lines: readonly {
    readonly a: Readonly<XY>;
    readonly b: Readonly<XY>;
    readonly color: Line["color"];
  }[];
  readonly rings: readonly Readonly<XY>[];
  readonly trail: readonly Readonly<XY>[];
  readonly pose: Readonly<XY>;
  readonly hasCollectedRing: (index: number) => boolean;
}

function pointSegmentDistance(p: XY, a: XY, b: XY) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;

  const d = dx * dx + dy * dy;

  const t = d ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / d)) : 0;

  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function isInGoal(p: XY, g: Park["goal"]) {
  return p.x >= g.left && p.x <= g.right && p.y >= g.bottom && p.y <= g.top;
}

export class Run implements RunView {
  readonly #park: Park;
  readonly #world: World;
  readonly #puck: Body;
  readonly #collected = new Set<number>();
  readonly #trail: XY[] = [];
  #status: Status = "ready";
  #time = 0;
  #rest = 0;
  #previous: XY;

  constructor(park: Park) {
    this.#park = park;
    this.#world = new World(Vec2(0, -park.gravity));
    const ground = this.#world.createBody();

    for (const l of park.lines) {
      ground.createFixture(Edge(Vec2(l.a.x, l.a.y), Vec2(l.b.x, l.b.y)), {
        friction: l.friction ?? 0.2,
        restitution: 0.03,
      });
    }

    const spawn = Vec2(2, 1.45);
    this.#previous = { x: spawn.x, y: spawn.y };
    this.#puck = this.#world.createDynamicBody({
      position: spawn,
      bullet: true,
      linearDamping: 0.025,
      angularDamping: 0.3,
    });

    this.#puck.createFixture(Circle(PUCK_RADIUS), {
      density: 1,
      friction: 0.14,
      restitution: 0.05,
    });
  }

  get status(): Status {
    return this.#status;
  }

  get time(): number {
    return this.#time;
  }

  get ringCount(): number {
    return this.#collected.size;
  }

  get lines(): RunView["lines"] {
    return this.#park.lines;
  }

  get rings(): RunView["rings"] {
    return this.#park.rings;
  }

  get trail(): RunView["trail"] {
    return this.#trail;
  }

  get pose(): RunView["pose"] {
    const { x, y } = this.#puck.getPosition();

    return { x, y };
  }

  hasCollectedRing(index: number): boolean {
    return this.#collected.has(index);
  }

  launch(angle: number, strength: number): void {
    if (this.#status !== "ready") {
      return;
    }

    if (
      !Number.isFinite(angle) ||
      !Number.isFinite(strength) ||
      angle < LAUNCH_ANGLE.min ||
      angle > LAUNCH_ANGLE.max ||
      strength < PUSH_STRENGTH.min ||
      strength > PUSH_STRENGTH.max
    ) {
      throw new Error("Launch angle or strength is outside the playable range.");
    }

    const rad = (angle * Math.PI) / 180;

    this.#puck.setLinearVelocity(Vec2(Math.cos(rad) * strength, Math.sin(rad) * strength));
    this.#status = "rolling";
  }

  step(): void {
    if (this.#status !== "rolling") {
      return;
    }

    this.#world.step(FIXED_TIME_STEP, 8, 3);
    this.#time += FIXED_TIME_STEP;

    const { x, y } = this.#puck.getPosition();
    const pos = { x, y };
    this.#collectRings(pos);
    this.#recordTrail(pos);
    this.#updateRest(pos);
    this.#status = this.#statusAfterStep(pos);
  }

  #collectRings(pos: XY): void {
    for (const [i, r] of this.#park.rings.entries()) {
      if (pointSegmentDistance(r, this.#previous, pos) < 0.65) {
        this.#collected.add(i);
      }
    }

    this.#previous = pos;
  }

  #recordTrail(pos: XY): void {
    if (Math.round(this.#time / FIXED_TIME_STEP) % 4 !== 0) {
      return;
    }

    this.#trail.push(pos);

    if (this.#trail.length > 400) {
      this.#trail.shift();
    }
  }

  #updateRest(pos: XY): void {
    if (!isInGoal(pos, this.#park.goal)) {
      this.#rest = 0;

      return;
    }

    const velocity = this.#puck.getLinearVelocity();

    this.#puck.setLinearVelocity(Vec2(velocity.x * 0.985, velocity.y));

    const speed = this.#puck.getLinearVelocity().length();
    this.#rest = speed < 1.5 ? this.#rest + FIXED_TIME_STEP : 0;
  }

  #statusAfterStep(p: XY): Status {
    if (this.#rest >= 0.3 && this.#collected.size === this.#park.rings.length) {
      return "landed";
    }

    if (p.y < -4 || p.x < -4 || p.x > 34 || this.#time > MAX_RUN_TIME) {
      return "missed";
    }

    return "rolling";
  }
}

export function simulate(park: Park, angle: number, strength: number): Run {
  const run = new Run(park);

  run.launch(angle, strength);

  for (
    let i = 0;
    i < Math.ceil(MAX_RUN_TIME / FIXED_TIME_STEP) + 2 && run.status === "rolling";
    i++
  ) {
    run.step();
  }

  return run;
}
