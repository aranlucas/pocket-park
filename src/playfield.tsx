import { useEffect, useMemo, useRef } from "react";
import { Run, simulate } from "./physics";
import type { RunView } from "./physics";
import type { Park } from "./park-layouts";
import { startPlayback } from "./playback";
import type { Playback, Report } from "./playback";
import { render } from "./renderer";

interface PlayfieldProps {
  readonly park: Park;
  readonly angle: number;
  readonly strength: number;
  readonly attempt: number;
  readonly paused: boolean;
  readonly previousTrail?: RunView["trail"];
  readonly onReport: (r: Report, trail?: RunView["trail"]) => void;
}

export function Playfield({
  park,
  angle,
  strength,
  attempt,
  paused,
  previousTrail,
  onReport,
}: PlayfieldProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const report = useRef(onReport);
  const stopped = useRef(paused);
  const playback = useRef<Playback | null>(null);
  const preview = useMemo(() => simulate(park, angle, strength).trail, [park, angle, strength]);
  useEffect(() => {
    report.current = onReport;
  }, [onReport]);
  useEffect(() => {
    function syncPause() {
      stopped.current = paused || document.hidden;
      playback.current?.setPaused(stopped.current);
    }

    syncPause();
    document.addEventListener("visibilitychange", syncPause);

    return () => document.removeEventListener("visibilitychange", syncPause);
  }, [paused]);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");

    if (!ctx) {
      report.current({ status: "missed", rings: 0, time: 0 });

      return;
    }

    const run = new Run(park);

    if (attempt > 0) {
      run.launch(angle, strength);
    }

    const active = startPlayback(
      run,
      () => render(ctx, run, run.status === "ready" ? preview : [], previousTrail),
      (value) => report.current(value, run.trail),
      stopped.current,
    );

    playback.current = active;

    return () => {
      active.dispose();
      playback.current = null;
    };
  }, [park, angle, strength, attempt, preview, previousTrail]);

  return (
    <canvas
      className="playfield"
      ref={canvas}
      width="960"
      height="450"
      role="img"
      aria-label={`Skatepark ${park.name}, ${park.rings.length} rings and a landing bowl. Adjust the launch and take the line using the controls below.`}
    />
  );
}
