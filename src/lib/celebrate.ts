// Confetti, a "ding" and a banner for the moments worth noticing. No extra libraries.
let audio: AudioContext | null = null;

function getAudio() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
  } catch {
    audio = null;
  }
  return audio;
}

// Browsers only allow sound after the person has tapped or typed once.
window.addEventListener("pointerdown", () => getAudio(), { once: true });
window.addEventListener("keydown", () => getAudio(), { once: true });

function ding(big: boolean) {
  const ctx = getAudio();
  if (!ctx || ctx.state !== "running") return;
  const notes = big ? [784, 988, 1175, 1568] : [988, 1319];
  notes.forEach((frequency, i) => {
    const start = ctx.currentTime + i * 0.11;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.5);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.55);
  });
}

function confetti(pieces: number, duration: number) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const canvas = document.createElement("canvas");
  canvas.dataset.celebrate = "confetti";
  canvas.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9998";
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas.remove();

  const colors = ["#BF00FF", "#ff6b9d", "#FFD700", "#00c878", "#ffffff", "#38bdf8"];
  const bits = Array.from({ length: pieces }, (_, i) => ({
    x: Math.random() * canvas.width,
    y: -Math.random() * canvas.height * 0.7,
    vx: (Math.random() - 0.5) * 3,
    vy: 3 + Math.random() * 4,
    size: 6 + Math.random() * 7,
    angle: Math.random() * Math.PI,
    spin: (Math.random() - 0.5) * 0.3,
    color: colors[i % colors.length],
  }));

  const started = performance.now();
  let last = started;
  function frame(now: number) {
    const step = Math.min((now - last) / 16.7, 3);
    last = now;
    ctx!.clearRect(0, 0, canvas.width, canvas.height);
    ctx!.globalAlpha = Math.max(0, Math.min(1, (duration - (now - started)) / 700));
    for (const b of bits) {
      b.x += b.vx * step;
      b.y += b.vy * step;
      b.angle += b.spin * step;
      ctx!.save();
      ctx!.translate(b.x, b.y);
      ctx!.rotate(b.angle);
      ctx!.fillStyle = b.color;
      ctx!.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2);
      ctx!.restore();
    }
    if (now - started < duration) requestAnimationFrame(frame);
    else canvas.remove();
  }
  requestAnimationFrame(frame);
}

function banner(title: string, detail: string) {
  document.querySelector("[data-celebrate=banner]")?.remove();
  const box = document.createElement("div");
  box.dataset.celebrate = "banner";
  box.setAttribute("role", "status");
  box.style.cssText =
    "position:fixed;top:18px;left:50%;transform:translateX(-50%);z-index:9999;width:min(90vw,380px);box-sizing:border-box;pointer-events:none;" +
    "background:linear-gradient(135deg,#BF00FF,#ff6b9d);color:#fff;border-radius:16px;padding:14px 18px;text-align:center;" +
    "font-family:Inter,sans-serif;box-shadow:0 14px 40px rgba(0,0,0,0.55)";
  const head = document.createElement("div");
  head.textContent = title;
  head.style.cssText = "font-size:18px;font-weight:800";
  box.appendChild(head);
  if (detail) {
    const line = document.createElement("div");
    line.textContent = detail;
    line.style.cssText = "font-size:14px;margin-top:4px";
    box.appendChild(line);
  }
  document.body.appendChild(box);
  box.animate([{ opacity: 0, marginTop: "-20px" }, { opacity: 1, marginTop: "0px" }], { duration: 250 });
  setTimeout(() => box.remove(), 4000);
}

/** "big" is for milestones, "small" for everyday wins like earning points. */
export function celebrate(title: string, detail = "", size: "big" | "small" = "big") {
  const big = size === "big";
  banner(title, detail);
  confetti(big ? 220 : 60, big ? 3800 : 2000);
  ding(big);
  navigator.vibrate?.(big ? [80, 60, 120] : 60);
}
