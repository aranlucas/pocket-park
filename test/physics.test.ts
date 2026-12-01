import { basePark } from "@/park-layouts.ts";
import { makeParks } from "@/parks.ts";
import { describe, it, expect } from "vitest";
import { Run, simulate } from "@/physics.ts";

describe("physics", () => {
  it("fixed-step Planck simulation reaches actual landing on all five parks", () => {
    for (const p of makeParks()) {
      const r = simulate(p, p.solution.angle, p.solution.strength);
      expect(r.status).toBe("landed");
      expect(r.ringCount).toBe(3);
    }
  });

  it("identical controls yield identical trajectories and scores", () => {
    const p = makeParks()[0];

    const a = simulate(p, 24, 14);
    const b = simulate(p, 24, 14);

    expect(a.time).toBe(b.time);
    expect(a.trail).toEqual(b.trail);
  });

  it("bad line misses rather than falsely completing", () => {
    expect(simulate(makeParks()[0], 70, 8).status).toBe("missed");
  });

  it("collects a ring passed between the start and end of a step", () => {
    // This ring's collection radius intersects the middle of the first flight segment
    // and excludes both endpoints on a shallow, gravity-free launch at maximum strength.
    const park = { ...basePark(0), gravity: 0, lines: [], rings: [{ x: 2.03, y: 2.103 }] };
    const run = new Run(park);

    run.launch(5, 22);
    expect(run.ringCount).toBe(0);
    run.step();
    expect(run.ringCount).toBe(1);
  });

  it("launch validation and ready state guard reject corrupt input", () => {
    const park = basePark(0);
    const r = new Run(park);
    const reference = new Run(park);

    expect(() => r.launch(NaN, 14)).toThrow(
      "Launch angle or strength is outside the playable range.",
    );
    expect(() => r.launch(90, 14)).toThrow(
      "Launch angle or strength is outside the playable range.",
    );
    r.launch(24, 14);
    reference.launch(24, 14);
    r.launch(32, 16);
    expect(() => r.launch(NaN, 14)).not.toThrow();

    r.step();
    reference.step();
    expect(r.pose).toEqual(reference.pose);
  });

  it("finished simulations stop mutating", () => {
    const r = simulate(makeParks()[0], 24, 14);
    const t = r.time;
    r.step();
    expect(r.time).toBe(t);
  });
});

it("editing a returned obstacle cannot change another park layout", () => {
  const edited = basePark(2);
  const original = basePark(2);

  for (const line of edited.lines) {
    line.a.x = 100;
  }

  expect(basePark(2)).toEqual(original);
});
