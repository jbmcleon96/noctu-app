import { useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { celebrate } from "../lib/celebrate";

// Draws a 1080x1350 picture, the tall post size Instagram uses.
function makePoster(qr: HTMLCanvasElement, clubName: string, link: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d")!;
  const background = ctx.createLinearGradient(0, 0, 0, 1350);
  background.addColorStop(0, "#3a005c");
  background.addColorStop(1, "#08000f");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 1080, 1350);
  ctx.textAlign = "center";

  const text = (value: string, y: number, size: number, color: string) => {
    ctx.fillStyle = color;
    // Shrink long names until they fit.
    do ctx.font = `800 ${size--}px sans-serif`;
    while (ctx.measureText(value).width > 980 && size > 20);
    ctx.fillText(value, 540, y);
  };

  text(clubName, 170, 92, "#ffffff");
  text("Scan to join. Earn points. Get rewards.", 250, 42, "#e9b8ff");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(170, 340, 740, 740);
  ctx.drawImage(qr, 210, 380, 660, 660);
  text(link.replace(/^https?:\/\//, ""), 1170, 34, "#ffffff");
  text("NOCTU", 1275, 48, "#BF00FF");
  return canvas;
}

export default function ClubQr({ clubName, link }: { clubName: string; link: string }) {
  const [open, setOpen] = useState(false);
  const [poster, setPoster] = useState<{ url: string; file: File } | null>(null);
  const qrRef = useRef<HTMLCanvasElement>(null);

  // Build the picture before Save is tapped; phones only allow sharing straight from a tap.
  function show() {
    if (open) return setOpen(false);
    setOpen(true);
    const canvas = makePoster(qrRef.current!, clubName, link);
    canvas.toBlob((blob) => {
      if (blob) setPoster({ url: canvas.toDataURL("image/png"), file: new File([blob], "noctu-club-qr.png", { type: "image/png" }) });
    });
  }

  async function save() {
    if (!poster) return;
    const phone = window.matchMedia("(pointer: coarse)").matches;
    if (phone && navigator.canShare?.({ files: [poster.file] })) {
      try {
        await navigator.share({ files: [poster.file] });
      } catch {
        // They closed the share sheet.
      }
      return;
    }
    const a = document.createElement("a");
    a.href = poster.url;
    a.download = poster.file.name;
    a.click();
    celebrate("Picture saved", "Check your Downloads", "small");
  }

  return (
    <>
      <button
        onClick={show}
        aria-expanded={open}
        style={{ marginTop: 10, padding: "8px 14px", background: "#BF00FF22", border: "1px solid #BF00FF", borderRadius: 10, color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" }}
      >
        {open ? "Hide QR code" : "Club QR code"}
      </button>
      <div style={{ display: "none" }}>
        <QRCodeCanvas ref={qrRef} value={link} size={660} level="M" />
      </div>
      {open && poster && (
        <div style={{ marginTop: 12, maxWidth: 260 }}>
          <img src={poster.url} alt={`QR code to join ${clubName}`} style={{ width: "100%", borderRadius: 14, display: "block" }} />
          <button
            onClick={save}
            style={{ width: "100%", marginTop: 8, padding: 13, background: "#BF00FF", border: "none", borderRadius: 12, color: "#fff", fontSize: 14, fontWeight: 700, cursor: "pointer" }}
          >
            ⬇️ Save picture
          </button>
          <div style={{ color: "#888", fontSize: 12, marginTop: 6 }}>Post it on Instagram or print it for your door and tables.</div>
        </div>
      )}
    </>
  );
}
