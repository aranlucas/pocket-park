import { PUCK_RADIUS } from "./physics";
import type { RunView } from "./physics";

const W = 960;

const H = 450;

const SCALE = 30;

const SURFACE_THICKNESS = 10;

const x = (p: number) => (p + 1) * SCALE;

const y = (p: number) => H - 85 - p * SCALE;

function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();

  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 ? r * 0.45 : r;

    const px = cx + Math.cos(a) * radius;
    const py = cy + Math.sin(a) * radius;

    if (i) {
      ctx.lineTo(px, py);
    } else {
      ctx.moveTo(px, py);
    }
  }

  ctx.closePath();
  ctx.fill();
}

function drawBackground(ctx: CanvasRenderingContext2D) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#443678";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#594988";

  for (const [cx, cy, r] of [
    [90, 70, 70],
    [730, 110, 55],
    [360, 32, 18],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "#a093bd";

  for (let i = 0; i < 26; i++) {
    const cx = (i * 127 + 31) % W;
    const cy = (i * 83 + 11) % 230;

    ctx.beginPath();
    ctx.arc(cx, cy, i % 4 === 0 ? 2 : 1, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "#362c62";
  ctx.beginPath();
  ctx.moveTo(0, H);

  for (let i = 0; i < 17; i++) {
    ctx.lineTo(i * 64, 295 - (i % 3) * 22);
  }

  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
}

function drawTerrain(ctx: CanvasRenderingContext2D, run: RunView) {
  for (const l of run.lines) {
    ctx.fillStyle = l.color === "ramp" ? "#817491" : "#948895";
    ctx.beginPath();
    ctx.moveTo(x(l.a.x), y(l.a.y));
    ctx.lineTo(x(l.b.x), y(l.b.y));
    ctx.lineTo(x(l.b.x), H + 5);
    ctx.lineTo(x(l.a.x), H + 5);
    ctx.closePath();
    ctx.fill();
    // Clipping to the ground keeps the half of the stroke above the collision edge out of the
    // picture, so the puck rolls on the painted surface instead of inside it.
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = l.color === "ramp" ? "#f59383" : "#fff2c6";
    ctx.lineWidth = SURFACE_THICKNESS * 2;
    ctx.lineCap = "square";
    ctx.beginPath();
    ctx.moveTo(x(l.a.x), y(l.a.y));
    ctx.lineTo(x(l.b.x), y(l.b.y));
    ctx.stroke();
    ctx.restore();
  }
}

function drawPath(
  ctx: CanvasRenderingContext2D,
  path: RunView["trail"],
  kind: "previous" | "preview" | "current",
) {
  ctx.strokeStyle = kind === "previous" ? "#f59383" : "#fff2c6";
  ctx.globalAlpha = kind === "current" ? 0.9 : 0.8;
  ctx.lineWidth = 2;
  ctx.setLineDash(kind === "previous" ? [14, 7] : kind === "preview" ? [4, 6] : []);
  ctx.beginPath();

  for (const [i, p] of path.entries()) {
    if (i) {
      ctx.lineTo(x(p.x), y(p.y));
    } else {
      ctx.moveTo(x(p.x), y(p.y));
    }
  }

  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

function drawRings(ctx: CanvasRenderingContext2D, run: RunView) {
  for (const [i, r] of run.rings.entries()) {
    const done = run.hasCollectedRing(i);
    const cx = x(r.x);
    const cy = y(r.y);

    ctx.strokeStyle = done ? "#fff2c6" : "#a5d5be";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = done ? "#fff2c6" : "#a5d5be";
    star(ctx, cx, cy, 8);
  }
}

function drawGoal(ctx: CanvasRenderingContext2D) {
  const goalX = x(24);
  const goalY = y(0.58);

  ctx.strokeStyle = "#d7ccef";
  ctx.lineWidth = 1.5;

  for (const [rx, ry] of [
    [24, 5],
    [16, 3],
  ]) {
    ctx.beginPath();
    ctx.ellipse(goalX, goalY, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = "#fff2c6";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x(28.5), y(3.4));
  ctx.lineTo(x(28.5), y(5.4));
  ctx.stroke();
  ctx.fillStyle = "#f59383";
  ctx.beginPath();
  ctx.moveTo(x(28.5), y(5.4));
  ctx.lineTo(x(29.8), y(4.9));
  ctx.lineTo(x(28.5), y(4.4));
  ctx.closePath();
  ctx.fill();
}

/** The puck's tilt: along its path, wheels down, also when it rolls backwards. */
function puckTilt(trail: RunView["trail"]) {
  const from = trail.at(-2);
  const to = trail.at(-1);

  if (!from || !to || from.x === to.x) {
    return 0;
  }

  return Math.atan((to.y - from.y) / (to.x - from.x));
}

/** The launch starts just above the floor; until then the puck stands on it. */
function puckPosition(run: RunView) {
  const { pose } = run;

  const floor = run.lines.find(
    ({ a, b }) => a.y === b.y && a.y < pose.y && a.x <= pose.x && pose.x <= b.x,
  );

  return floor && run.status === "ready" ? { x: pose.x, y: floor.a.y + PUCK_RADIUS } : pose;
}

function drawPuck(ctx: CanvasRenderingContext2D, run: RunView) {
  const p = puckPosition(run);
  const radius = PUCK_RADIUS * SCALE;

  ctx.save();
  ctx.translate(x(p.x), y(p.y));
  ctx.rotate(-puckTilt(run.trail));
  ctx.fillStyle = "#fff2c6";
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f2ca65";
  ctx.beginPath();
  ctx.arc(-1, -2, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#30244f";

  for (const dx of [-6, 6]) {
    ctx.beginPath();
    ctx.arc(dx, radius - 3.5, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#b8a8d1";
    ctx.beginPath();
    ctx.arc(dx, radius - 3.5, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#30244f";
  }

  ctx.restore();
}

export function render(
  ctx: CanvasRenderingContext2D,
  run: RunView,
  preview: RunView["trail"] = [],
  previousTrail?: RunView["trail"],
) {
  drawBackground(ctx);
  drawTerrain(ctx, run);

  if (previousTrail) {
    drawPath(ctx, previousTrail, "previous");
  }

  if (run.trail.length) {
    drawPath(ctx, run.trail, "current");
  } else {
    drawPath(ctx, preview, "preview");
  }

  drawRings(ctx, run);
  drawGoal(ctx);
  drawPuck(ctx, run);
}
