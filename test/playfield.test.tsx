// @vitest-environment jsdom
import { act, cleanup, fireEvent, render as renderUI, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, assert, beforeEach, expect, test, vi } from "vitest";
import { World } from "planck";
import App from "@/app.tsx";
import { Playfield } from "@/playfield.tsx";
import type { Report } from "@/playback.ts";
import { PROGRESS_STORE } from "@/progress.ts";
import { makeParks } from "@/parks.ts";

const park = makeParks()[0];

const frames = new Map<number, FrameRequestCallback>();
const scheduled: FrameRequestCallback[] = [];

let sequence = 0;

function canvasContext() {
  const context: Partial<CanvasRenderingContext2D> = {
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    clip: vi.fn(),
    stroke: vi.fn(),
    setLineDash: vi.fn(),
    ellipse: vi.fn(),
    save: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    restore: vi.fn(),
  };

  // SAFETY: this drawing recorder implements every method used by renderer.ts; it does not
  // emulate pixels. These tests verify animation lifecycle and real Planck stepping only.
  return context as CanvasRenderingContext2D;
}

beforeEach(() => {
  frames.clear();
  scheduled.length = 0;
  sequence = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    const id = sequence++;
    frames.set(id, callback);
    scheduled.push(callback);

    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function frame(timestamp: number) {
  const callbacks = [...frames.values()];
  frames.clear();
  act(() => {
    for (const callback of callbacks) {
      callback(timestamp);
    }
  });
}

function setHidden(hidden: boolean) {
  vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
  fireEvent(document, new Event("visibilitychange"));
}

function finishLaunch() {
  fireEvent.click(screen.getByRole("button", { name: "Take the line" }));

  finishFrames(0);
}

function finishFrames(start: number) {
  for (let timestamp = start; timestamp <= start + 13_000 && frames.size; timestamp += 50) {
    frame(timestamp);
  }

  expect(frames.size).toBe(0);
}

test("a completed retry keeps the first result for comparison and undoable restore", () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(canvasContext());
  renderUI(<App />);
  finishLaunch();
  fireEvent.click(screen.getByRole("button", { name: "Show a hint" }));
  expect(screen.getByText("24° · Push 12.0")).toBeDefined();
  expect(screen.getByText("1/3 rings · Missed")).toBeDefined();

  finishLaunch();
  expect(screen.getByText("This run: 2.58s")).toBeDefined();
  expect(screen.getByText("1/3 rings · Missed")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Restore" }));
  const push = screen.getByRole<HTMLInputElement>("slider", { name: "Push strength" });
  expect(push.value).toBe("12");
  expect(frames.size).toBe(0);
  expect(screen.getByText("24° · Push 14.0")).toBeDefined();
  expect(screen.getByText("3/3 rings · Landed")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Undo tweak" }));
  expect(push.value).toBe("14");
});

test("restoring the best line is undoable and reproduces the landing on demand", () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(canvasContext());
  renderUI(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Show a hint" }));
  finishLaunch();
  expect(screen.getByText("This run: 2.58s")).toBeDefined();

  const restore = screen.getByRole<HTMLButtonElement>("button", { name: "Restore best line" });
  const angle = screen.getByRole<HTMLInputElement>("slider", { name: "Launch angle" });
  const push = screen.getByRole<HTMLInputElement>("slider", { name: "Push strength" });
  expect(restore.disabled).toBe(true);
  fireEvent.change(angle, { target: { value: "35" } });
  fireEvent.change(push, { target: { value: "12" } });
  fireEvent.click(restore);
  expect(angle.value).toBe("24");
  expect(push.value).toBe("14");
  expect(frames.size).toBe(0);
  fireEvent.click(screen.getByRole("button", { name: "Undo tweak" }));
  expect(angle.value).toBe("35");
  expect(push.value).toBe("12");
  fireEvent.click(restore);
  finishLaunch();
  expect(screen.getByText("This run: 2.58s")).toBeDefined();
});

test("a saved best without launch settings cannot be restored", () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(canvasContext());
  localStorage.setItem(PROGRESS_STORE, '{"version":1,"best":{"0":{"time":2}}}');
  renderUI(<App />);
  expect(screen.getByText(/Saved records were unreadable/)).toBeDefined();
  expect(screen.queryByRole("button", { name: "Restore best line" })).toBeNull();
});

test("an interrupted retry preserves the previous launch only within its park", () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(canvasContext());
  renderUI(<App />);
  finishLaunch();
  const angle = screen.getByRole<HTMLInputElement>("slider", { name: "Launch angle" });
  fireEvent.change(angle, { target: { value: "35" } });
  fireEvent.click(screen.getByRole("button", { name: "Take the line" }));
  frame(0);
  frame(50);
  const restore = screen.getByRole<HTMLButtonElement>("button", { name: "Restore" });
  expect(restore.disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Restart" }));
  fireEvent.click(restore);
  expect(angle.value).toBe("24");
  expect(screen.getByText("1/3 rings · Missed")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Park 2: High tide" }));
  expect(screen.queryByRole("group", { name: "Previous line" })).toBeNull();
});

test("launch and reset reuse the preview until controls change", () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(canvasContext());
  const steps = vi.spyOn(World.prototype, "step");
  const onReport = vi.fn();
  const props = { park, angle: 24, strength: 14, onReport, paused: false };
  const view = renderUI(<Playfield {...props} attempt={0} />);
  const previewSteps = steps.mock.calls.length;

  expect(previewSteps).toBeGreaterThan(0);
  view.rerender(<Playfield {...props} attempt={1} />);
  expect(steps).toHaveBeenCalledTimes(previewSteps);
  view.rerender(<Playfield {...props} attempt={0} />);
  expect(steps).toHaveBeenCalledTimes(previewSteps);
  view.rerender(<Playfield {...props} angle={25} attempt={0} />);
  expect(steps.mock.calls.length).toBeGreaterThan(previewSteps);
});

test("draws the puck moving forward and upward after launch", () => {
  const context = canvasContext();
  const translate = vi.spyOn(context, "translate");
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context);
  const props = { park, angle: 24, strength: 14, onReport: vi.fn(), paused: false };
  const view = renderUI(<Playfield {...props} attempt={0} />);
  const start = translate.mock.lastCall;
  assert.isDefined(start, "the ready puck is drawn");

  view.rerender(<Playfield {...props} attempt={1} />);
  frame(0);
  frame(16);

  const [x, y] = translate.mock.lastCall ?? [];

  expect(x).toBeGreaterThan(start[0]);
  expect(y).toBeLessThan(start[1]);
});

test("pause cancels drawing and physics; resume does not catch up paused time", () => {
  const context = canvasContext();
  const draws = vi.spyOn(context, "clearRect");
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context);
  const steps = vi.spyOn(World.prototype, "step");
  const onReport = vi.fn();
  const props = { park, angle: 24, strength: 14, attempt: 1, onReport };
  const view = renderUI(<Playfield {...props} paused={false} />);
  frame(0);
  frame(20);
  view.rerender(<Playfield {...props} paused />);
  const drawsBeforePause = draws.mock.calls.length;
  const stepsBeforePause = steps.mock.calls.length;

  expect(frames.size).toBe(0);
  frame(5_000);
  expect(draws).toHaveBeenCalledTimes(drawsBeforePause);
  expect(steps).toHaveBeenCalledTimes(stepsBeforePause);

  view.rerender(<Playfield {...props} paused={false} />);
  expect(frames.size).toBe(1);
  frame(10_000);
  expect(steps).toHaveBeenCalledTimes(stepsBeforePause);
  frame(10_020);
  expect(steps.mock.calls.length).toBeGreaterThan(stepsBeforePause);
});

test("returning to a hidden shot resumes from the same physics step", () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(canvasContext());
  const steps = vi.spyOn(World.prototype, "step");
  const props = { park, angle: 24, strength: 14, attempt: 1, onReport: vi.fn() };
  renderUI(<Playfield {...props} paused={false} />);
  frame(0);
  frame(20);
  const before = steps.mock.calls.length;
  setHidden(true);
  setHidden(false);
  frame(60_000);
  expect(steps).toHaveBeenCalledTimes(before);
  frame(60_020);
  expect(steps.mock.calls.length).toBeGreaterThan(before);
});

test("a backgrounded retry cannot finish hidden or override a manual pause", () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(canvasContext());
  renderUI(<App />);
  finishLaunch();
  const writes = vi.spyOn(Storage.prototype, "setItem");
  fireEvent.click(screen.getByRole("button", { name: "Show a hint" }));
  fireEvent.click(screen.getByRole("button", { name: "Take the line" }));
  frame(0);
  frame(50);
  setHidden(true);
  expect(frames.size).toBe(0);
  setHidden(false);
  expect(frames.size).toBe(1);
  fireEvent.click(screen.getByRole("button", { name: "Pause" }));
  setHidden(true);
  setHidden(false);
  expect(frames.size).toBe(0);
  fireEvent.click(screen.getByRole("button", { name: "Resume" }));
  finishFrames(60_000);
  expect(screen.getByText("This run: 2.58s")).toBeDefined();
  expect(screen.getByText("1/3 rings · Missed")).toBeDefined();
  setHidden(true);
  setHidden(false);
  expect(frames.size).toBe(0);
  fireEvent.click(screen.getByRole("button", { name: "Restore" }));
  const push = screen.getByRole<HTMLInputElement>("slider", { name: "Push strength" });
  expect(push.value).toBe("12");
  fireEvent.click(screen.getByRole("button", { name: "Undo tweak" }));
  expect(push.value).toBe("14");
  expect(writes).toHaveBeenCalledExactlyOnceWith(PROGRESS_STORE, expect.any(String));
});

test("a long active-frame gap advances at most six fixed steps", () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(canvasContext());
  const steps = vi.spyOn(World.prototype, "step");
  renderUI(
    <Playfield
      park={park}
      angle={24}
      strength={14}
      attempt={1}
      paused={false}
      onReport={vi.fn()}
    />,
  );
  frame(10);
  const beforeGap = steps.mock.calls.length;
  frame(100_000);

  expect(steps.mock.calls.length - beforeGap).toBeGreaterThan(0);
  expect(steps.mock.calls.length - beforeGap).toBeLessThanOrEqual(6);
});

test("StrictMode replay owns one frame and disposed callbacks remain inert", () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(canvasContext());
  const steps = vi.spyOn(World.prototype, "step");
  const onReport = vi.fn();

  const view = renderUI(
    <StrictMode>
      <Playfield
        park={park}
        angle={24}
        strength={14}
        attempt={1}
        paused={false}
        onReport={onReport}
      />
    </StrictMode>,
  );

  expect(frames.size).toBe(1);
  const before = steps.mock.calls.length;
  frame(0);
  frame(20);
  expect(steps.mock.calls.length - before).toBe(2);
  view.unmount();
  const finalSteps = steps.mock.calls.length;
  const finalReports = onReport.mock.calls.length;

  for (const callback of scheduled) {
    callback(1_000);
  }

  expect(steps).toHaveBeenCalledTimes(finalSteps);
  expect(onReport).toHaveBeenCalledTimes(finalReports);
  expect(frames.size).toBe(0);
});

test("callback replacement preserves playback and sends later reports to the current callback", () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(canvasContext());
  const steps = vi.spyOn(World.prototype, "step");
  const first = vi.fn<(report: Report) => void>();
  const latest = vi.fn<(report: Report) => void>();
  const props = { park, angle: 24, strength: 14, attempt: 1, paused: false };
  const view = renderUI(<Playfield {...props} onReport={first} />);
  frame(0);
  const before = steps.mock.calls.length;
  const firstReports = first.mock.calls.length;
  view.rerender(<Playfield {...props} onReport={latest} />);

  expect(steps).toHaveBeenCalledTimes(before);
  expect(latest).not.toHaveBeenCalled();
  expect(frames.size).toBe(1);
  frame(20);
  expect(steps.mock.calls.length - before).toBe(2);

  for (let timestamp = 36; timestamp <= 5_000 && frames.size > 0; timestamp += 16) {
    frame(timestamp);
  }

  expect(first).toHaveBeenCalledTimes(firstReports);
  const final = latest.mock.lastCall?.[0];
  expect(final?.status).toBe("landed");
  expect(final?.rings).toBe(3);
  expect(final?.time).toBeCloseTo(2.583333333333327, 8);
  expect(frames.size).toBe(0);
});
