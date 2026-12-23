import type { Report } from "./playback";
import type { ProgressEntry } from "./progress";

const settledMessages = {
  ready: "Collect every ring and land softly in the bowl.",
  landed: "Lovely line. Every ring, a soft landing.",
};

function statusMessage(state: Report, paused: boolean, totalRings: number): string {
  if (state.status === "missed") {
    return `A little off-line. ${state.rings} of ${totalRings} rings — tweak it and try again.`;
  }

  if (state.status === "rolling") {
    return paused ? "Take a breath. Your line is paused." : "Let it roll. Watch the landing.";
  }

  return settledMessages[state.status];
}

interface RunResultProps {
  readonly state: Report;
  readonly paused: boolean;
  readonly hasNext: boolean;
  readonly totalRings: number;
  readonly best: ProgressEntry | undefined;
  readonly canRestoreBest: boolean;
  readonly onRestoreBest: () => void;
  readonly onNext: () => void;
}

export function RunResult({
  state,
  paused,
  hasNext,
  totalRings,
  best,
  canRestoreBest,
  onRestoreBest,
  onNext,
}: RunResultProps) {
  return (
    <div className={`result ${state.status === "landed" ? "landed" : ""}`} role="status">
      <span
        className="rings"
        role="img"
        aria-label={`${state.rings} of ${totalRings} rings collected`}
      >
        {Array.from({ length: totalRings }, (_, i) => (
          <svg
            key={i}
            viewBox="0 0 24 24"
            width="23"
            height="23"
            fill={i < state.rings ? "#a5d5be" : "none"}
            stroke="#a5d5be"
            strokeWidth="1.7"
          >
            <path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z" />
          </svg>
        ))}
      </span>
      <p>{statusMessage(state, paused, totalRings)}</p>
      <div className="run-times">
        {state.status === "landed" && <strong>This run: {state.time.toFixed(2)}s</strong>}
        <span className="best">Best: {best ? `${best.time.toFixed(2)}s` : "—"}</span>
      </div>
      {best && (
        <button type="button" disabled={!canRestoreBest} onClick={onRestoreBest}>
          Restore best line
        </button>
      )}
      {state.status === "landed" && hasNext && (
        <button type="button" className="next" onClick={onNext}>
          Next park
        </button>
      )}
      {state.status === "landed" && !hasNext && (
        <span className="complete">Last little adventure, complete.</span>
      )}
    </div>
  );
}
