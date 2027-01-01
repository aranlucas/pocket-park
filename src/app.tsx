import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { Playfield } from "./playfield";
import type { RunView } from "./physics";
import type { Report } from "./playback";
import { makeParks } from "./parks";
import { PROGRESS_STORE, readProgress, writeProgress } from "./progress";
import type { Progress, ProgressEntry } from "./progress";
import { LAUNCH_ANGLE, PUSH_STRENGTH } from "./rules";
import { RunResult } from "./run-result";

const HINT_NOTICE = "Reference line loaded. Try it, then see how small changes reshape the flight.";
const DEFAULT_LAUNCH = { angle: 24, strength: 12 };

interface HistoryEntry {
  angle: number;
  strength: number;
}

interface FinishedLine extends HistoryEntry {
  status: "landed" | "missed";
  rings: number;
  trail: RunView["trail"];
}

function canRestoreBest(
  best: ProgressEntry | undefined,
  running: boolean,
  angle: number,
  strength: number,
) {
  return !!best && !running && (angle !== best.angle || strength !== best.strength);
}

function compare(lines: FinishedLine[], status: Report["status"], angle: number, strength: number) {
  // A finished run is still on the canvas until the player starts a new line.
  const previous = lines.at(status === "landed" || status === "missed" ? -2 : -1);
  const sameLaunch = previous?.angle === angle && previous.strength === strength;

  return { previous, previousTrail: sameLaunch ? undefined : previous?.trail };
}

interface Records {
  unreadable?: boolean;
  best: Progress;
  stored: string | null | undefined;
}

function loadRecords(previous?: Records): Records {
  let stored: string | null | undefined;

  try {
    stored = localStorage.getItem(PROGRESS_STORE);

    // Keep in-memory scores after a failed write until storage actually changes.
    if (previous?.stored === stored) {
      return previous;
    }

    return { best: readProgress(stored), stored };
  } catch {
    return {
      best: stored === undefined && previous ? previous.best : {},
      stored,
      unreadable: true,
    };
  }
}

function recordLanding(previous: Records, level: number, entry: ProgressEntry): Records {
  const latest = loadRecords(previous);
  const current = latest.best[level];

  if (current && current.time <= entry.time) {
    return latest;
  }

  const best = { ...latest.best, [level]: entry };

  if (latest.stored !== undefined) {
    try {
      const stored = writeProgress(best);
      localStorage.setItem(PROGRESS_STORE, stored);

      return { best, stored };
    } catch {
      // Keep playing with the in-memory record.
    }
  }

  return { best, stored: latest.stored };
}

export default function App() {
  const parks = useMemo(() => makeParks(), []);
  const [records, setRecords] = useState(() => loadRecords());
  const { best } = records;

  const [notice, setNotice] = useState(() =>
    records.unreadable
      ? "Saved records were unreadable. Your parks are ready for a fresh line."
      : "",
  );

  const [level, setLevel] = useState(0);
  const [angle, setAngle] = useState(DEFAULT_LAUNCH.angle);
  const [strength, setStrength] = useState(DEFAULT_LAUNCH.strength);

  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [lines, setLines] = useState<FinishedLine[]>([]);

  const [attempt, setAttempt] = useState(0);
  const [paused, setPaused] = useState(false);

  const [state, setState] = useState<Report>({
    status: "ready",
    rings: 0,
    time: 0,
  });

  const park = parks[level];
  const bestLine = best[level];
  const running = state.status === "rolling";
  const { previous, previousTrail } = compare(lines, state.status, angle, strength);

  function report(r: Report, trail?: RunView["trail"]) {
    setState((prev) =>
      prev.status === r.status && prev.rings === r.rings && r.status === "rolling" ? prev : r,
    );

    if (trail && (r.status === "landed" || r.status === "missed")) {
      const line: FinishedLine = { angle, strength, status: r.status, rings: r.rings, trail };
      setLines((old) => [...old.slice(-1), line]);
    }

    if (r.status === "landed") {
      setRecords(recordLanding(records, level, { angle, strength, time: r.time }));
    }
  }

  function reset() {
    if (notice === HINT_NOTICE) {
      setNotice("");
    }

    setAttempt(0);
    setPaused(false);
    setState({ status: "ready", rings: 0, time: 0 });
  }

  function tweak(a: number, s: number) {
    if (running) {
      return;
    }

    if (a !== angle || s !== strength) {
      setHistory((h) => [...h.slice(-19), { angle, strength }]);
    }

    setAngle(a);
    setStrength(s);
    reset();
  }

  function changePark(n: number) {
    setLevel(n);
    setAngle(DEFAULT_LAUNCH.angle);
    setStrength(DEFAULT_LAUNCH.strength);
    setHistory([]);
    setLines([]);
    reset();
    setNotice("");
  }

  function take() {
    setPaused(false);
    setAttempt((a) => a + 1);
    setState({ status: "rolling", rings: 0, time: 0 });
  }

  const key = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape") {
      reset();

      return;
    }

    if (e.target instanceof HTMLElement && e.target.matches("button:enabled")) {
      return;
    }

    if (e.code === "Space") {
      e.preventDefault();

      if (e.repeat) {
        return;
      }

      if (!running) {
        take();
      } else {
        setPaused((p) => !p);
      }
    }
  });

  // Focus starts on the page body and returns there when a focused control is disabled at launch.
  useEffect(() => {
    const listener = (e: KeyboardEvent) => key(e);
    document.addEventListener("keydown", listener);

    return () => document.removeEventListener("keydown", listener);
  }, []);

  return (
    <div className="game" tabIndex={-1} role="application">
      <header>
        <h1>
          Pocket Park
          <svg viewBox="0 0 60 36" aria-hidden="true">
            <ellipse
              cx="30"
              cy="18"
              rx="27"
              ry="5"
              transform="rotate(-18 30 18)"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
            <circle cx="30" cy="18" r="12" fill="currentColor" />
          </svg>
        </h1>
        <p>One push. A whole little adventure.</p>
        <div className="park-heading">
          Park {level + 1} of {parks.length} <span>·</span> {park.name}
        </div>
      </header>
      {notice && (
        <div className="notice" role="status">
          {notice}
          <button type="button" aria-label="Dismiss message" onClick={() => setNotice("")}>
            ×
          </button>
        </div>
      )}
      <main>
        <div className="scene">
          <Playfield
            park={park}
            angle={angle}
            strength={strength}
            attempt={attempt}
            paused={paused}
            previousTrail={previousTrail}
            onReport={report}
          />
        </div>
        {previous && (
          <div className="comparison" role="group" aria-label="Previous line">
            <div className="line-summary" id="previous-line">
              <strong>Previous</strong>
              <span>
                {previous.angle}° · Push {previous.strength.toFixed(1)}
              </span>
              <span>
                {previous.rings}/{park.rings.length} rings ·{" "}
                {previous.status === "landed" ? "Landed" : "Missed"}
              </span>
            </div>
            <button
              type="button"
              aria-describedby="previous-line"
              disabled={running || !previousTrail}
              onClick={() => tweak(previous.angle, previous.strength)}
            >
              Restore
            </button>
          </div>
        )}
        <div className="controls">
          <label>
            Launch angle <strong>{angle}°</strong>
            <input
              aria-label="Launch angle"
              aria-valuetext={`${angle} degrees`}
              type="range"
              min={LAUNCH_ANGLE.min}
              max={LAUNCH_ANGLE.max}
              value={angle}
              disabled={running}
              onChange={(e) => tweak(Number(e.target.value), strength)}
            />
            <div>
              <span>{LAUNCH_ANGLE.min}°</span>
              <span>{LAUNCH_ANGLE.max}°</span>
            </div>
          </label>
          <label>
            Push strength <strong>{strength.toFixed(1)}</strong>
            <input
              aria-label="Push strength"
              type="range"
              min={PUSH_STRENGTH.min}
              max={PUSH_STRENGTH.max}
              step=".1"
              value={strength}
              disabled={running}
              onChange={(e) => tweak(angle, Number(e.target.value))}
            />
            <div>
              <span>Gentle</span>
              <span>Bold</span>
            </div>
          </label>
          <button type="button" className="take" onClick={take} disabled={running}>
            Take the line{" "}
            <svg
              viewBox="0 0 24 24"
              width="24"
              height="24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path d="M3 12h18m-7-7 7 7-7 7" />
            </svg>
          </button>
          <div className="secondary">
            <button type="button" onClick={running ? () => setPaused((p) => !p) : reset}>
              {running ? (paused ? "Resume" : "Pause") : "Reset"}
            </button>
            <button type="button" onClick={reset} disabled={!running}>
              Restart
            </button>
            <button
              type="button"
              disabled={!history.length || running}
              onClick={() => {
                const p = history.at(-1);

                if (p) {
                  setAngle(p.angle);
                  setStrength(p.strength);
                  setHistory((h) => h.slice(0, -1));
                  reset();
                }
              }}
            >
              Undo tweak
            </button>
          </div>
        </div>
        <RunResult
          state={state}
          paused={paused}
          hasNext={level < parks.length - 1}
          totalRings={park.rings.length}
          best={bestLine}
          canRestoreBest={canRestoreBest(bestLine, running, angle, strength)}
          onRestoreBest={() => tweak(bestLine.angle, bestLine.strength)}
          onNext={() => changePark(level + 1)}
        />
        <footer>
          <div className="parks" role="group" aria-label="Choose park">
            {parks.map((p, i) => (
              <button
                type="button"
                key={p.id}
                aria-label={`Park ${i + 1}: ${p.name}`}
                aria-pressed={level === i}
                onClick={() => changePark(i)}
                disabled={running}
              >
                {i + 1}
                {best[i] && <span aria-label="Completed">✓</span>}
              </button>
            ))}
          </div>
          <p>
            {park.description}
            <small>
              Space to launch / pause · Esc to reset · dotted line previews real physics
            </small>
          </p>
          <button
            type="button"
            className="hint"
            disabled={running}
            onClick={() => {
              tweak(park.solution.angle, park.solution.strength);
              setNotice(HINT_NOTICE);
            }}
          >
            Show a hint
          </button>
        </footer>
      </main>
    </div>
  );
}
