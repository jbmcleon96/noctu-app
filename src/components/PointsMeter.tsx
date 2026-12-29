import { useEffect, useRef, useState } from "react";
import "./PointsMeter.css";

interface Props {
  points: number;
  rewards: { id: string; name?: string; pts: number }[];
}

/** Counts from the last value to the new one, so a scan is visible as it lands. */
function useCountUp(target: number) {
  const [value, setValue] = useState(0);
  const current = useRef(0);
  useEffect(() => {
    const from = current.current;
    const started = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, (now - started) / 1200));
      current.current = Math.round(from + (target - from) * (1 - (1 - t) ** 3));
      setValue(current.current);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return value;
}

export default function PointsMeter({ points, rewards }: Props) {
  const shown = useCountUp(points);
  const sorted = [...rewards].sort((a, b) => a.pts - b.pts);
  // Aim at the next reward still locked. Once all are unlocked the bar stays full.
  const goal = sorted.find((r) => r.pts > points) ?? sorted[sorted.length - 1];
  const percent = goal ? Math.min(100, (shown / (goal.pts || 1)) * 100) : 0;
  const ready = sorted.filter((r) => r.pts <= points).length;

  const stage = percent >= 100 ? "full" : percent >= 70 ? "close" : percent >= 35 ? "mid" : "start";
  const name = goal?.name ?? "your next reward";
  const left = goal ? Math.max(0, goal.pts - points).toLocaleString() : "";
  const message = {
    start: `${left} points to ${name}`,
    mid: `Building up. ${left} to ${name}`,
    close: `So close 🔥 ${left} to ${name}`,
    full: `${name} is ready. Show your QR code 🎁`,
  }[stage];

  return (
    <div>
      <div className="meter-points">{shown.toLocaleString()}</div>
      {goal && (
        <>
          <div
            className="meter-track"
            role="progressbar"
            aria-label={`Progress to ${name}`}
            aria-valuemin={0}
            aria-valuemax={goal.pts}
            aria-valuenow={Math.min(points, goal.pts)}
          >
            <div className={`meter-fill meter-${stage}`} style={{ width: `${percent}%` }} />
          </div>
          <div className="meter-message">{message}</div>
          {ready > 0 && stage !== "full" && (
            <div className="meter-ready">
              🎁 {ready} {ready === 1 ? "reward" : "rewards"} ready to redeem
            </div>
          )}
        </>
      )}
    </div>
  );
}
