import { useEffect, useState } from "react";
import { celebrate } from "../lib/celebrate";
import "./Tour.css";

export interface TourStep {
  /** Matches an element's data-tour attribute. */
  target: string;
  title: string;
  text: string;
  /** The person has to tap the lit-up button to move on. */
  tap?: boolean;
}

interface Props {
  storageKey: string;
  steps: TourStep[];
  /** True once the screen is loaded and nothing else is asking for attention. */
  ready: boolean;
  /** Goes up each time someone asks to see the tour again. */
  replay: number;
}

interface Box { top: number; left: number; width: number; height: number; screenW: number; screenH: number }

export default function Tour({ storageKey, steps, ready, replay }: Props) {
  const [index, setIndex] = useState<number | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [asked, setAsked] = useState(replay);
  const step = index === null ? undefined : steps[index];

  if (replay !== asked) {
    setAsked(replay);
    setBox(null);
    setIndex(0);
  }

  // First visit: start on its own, after any welcome confetti has had its moment.
  useEffect(() => {
    if (!ready || localStorage.getItem(storageKey)) return;
    const timer = setTimeout(() => {
      // It may have been finished while we were waiting.
      if (!localStorage.getItem(storageKey)) setIndex((i) => i ?? 0);
    }, 3500);
    return () => clearTimeout(timer);
  }, [ready, storageKey]);

  // Reaching the last step counts as done, even if tapping it leaves the page.
  useEffect(() => {
    if (index === steps.length - 1) localStorage.setItem(storageKey, "done");
  }, [index, steps.length, storageKey]);

  function finish(completed: boolean) {
    localStorage.setItem(storageKey, "done");
    setIndex(null);
    setBox(null);
    if (completed) celebrate("You're ready 🎮", "Tap Show me around to replay any time");
  }

  function next() {
    setBox(null);
    if (index === null) return;
    if (index + 1 < steps.length) setIndex(index + 1);
    else finish(true);
  }

  // Follow the lit-up element as the page scrolls or changes.
  useEffect(() => {
    if (!step) return;
    const selector = `[data-tour="${step.target}"]`;
    const started = performance.now();
    let scrolled = false;
    let last = "";
    let frame = requestAnimationFrame(function follow(now) {
      const el = document.querySelector(selector);
      if (!el) {
        // Not on this screen (for example, no rewards yet), so skip it.
        if (now - started > 1500) return next();
      } else {
        if (!scrolled) {
          scrolled = true;
          el.scrollIntoView({ block: el.getBoundingClientRect().height > window.innerHeight / 2 ? "start" : "center" });
        }
        const r = el.getBoundingClientRect();
        const found = { top: r.top - 6, left: r.left - 6, width: r.width + 12, height: r.height + 12, screenW: window.innerWidth, screenH: window.innerHeight };
        const signature = Object.values(found).map(Math.round).join();
        if (signature !== last) {
          last = signature;
          setBox(found);
        }
      }
      frame = requestAnimationFrame(follow);
    });
    const onClick = (e: MouseEvent) => {
      if (step.tap && (e.target as Element).closest?.(selector)) setTimeout(next, 0);
    };
    document.addEventListener("click", onClick, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("click", onClick, true);
    };
    // next() only depends on index, which changes together with step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, step?.target]);

  if (!step || index === null || !box) return null;

  const bottom = box.top + box.height;
  const cardAt =
    box.screenH - bottom > 190 ? { top: bottom + 14 } : box.top > 190 ? { bottom: box.screenH - box.top + 14 } : { bottom: 12 };

  return (
    <div role="dialog" aria-label={step.title}>
      {/* Four dark panels leave only the highlighted spot tappable. */}
      <div className="tour-shade" style={{ top: 0, left: 0, right: 0, height: Math.max(0, box.top) }} />
      <div className="tour-shade" style={{ top: bottom, left: 0, right: 0, bottom: 0 }} />
      <div className="tour-shade" style={{ top: box.top, left: 0, width: Math.max(0, box.left), height: box.height }} />
      <div className="tour-shade" style={{ top: box.top, left: box.left + box.width, right: 0, height: box.height }} />
      <div className="tour-ring" style={{ top: box.top, left: box.left, width: box.width, height: box.height }} />

      <div className="tour-card" style={cardAt}>
        <div className="tour-progress">
          <div style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
        </div>
        <div className="tour-title">{step.title}</div>
        <div className="tour-text">{step.text}</div>
        <div className="tour-actions">
          <button className="tour-skip" onClick={() => finish(false)}>Skip</button>
          {step.tap ? (
            <span className="tour-hint">👆 Tap the glowing button</span>
          ) : (
            <button className="tour-next" onClick={next}>{index + 1 === steps.length ? "Finish" : "Next"}</button>
          )}
        </div>
      </div>
    </div>
  );
}
