import type { Country } from "../data/countries";
import { FLAGS } from "../data/flags";
import { OUTLINES, WORLD_PATH } from "../data/outlines";

export type ShareFormat = "portrait" | "square" | "story";

export const SHARE_FORMATS: Record<
  ShareFormat,
  { label: string; detail: string; width: number; height: number }
> = {
  portrait: { label: "Portrait", detail: "1080 × 1350", width: 1080, height: 1350 },
  square: { label: "Square", detail: "1080 × 1080", width: 1080, height: 1080 },
  story: { label: "Story", detail: "1080 × 1920", width: 1080, height: 1920 },
};

export interface ShareStat {
  label: string;
  value: string;
}

export interface ShareCardSpec {
  /** Small eyebrow label, e.g. "Daily #12" or "Flag Quiz". */
  title: string;
  /** The one huge line that must read in a social feed grid. */
  headline: string;
  subheadline?: string;
  lines?: string[];
  stats?: ShareStat[];
  squares?: string;
  visual?: {
    kind: "flag" | "outline" | "world";
    country?: Country;
    label?: string;
  };
  cta?: string;
}

const NAVY = "#0b2a4a";
const NAVY_2 = "#123f68";
const TEAL = "#2bc4c4";
const ORANGE = "#ff7a1a";
const INK = "#12263a";
const PAPER = "#ffffff";
const MIST = "#cfe2f2";

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines && words.join(" ") !== lines.join(" ")) {
    let last = lines[maxLines - 1] ?? "";
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1).trimEnd();
    }
    lines[maxLines - 1] = `${last}…`;
  }
  return lines.length ? lines : [text];
}

function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  weight = 900,
  maxLines = 2,
): { size: number; lines: string[] } {
  for (let size = startSize; size >= minSize; size -= 4) {
    ctx.font = `${weight} ${size}px Archivo, system-ui, -apple-system, "Segoe UI", sans-serif`;
    const lines = wrapLines(ctx, text, maxWidth, maxLines);
    if (
      lines.length <= maxLines &&
      lines.join(" ") === text.trim().replace(/\s+/g, " ") &&
      lines.every((line) => ctx.measureText(line).width <= maxWidth) &&
      (maxLines > 1 || lines.length === 1)
    ) {
      // Prefer a one-line headline when it can stay reasonably large.
      if (lines.length === 1 || size <= startSize - 28) return { size, lines };
    }
  }
  ctx.font = `${weight} ${minSize}px Archivo, system-ui, sans-serif`;
  return { size: minSize, lines: wrapLines(ctx, text, maxWidth, maxLines) };
}

async function loadFlag(country: Country): Promise<HTMLImageElement | null> {
  const src = FLAGS[country.code2];
  if (!src) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawWorld(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  alpha = 1,
) {
  const scale = Math.min(w / 720, h / 360);
  const dw = 720 * scale;
  const dh = 360 * scale;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x + (w - dw) / 2, y + (h - dh) / 2);
  ctx.scale(scale, scale);
  ctx.fillStyle = fill;
  ctx.fill(new Path2D(WORLD_PATH));
  ctx.restore();
}

async function drawVisual(
  ctx: CanvasRenderingContext2D,
  spec: ShareCardSpec,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const visual = spec.visual ?? { kind: "world" as const };
  ctx.save();
  roundedRect(ctx, x, y, w, h, 42);
  ctx.clip();

  const gradient = ctx.createLinearGradient(x, y, x + w, y + h);
  gradient.addColorStop(0, "#e8f7f7");
  gradient.addColorStop(1, "#cfe9f7");
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, w, h);

  // Fine atlas grid.
  ctx.strokeStyle = "rgba(11,42,74,0.09)";
  ctx.lineWidth = 2;
  for (let gx = x + 78; gx < x + w; gx += 78) {
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, y + h);
    ctx.stroke();
  }
  for (let gy = y + 78; gy < y + h; gy += 78) {
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
    ctx.stroke();
  }

  if (visual.kind === "flag" && visual.country) {
    const img = await loadFlag(visual.country);
    if (img) {
      // A soft enlarged backdrop fills the panel without cropping the flag.
      ctx.save();
      ctx.globalAlpha = 0.28;
      try {
        ctx.filter = "blur(28px) saturate(1.25)";
      } catch {
        // Canvas filters are progressive enhancement only.
      }
      const coverScale = Math.max(w / img.naturalWidth, h / img.naturalHeight) * 1.08;
      const cw = img.naturalWidth * coverScale;
      const ch = img.naturalHeight * coverScale;
      ctx.drawImage(img, x + (w - cw) / 2, y + (h - ch) / 2, cw, ch);
      ctx.restore();

      const pad = 34;
      const scale = Math.min((w - pad * 2) / img.naturalWidth, (h - pad * 2) / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      const dx = x + (w - dw) / 2;
      const dy = y + (h - dh) / 2;
      ctx.save();
      ctx.shadowColor = "rgba(11,42,74,0.35)";
      ctx.shadowBlur = 34;
      ctx.shadowOffsetY = 14;
      roundedRect(ctx, dx, dy, dw, dh, 24);
      ctx.clip();
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
      roundedRect(ctx, dx, dy, dw, dh, 24);
      ctx.strokeStyle = "rgba(11,42,74,0.22)";
      ctx.lineWidth = 3;
      ctx.stroke();
    } else {
      drawWorld(ctx, x + 30, y + 20, w - 60, h - 40, "#0fa3a3", 0.9);
    }
  } else if (visual.kind === "outline" && visual.country && OUTLINES[visual.country.code3]) {
    const outline = OUTLINES[visual.country.code3]!;
    const pad = 52;
    const scale = Math.min((w - pad * 2) / outline.w, (h - pad * 2) / outline.h);
    ctx.save();
    ctx.translate(x + (w - outline.w * scale) / 2, y + (h - outline.h * scale) / 2);
    ctx.scale(scale, scale);
    ctx.shadowColor = "rgba(11,42,74,0.28)";
    ctx.shadowBlur = 18 / scale;
    ctx.shadowOffsetY = 8 / scale;
    ctx.fillStyle = "#0fa3a3";
    ctx.fill(new Path2D(outline.d));
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = NAVY;
    ctx.lineWidth = 1.6 / scale;
    ctx.lineJoin = "round";
    ctx.stroke(new Path2D(outline.d));
    ctx.restore();
  } else {
    drawWorld(ctx, x + 24, y + 12, w - 48, h - 24, "#0fa3a3", 0.92);
    // A few quest pins make the generic map feel like a challenge, not clip art.
    const pins: Array<[number, number]> = [
      [0.22, 0.34],
      [0.49, 0.28],
      [0.72, 0.46],
      [0.84, 0.68],
      [0.36, 0.7],
    ];
    for (const [px, py] of pins) {
      const cx = x + w * px;
      const cy = y + h * py;
      ctx.beginPath();
      ctx.arc(cx, cy, 17, 0, Math.PI * 2);
      ctx.fillStyle = ORANGE;
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = PAPER;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fillStyle = PAPER;
      ctx.fill();
    }
  }

  const label = visual.label ?? visual.country?.name;
  if (label && visual.kind !== "world") {
    ctx.font = "900 38px Archivo, system-ui, sans-serif";
    const labelW = Math.min(w - 56, ctx.measureText(label).width + 56);
    const lx = x + (w - labelW) / 2;
    const ly = y + h - 76;
    roundedRect(ctx, lx, ly, labelW, 58, 29);
    ctx.fillStyle = "rgba(11,42,74,0.92)";
    ctx.fill();
    ctx.fillStyle = PAPER;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const fitted = fitFont(ctx, label, labelW - 36, 38, 26, 900, 1);
    ctx.font = `900 ${fitted.size}px Archivo, system-ui, sans-serif`;
    ctx.fillText(fitted.lines[0] ?? label, x + w / 2, ly + 30);
  }
  ctx.restore();

  roundedRect(ctx, x, y, w, h, 42);
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 3;
  ctx.stroke();
}

/** Render a social-ready GeoQuest card at the exact requested pixel size. */
export async function renderShareCard(
  spec: ShareCardSpec,
  format: ShareFormat,
): Promise<HTMLCanvasElement> {
  const { width: W, height: H } = SHARE_FORMATS[format];
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available on this device.");

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, NAVY_2);
  bg.addColorStop(0.55, NAVY);
  bg.addColorStop(1, "#061a30");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Oversized faint atlas behind the composition.
  drawWorld(ctx, -170, H * 0.48, W + 340, H * 0.42, TEAL, 0.1);
  ctx.fillStyle = ORANGE;
  ctx.fillRect(0, 0, W, 18);

  // Confetti-like quest dots, kept away from the centre text.
  const dots: Array<[number, number, number, string]> = [
    [76, 210, 10, TEAL],
    [986, 190, 13, ORANGE],
    [928, 330, 8, TEAL],
    [92, H - 250, 12, ORANGE],
    [982, H - 330, 9, TEAL],
    [150, 118, 7, ORANGE],
  ];
  for (const [cx, cy, r, color] of dots) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  const margin = 72;
  const contentW = W - margin * 2;
  const story = format === "story";
  const square = format === "square";

  // Brand row.
  const brandY = story ? 118 : 82;
  ctx.save();
  ctx.beginPath();
  ctx.arc(margin + 34, brandY, 34, 0, Math.PI * 2);
  ctx.fillStyle = ORANGE;
  ctx.fill();
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(margin + 34, brandY, 19, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(margin + 34, brandY - 19);
  ctx.lineTo(margin + 43, brandY + 8);
  ctx.lineTo(margin + 34, brandY + 2);
  ctx.lineTo(margin + 25, brandY + 8);
  ctx.closePath();
  ctx.fillStyle = PAPER;
  ctx.fill();
  ctx.restore();

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = PAPER;
  ctx.font = "900 46px Archivo, system-ui, sans-serif";
  ctx.fillText("GeoQuest", margin + 88, brandY + 1);
  const geoW = ctx.measureText("GeoQuest ").width;
  ctx.fillStyle = "#ff8a3d";
  ctx.fillText("Daily", margin + 88 + geoW, brandY + 1);

  // Eyebrow pill.
  const eyebrowY = brandY + (story ? 86 : 70);
  ctx.font = "900 31px Archivo, system-ui, sans-serif";
  const eyebrow = spec.title.toUpperCase();
  const eyebrowW = Math.min(contentW, ctx.measureText(eyebrow).width + 58);
  roundedRect(ctx, (W - eyebrowW) / 2, eyebrowY - 30, eyebrowW, 60, 30);
  ctx.fillStyle = "rgba(255,255,255,0.13)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.2)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = MIST;
  const eyebrowFit = fitFont(ctx, eyebrow, eyebrowW - 38, 31, 22, 900, 1);
  ctx.font = `900 ${eyebrowFit.size}px Archivo, system-ui, sans-serif`;
  ctx.fillText(eyebrowFit.lines[0] ?? eyebrow, W / 2, eyebrowY + 1);

  // Huge headline.
  const headlineTop = eyebrowY + (story ? 92 : 72);
  const headline = fitFont(ctx, spec.headline, contentW, story ? 124 : 112, 58, 900, 2);
  ctx.fillStyle = PAPER;
  ctx.font = `900 ${headline.size}px Archivo, system-ui, sans-serif`;
  headline.lines.forEach((line, i) => {
    ctx.fillText(line, W / 2, headlineTop + headline.size * 0.52 + i * headline.size * 1.02);
  });
  let cursor = headlineTop + headline.lines.length * headline.size * 1.02 + 18;

  if (spec.subheadline) {
    const sub = fitFont(ctx, spec.subheadline, contentW - 40, 42, 30, 700, 2);
    ctx.fillStyle = MIST;
    ctx.font = `700 ${sub.size}px Archivo, system-ui, sans-serif`;
    sub.lines.forEach((line, i) => ctx.fillText(line, W / 2, cursor + 24 + i * 48));
    cursor += sub.lines.length * 48 + 18;
  }

  const footerH = story ? 190 : square ? 132 : 150;
  const stats = (spec.stats ?? []).slice(0, 3);
  const detailLines = (spec.lines ?? []).filter(Boolean).slice(0, 2);
  const lowerH =
    (stats.length ? 128 : 0) +
    (spec.squares ? 82 : 0) +
    detailLines.length * 48 +
    (stats.length || spec.squares || detailLines.length ? 34 : 0);
  const visualY = Math.max(cursor + 8, story ? 610 : square ? 318 : 430);
  const visualH = Math.max(250, H - footerH - lowerH - visualY - 28);
  await drawVisual(ctx, spec, margin, visualY, contentW, visualH);
  cursor = visualY + visualH + 30;

  if (stats.length) {
    const gap = 18;
    const cardW = (contentW - gap * (stats.length - 1)) / stats.length;
    stats.forEach((stat, i) => {
      const x = margin + i * (cardW + gap);
      roundedRect(ctx, x, cursor, cardW, 116, 28);
      ctx.fillStyle = "rgba(255,255,255,0.11)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.lineWidth = 2;
      ctx.stroke();
      const value = fitFont(ctx, stat.value, cardW - 28, 54, 25, 900, 1);
      ctx.fillStyle = PAPER;
      ctx.font = `900 ${value.size}px Archivo, system-ui, sans-serif`;
      ctx.fillText(value.lines[0] ?? stat.value, x + cardW / 2, cursor + 42);
      const label = fitFont(ctx, stat.label.toUpperCase(), cardW - 24, 25, 18, 900, 1);
      ctx.fillStyle = "#9db6cc";
      ctx.font = `900 ${label.size}px Archivo, system-ui, sans-serif`;
      ctx.fillText(label.lines[0] ?? stat.label, x + cardW / 2, cursor + 86);
    });
    cursor += 140;
  }

  if (spec.squares) {
    ctx.font = "62px system-ui, sans-serif";
    ctx.fillStyle = PAPER;
    ctx.fillText(spec.squares, W / 2, cursor + 34);
    cursor += 82;
  }

  for (const line of detailLines) {
    const fitted = fitFont(ctx, line, contentW - 30, 40, 28, 700, 1);
    ctx.fillStyle = MIST;
    ctx.font = `700 ${fitted.size}px Archivo, system-ui, sans-serif`;
    ctx.fillText(fitted.lines[0] ?? line, W / 2, cursor + 24);
    cursor += 48;
  }

  // Challenge CTA + copyright, always inside the safe area.
  const cta = spec.cta ?? "Can you beat this?";
  const ctaY = H - (story ? 168 : 132);
  ctx.font = "900 40px Archivo, system-ui, sans-serif";
  const ctaW = Math.min(contentW, Math.max(430, ctx.measureText(cta).width + 84));
  roundedRect(ctx, (W - ctaW) / 2, ctaY - 42, ctaW, 84, 42);
  ctx.fillStyle = ORANGE;
  ctx.fill();
  ctx.fillStyle = INK;
  const ctaFit = fitFont(ctx, cta, ctaW - 48, 40, 27, 900, 1);
  ctx.font = `900 ${ctaFit.size}px Archivo, system-ui, sans-serif`;
  ctx.fillText(ctaFit.lines[0] ?? cta, W / 2, ctaY + 1);

  ctx.fillStyle = "#8fb0ca";
  ctx.font = "600 29px Archivo, system-ui, sans-serif";
  ctx.fillText(
    `© ${new Date().getFullYear()} GeoQuest Daily. All rights reserved.`,
    W / 2,
    H - (story ? 78 : 54),
  );

  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not create the PNG on this device."));
    }, "image/png");
  });
}

export function shareFileName(spec: ShareCardSpec, format: ShareFormat): string {
  const slug = spec.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 42);
  return `geoquest-${slug || "result"}-${format}.png`;
}
