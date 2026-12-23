// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { RunResult } from "@/run-result.tsx";

afterEach(cleanup);

test("only a landed run offers the next park, and the last park shows completion", () => {
  const onNext = vi.fn();
  const best = { angle: 24, strength: 14, time: 2.5833 };
  const state = { status: "landed", rings: 3, time: 2.6 } as const;

  const view = render(
    <RunResult
      state={state}
      paused={false}
      hasNext={true}
      totalRings={3}
      best={best}
      canRestoreBest={false}
      onRestoreBest={vi.fn()}
      onNext={onNext}
    />,
  );

  expect(screen.getByText("Best: 2.58s")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Next park" }));
  expect(onNext).toHaveBeenCalledOnce();

  view.rerender(
    <RunResult
      state={state}
      paused={false}
      hasNext={false}
      totalRings={3}
      best={best}
      canRestoreBest={false}
      onRestoreBest={vi.fn()}
      onNext={onNext}
    />,
  );
  expect(screen.queryByRole("button", { name: "Next park" })).toBeNull();
  expect(screen.getByText("Last little adventure, complete.")).toBeDefined();

  view.rerender(
    <RunResult
      state={{ ...state, status: "missed" }}
      paused={false}
      hasNext={true}
      totalRings={3}
      best={best}
      canRestoreBest={false}
      onRestoreBest={vi.fn()}
      onNext={onNext}
    />,
  );
  expect(screen.queryByRole("button", { name: "Next park" })).toBeNull();
});

test("ring totals follow the active park", () => {
  render(
    <RunResult
      state={{ status: "missed", rings: 1, time: 2 }}
      paused={false}
      hasNext={true}
      totalRings={2}
      best={undefined}
      canRestoreBest={false}
      onRestoreBest={vi.fn()}
      onNext={vi.fn()}
    />,
  );
  expect(screen.getByRole("img", { name: "1 of 2 rings collected" })).toBeDefined();
  expect(
    screen.getByText("A little off-line. 1 of 2 rings — tweak it and try again."),
  ).toBeDefined();
});
