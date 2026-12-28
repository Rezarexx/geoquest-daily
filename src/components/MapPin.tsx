import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  MapPin as MapPinIcon,
  Maximize,
  Minus,
  Plus,
  RotateCcw,
  Trophy,
} from "lucide-react";
import { api } from "../api";
import { WORLD_PATH } from "../data/outlines";
import {
  fmtNumber,
  haversineKmFrom,
  newClientEventId,
  pinPoints,
  rankFor,
  sampleCountries,
  utcDateKey,
  sessionToken,
} from "../lib/game";
import {
  AdSlot,
  FlagImg,
  GameTimer,
  SaveNotice,
  ShareButtons,
  StampNotice,
  useCountdownTimer,
} from "./ui";

const ROUNDS = 5;
const MAX_SCORE = ROUNDS * 1000;
const STAMP_KM = 1000;
// Deep zoom for small countries: 16x shows a ~22° slice of longitude across
// the map, four times deeper (linearly) than the old 4x cap.
const MIN_SCALE = 1;
const MAX_SCALE = 16;
const ZOOM_STEP = 1.8;

// The world path is an equirectangular projection in a 720x360 viewBox:
// x = (lng + 180) * 2, y = (90 - lat) * 2.
const toX = (lng: number) => (lng + 180) * 2;
const toY = (lat: number) => (90 - lat) * 2;
const toLng = (x: number) => x / 2 - 180;
const toLat = (y: number) => 90 - y / 2;

const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

/** Keep the visible window inside the world so panning never gets lost. */
function clampCenter(c: { x: number; y: number }, scale: number) {
  const viewW = 720 / scale;
  const viewH = 360 / scale;
  return {
    x: Math.min(Math.max(c.x, viewW / 2), 720 - viewW / 2),
    y: Math.min(Math.max(c.y, viewH / 2), 360 - viewH / 2),
  };
}

function fmtCoord(lat: number, lng: number): string {
  const ns = `${Math.abs(lat).toFixed(1)}° ${lat >= 0 ? "N" : "S"}`;
  const ew = `${Math.abs(lng).toFixed(1)}° ${lng >= 0 ? "E" : "W"}`;
  return `${ns}, ${ew}`;
}

interface Pin {
  lat: number;
  lng: number;
}
interface Result {
  km: number;
  points: number;
}

function verdict(km: number): string {
  if (km <= 250) return "Bullseye! Practically on top of it.";
  if (km <= 750) return "Very close — great map sense.";
  if (km <= 1500) return "In the right neighbourhood.";
  if (km <= 3000) return "Right part of the world, at least.";
  return "Way off — the map is bigger than it looks!";
}

export function MapPin({
  visitorId,
  best,
  stamps,
  onExit,
}: {
  visitorId: string;
  best: number | null;
  stamps: Set<string>;
  onExit: () => void;
}) {
  const [round, setRound] = useState(0);
  const targets = useMemo(() => sampleCountries(ROUNDS), [round]);
  const [index, setIndex] = useState(0);
  const [pin, setPin] = useState<Pin | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [earned, setEarned] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);
  const [scale, setScale] = useState(1);
  const [center, setCenter] = useState({ x: 360, y: 180 });
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{
    id: number;
    x: number;
    y: number;
    cx: number;
    cy: number;
    moved: boolean;
    suppressTap: boolean;
  } | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{
    dist: number;
    scale: number;
    anchor: { x: number; y: number };
  } | null>(null);
  // Latest view for the non-passive wheel listener (avoids stale closures).
  const viewRef = useRef({ scale, center });
  viewRef.current = { scale, center };
  const recordedRef = useRef(false);
  const eventIdRef = useRef(newClientEventId());
  const [saveError, setSaveError] = useState("");
  const ownedBeforeRef = useRef<Set<string>>(stamps);
  const queryClient = useQueryClient();
  // 3:00 for 5 pins — zooming and fine-tuning a pin takes time. On expiry
  // the game ends with the rounds completed so far.
  const timer = useCountdownTimer(180 * 1000, !finished, round, () => {
    if (!finished) {
      setFinished(true);
      if (!recordedRef.current && !record.isPending) {
        const done = results.length;
        const avgKm = done
          ? Math.round(results.reduce((s, r) => s + r.km, 0) / done)
          : 0;
        record.mutate({
          score: total,
          detail: `${fmtNumber(total)} pts · avg ${fmtNumber(avgKm)} km off`,
          stampCodes: earned,
        });
      }
    }
  });

  const record = useMutation({
    mutationFn: (args: { score: number; detail: string; stampCodes: string[] }) =>
      api.recordResult({
        token: sessionToken(),
        visitorId,
        mode: "mappin",
        dateKey: utcDateKey(),
        score: args.score,
        total: MAX_SCORE,
        detail: args.detail,
        stampCodes: args.stampCodes,
        clientEventId: eventIdRef.current,
      }),
    onSuccess: () => {
      recordedRef.current = true;
      setSaveError("");
      queryClient.invalidateQueries({ queryKey: ["state"] });
    },
    onError: () =>
      setSaveError("Your result could not be saved — check your connection and retry."),
  });

  const target = targets[index];
  const total = results.reduce((sum, r) => sum + r.points, 0);

  const viewW = 720 / scale;
  const viewH = 360 / scale;
  const clampedCenter = clampCenter(center, scale);
  const viewX = clampedCenter.x - viewW / 2;
  const viewY = clampedCenter.y - viewH / 2;

  /** Map (viewBox) coordinates under a client point, for a given view. */
  function clientToMap(
    clientX: number,
    clientY: number,
    s: number,
    c: { x: number; y: number },
  ): { x: number; y: number } | null {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return null;
    const cc = clampCenter(c, s);
    return {
      x: cc.x - 360 / s + ((clientX - rect.left) / rect.width) * (720 / s),
      y: cc.y - 180 / s + ((clientY - rect.top) / rect.height) * (360 / s),
    };
  }

  function applyView(nextScale: number, nextCenter: { x: number; y: number }) {
    const s = clampScale(nextScale);
    setScale(s);
    setCenter(clampCenter(nextCenter, s));
  }

  function resetView() {
    applyView(MIN_SCALE, { x: 360, y: 180 });
  }

  /** Button zoom: centres on the pin when one is placed, so it never
   *  leaves the screen; otherwise zooms around the current centre. The
   *  pin's coordinates themselves never change. */
  function zoom(factor: number) {
    const next = clampScale(scale * factor);
    if (next === MIN_SCALE) {
      resetView();
    } else if (pin) {
      applyView(next, { x: toX(pin.lng), y: toY(pin.lat) });
    } else {
      applyView(next, center);
    }
  }

  /** Zoom keeping the map point under (clientX, clientY) stationary —
   *  used by pinch and mouse wheel. */
  function zoomAtClientPoint(
    nextScale: number,
    clientX: number,
    clientY: number,
    anchor: { x: number; y: number },
  ) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const s = clampScale(nextScale);
    const fracX = (clientX - rect.left) / rect.width;
    const fracY = (clientY - rect.top) / rect.height;
    applyView(s, {
      x: anchor.x + (0.5 - fracX) * (720 / s),
      y: anchor.y + (0.5 - fracY) * (360 / s),
    });
  }

  // Mouse-wheel zoom on desktop (non-passive so the page does not scroll
  // away while zooming the map).
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { scale: s, center: c } = viewRef.current;
      const anchor = clientToMap(e.clientX, e.clientY, s, c);
      if (!anchor) return;
      const factor = Math.exp(-e.deltaY * 0.0016);
      zoomAtClientPoint(s * factor, e.clientX, e.clientY, anchor);
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  function onPointerDown(e: PointerEvent<SVGSVGElement>) {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // capture is a nicety; dragging still works without it
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()];
      if (a && b) {
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const anchor = clientToMap(mid.x, mid.y, scale, center);
        pinchRef.current = {
          dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
          scale,
          anchor: anchor ?? center,
        };
      }
      if (dragRef.current) dragRef.current.suppressTap = true;
    } else {
      dragRef.current = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        cx: clampedCenter.x,
        cy: clampedCenter.y,
        moved: false,
        suppressTap: false,
      };
    }
  }

  function onPointerMove(e: PointerEvent<SVGSVGElement>) {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const pinch = pinchRef.current;
    if (pinch && pointersRef.current.size >= 2) {
      const [a, b] = [...pointersRef.current.values()];
      if (!a || !b) return;
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      zoomAtClientPoint((pinch.scale * dist) / pinch.dist, mid.x, mid.y, pinch.anchor);
      return;
    }

    const drag = dragRef.current;
    const rect = svgRef.current?.getBoundingClientRect();
    if (!drag || drag.id !== e.pointerId || !rect) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
    if (drag.moved && scale > MIN_SCALE) {
      setCenter(
        clampCenter(
          {
            x: drag.cx - (dx / rect.width) * viewW,
            y: drag.cy - (dy / rect.height) * viewH,
          },
          scale,
        ),
      );
    }
  }

  function endPointer(e: PointerEvent<SVGSVGElement>, cancelled: boolean) {
    const wasPinching = pinchRef.current !== null;
    pointersRef.current.delete(e.pointerId);
    if (wasPinching && pointersRef.current.size < 2) {
      pinchRef.current = null;
      // The remaining finger must not turn into a tap or a pan jump:
      // restart its drag from where it is now, with taps suppressed.
      const remaining = [...pointersRef.current.entries()][0];
      dragRef.current = remaining
        ? {
            id: remaining[0],
            x: remaining[1].x,
            y: remaining[1].y,
            cx: clampedCenter.x,
            cy: clampedCenter.y,
            moved: true,
            suppressTap: true,
          }
        : null;
      return;
    }
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    dragRef.current = null;
    if (cancelled || drag.moved || drag.suppressTap || result) return;
    const pos = clientToMap(e.clientX, e.clientY, scale, center);
    if (!pos) return;
    setPin({
      lat: Math.min(85, Math.max(-60, toLat(pos.y))),
      lng: Math.min(180, Math.max(-180, toLng(pos.x))),
    });
  }

  function onMapKeyDown(e: KeyboardEvent<SVGSVGElement>) {
    if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      zoom(ZOOM_STEP);
      return;
    }
    if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      zoom(1 / ZOOM_STEP);
      return;
    }
    if (e.key === "0") {
      e.preventDefault();
      resetView();
      return;
    }
    if (result) return;
    // Finer steps the deeper the zoom, for precise pin placement.
    const step = (e.shiftKey ? 6 : 2) / scale;
    const current = pin ?? { lat: 20, lng: 0 };
    let next: Pin | null = null;
    if (e.key === "ArrowLeft") next = { ...current, lng: current.lng - step };
    if (e.key === "ArrowRight") next = { ...current, lng: current.lng + step };
    if (e.key === "ArrowUp") next = { ...current, lat: current.lat + step };
    if (e.key === "ArrowDown") next = { ...current, lat: current.lat - step };
    if (next) {
      e.preventDefault();
      const placed = {
        lat: Math.min(85, Math.max(-60, next.lat)),
        lng: Math.min(180, Math.max(-180, next.lng)),
      };
      setPin(placed);
      // Keep the pin on screen while nudging it at deep zoom.
      const px = toX(placed.lng);
      const py = toY(placed.lat);
      if (px < viewX || px > viewX + viewW || py < viewY || py > viewY + viewH) {
        applyView(scale, { x: px, y: py });
      }
    }
  }

  function lockIn() {
    if (!pin || !target || result) return;
    const km = haversineKmFrom(pin.lat, pin.lng, target);
    const points = pinPoints(km);
    setResult({ km, points });
    setResults((r) => [...r, { km, points }]);
    if (km <= STAMP_KM) setEarned((e) => [...e, target.code3]);
    // Frame both the pin and the true location, zooming in when they are
    // close so a near miss is easy to see.
    const pinX = toX(pin.lng);
    const pinY = toY(pin.lat);
    const targetX = toX(target.lng);
    const targetY = toY(target.lat);
    const needW = Math.max(Math.abs(pinX - targetX) * 1.5, 110);
    const needH = Math.max(Math.abs(pinY - targetY) * 1.5, 70);
    const frameScale = Math.min(6, 720 / needW, 360 / needH);
    applyView(frameScale, {
      x: (pinX + targetX) / 2,
      y: (pinY + targetY) / 2,
    });
  }

  function next() {
    if (index + 1 >= ROUNDS) {
      setFinished(true);
      if (!recordedRef.current && !record.isPending) {
        const avgKm = Math.round(results.reduce((s, r) => s + r.km, 0) / ROUNDS);
        record.mutate({
          score: total,
          detail: `${fmtNumber(total)} pts · avg ${fmtNumber(avgKm)} km off`,
          stampCodes: earned,
        });
      }
    } else {
      setIndex(index + 1);
      setPin(null);
      setResult(null);
      resetView();
    }
  }

  function restart() {
    recordedRef.current = false;
    eventIdRef.current = newClientEventId();
    setSaveError("");
    ownedBeforeRef.current = stamps;
    setRound((r) => r + 1);
    setIndex(0);
    setPin(null);
    setResult(null);
    setResults([]);
    setEarned([]);
    setFinished(false);
    resetView();
  }

  if (finished) {
    const rank = rankFor(total, MAX_SCORE);
    const avgKm = results.length
      ? Math.round(results.reduce((s, r) => s + r.km, 0) / results.length)
      : 0;
    const isBest = best === null || total > best;
    return (
      <div className="mx-auto w-full max-w-2xl">
        <div className="gq-pop rounded-[var(--radius)] bg-[var(--surface)] px-6 py-8 text-center ring-1 ring-[var(--border)]">
          <Trophy size={44} className="mx-auto text-[var(--accent)]" aria-hidden />
          <h1 className="mt-3 text-3xl font-black text-[var(--text)]">
            World Map Pin: {fmtNumber(total)}/{fmtNumber(MAX_SCORE)}
          </h1>
          <p className="mt-1 font-semibold text-[var(--dim)]">
            Rank <span className="text-xl font-black text-[var(--accent)]">{rank}</span>
            {" · "}average {fmtNumber(avgKm)} km off
            {isBest
              ? " · new personal best!"
              : best !== null
                ? ` · personal best ${fmtNumber(best)}`
                : ""}
          </p>
          <p className="mt-3 flex justify-center">
            <GameTimer
              remainingMs={timer.remainingMs}
              label={timer.expired ? "Time's up" : "Time left"}
            />
          </p>
          <ul className="mx-auto mt-5 max-w-md space-y-1.5 text-left">
            {targets.map((c, i) => (
              <li
                key={c.code3}
                className="flex items-center gap-2.5 rounded-[var(--radius)] bg-[var(--surface-alt)] px-3.5 py-2 font-semibold text-[var(--text)] ring-1 ring-[var(--border)]"
              >
                <FlagImg country={c} decorative className="h-5 w-8 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                <span className="text-sm text-[var(--dim)]">
                  {fmtNumber(results[i]?.km ?? 0)} km
                </span>
                <span className="font-black text-[var(--teal)]">
                  {fmtNumber(results[i]?.points ?? 0)} pts
                </span>
              </li>
            ))}
          </ul>
          <div className="mx-auto mt-5 max-w-md text-left">
            <StampNotice earnedCodes={earned} ownedBefore={ownedBeforeRef.current} />
          </div>
          <SaveNotice
            error={saveError}
            saving={record.isPending}
            onRetry={() =>
              record.mutate({
                score: total,
                detail: `${fmtNumber(total)} pts · avg ${fmtNumber(avgKm)} km off`,
                stampCodes: earned,
              })
            }
          />
          <div className="mt-6 flex justify-center">
            <ShareButtons
              text={`GeoQuest World Map Pin: I scored ${fmtNumber(total)}/${fmtNumber(MAX_SCORE)} (rank ${rank}), averaging ${fmtNumber(avgKm)} km from each country. Can you pin them closer?`}
              card={{
                title: "World Map Pin",
                headline: `${fmtNumber(total)} pts`,
                subheadline: "Five countries. Five pins. No labels.",
                stats: [
                  { label: "Rank", value: rank },
                  { label: "Average miss", value: `${fmtNumber(avgKm)} km` },
                  { label: "Rounds", value: "5" },
                ],
                visual: { kind: "world" },
                cta: "Pin them closer than me",
              }}
            />
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={restart}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 font-black text-[var(--on-accent)] transition hover:brightness-110"
            >
              <RotateCcw size={18} aria-hidden /> Play again
            </button>
            <button
              type="button"
              onClick={onExit}
              className="rounded-full bg-[var(--surface-alt)] px-6 py-3 font-black text-[var(--text)] ring-1 ring-[var(--border)] transition hover:brightness-105"
            >
              All game modes
            </button>
          </div>
        </div>
        <div className="mt-6">
          <AdSlot />
        </div>
      </div>
    );
  }

  if (!target) return null;
  const markerR = 9 / scale;

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-[var(--text)]">
            World Map Pin
          </h1>
          <p className="text-[var(--dim)]">
            Tap the map where you think the country is. Closer pin, more points. 5 pins in 3:00.
          </p>
        </div>
        <span className="flex shrink-0 flex-wrap justify-end gap-2">
          <GameTimer remainingMs={timer.remainingMs} />
          <span className="rounded-full bg-[var(--surface)] px-3 py-1.5 font-bold whitespace-nowrap text-[var(--text)] ring-1 ring-[var(--border)]">
            {fmtNumber(total)} pts
          </span>
        </span>
      </div>

      <div
        className="mt-4 flex gap-1.5"
        aria-label={`Round ${index + 1} of ${ROUNDS}`}
      >
        {targets.map((_, i) => (
          <span
            key={i}
            className={`h-2 flex-1 rounded-full ${
              i < index
                ? "bg-[var(--teal)]"
                : i === index
                  ? "bg-[var(--accent)]"
                  : "bg-[var(--border)]"
            }`}
          />
        ))}
      </div>
      <p className="mt-2 text-sm font-bold text-[var(--dim)]">
        Round {index + 1} of {ROUNDS}
        {best !== null ? ` · personal best ${fmtNumber(best)} pts` : ""}
      </p>

      <div className="mt-4 rounded-[var(--radius)] bg-[var(--surface)] px-4 py-4 ring-1 ring-[var(--border)] sm:px-5">
        <h2 className="flex items-center justify-center gap-2.5 text-center text-xl font-black text-[var(--text)] sm:text-2xl">
          <FlagImg country={target} decorative className="h-7 w-11 shrink-0 shadow" />
          Where is {target.name}?
        </h2>

        <div className="relative mt-4 overflow-hidden rounded-[var(--radius)] bg-[#0b2a4a]">
          <svg
            ref={svgRef}
            viewBox={`${viewX} ${viewY} ${viewW} ${viewH}`}
            className={`block aspect-[2/1] w-full touch-none select-none ${
              scale > MIN_SCALE ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair"
            }`}
            role="application"
            tabIndex={0}
            aria-label={`World map, zoomed ${scale.toFixed(1)} times. Tap to place your pin for ${target.name}. Pinch or use the zoom buttons to zoom in up to ${MAX_SCALE} times, drag to pan, or focus the map and use the arrow keys to move the pin, plus and minus to zoom, and 0 to reset the view.`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={(e) => endPointer(e, false)}
            onPointerCancel={(e) => endPointer(e, true)}
            onKeyDown={onMapKeyDown}
          >
            {Array.from({ length: 23 }, (_, i) => (
              <line
                key={`v${i}`}
                x1={(i + 1) * 30}
                y1={0}
                x2={(i + 1) * 30}
                y2={360}
                stroke="#ffffff"
                strokeOpacity={(i + 1) % 2 === 0 ? 0.09 : 0.04}
                strokeWidth={1 / scale}
              />
            ))}
            {Array.from({ length: 11 }, (_, i) => (
              <line
                key={`h${i}`}
                x1={0}
                y1={(i + 1) * 30}
                x2={720}
                y2={(i + 1) * 30}
                stroke="#ffffff"
                strokeOpacity={(i + 1) % 2 === 0 ? 0.09 : 0.04}
                strokeWidth={1 / scale}
              />
            ))}
            <path d={WORLD_PATH} fill="#2bc4c4" fillOpacity={0.85} />
            {pin && result && (
              <line
                x1={toX(pin.lng)}
                y1={toY(pin.lat)}
                x2={toX(target.lng)}
                y2={toY(target.lat)}
                stroke="#ffffff"
                strokeWidth={2 / scale}
                strokeDasharray={`${6 / scale} ${5 / scale}`}
              />
            )}
            {result && (
              <g>
                <circle
                  cx={toX(target.lng)}
                  cy={toY(target.lat)}
                  r={markerR * 1.7}
                  fill="none"
                  stroke="#35c67e"
                  strokeWidth={2.5 / scale}
                />
                <circle cx={toX(target.lng)} cy={toY(target.lat)} r={markerR * 0.55} fill="#35c67e" />
              </g>
            )}
            {pin && (
              <g>
                <line
                  x1={toX(pin.lng) - markerR * 1.9}
                  y1={toY(pin.lat)}
                  x2={toX(pin.lng) + markerR * 1.9}
                  y2={toY(pin.lat)}
                  stroke="#ffffff"
                  strokeOpacity={0.75}
                  strokeWidth={1.2 / scale}
                />
                <line
                  x1={toX(pin.lng)}
                  y1={toY(pin.lat) - markerR * 1.9}
                  x2={toX(pin.lng)}
                  y2={toY(pin.lat) + markerR * 1.9}
                  stroke="#ffffff"
                  strokeOpacity={0.75}
                  strokeWidth={1.2 / scale}
                />
                <circle cx={toX(pin.lng)} cy={toY(pin.lat)} r={markerR} fill="#ff7a1a" stroke="#ffffff" strokeWidth={2.5 / scale} />
                <circle cx={toX(pin.lng)} cy={toY(pin.lat)} r={markerR * 0.35} fill="#ffffff" />
              </g>
            )}
          </svg>
          <span
            className="absolute top-2 left-2 rounded-full bg-[#0b2a4a]/75 px-2.5 py-1 text-xs font-black text-white"
            aria-label={`Map zoom ${scale.toFixed(1)} times`}
          >
            Zoom {scale.toFixed(1)}×
          </span>
          <div className="absolute right-2 bottom-2 flex gap-1.5">
            <button
              type="button"
              aria-label="Reset map view"
              disabled={scale <= MIN_SCALE}
              onClick={resetView}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90 font-black text-[#0b2a4a] shadow transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Maximize size={19} aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Zoom map out"
              disabled={scale <= MIN_SCALE}
              onClick={() => zoom(1 / ZOOM_STEP)}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90 font-black text-[#0b2a4a] shadow transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Minus size={20} aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Zoom map in"
              disabled={scale >= MAX_SCALE}
              onClick={() => zoom(ZOOM_STEP)}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90 font-black text-[#0b2a4a] shadow transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus size={20} aria-hidden />
            </button>
          </div>
        </div>

        {result ? (
          <div className="gq-rise mt-4">
            <p role="status" className="text-center font-bold text-[var(--text)]">
              <span className="text-[var(--teal)]">{verdict(result.km)}</span>{" "}
              Your pin was {fmtNumber(result.km)} km from {target.name} —{" "}
              <span className="font-black text-[var(--accent)]">
                +{fmtNumber(result.points)} pts
              </span>
              {result.km <= STAMP_KM ? " and a passport stamp!" : "."}
            </p>
            <button
              type="button"
              onClick={next}
              className="mt-4 w-full rounded-full bg-[var(--accent)] py-3.5 font-black text-[var(--on-accent)] transition hover:brightness-110"
            >
              {index + 1 >= ROUNDS ? "See my result" : "Next country"}
            </button>
          </div>
        ) : (
          <div className="mt-4">
            <p className="text-center text-sm font-semibold text-[var(--dim)]" role="status">
              {pin
                ? `Pin at ${fmtCoord(pin.lat, pin.lng)} — tap to move it, pinch or tap + to zoom in (up to ${MAX_SCALE}×) and drag to pan while you fine-tune, then lock it in.`
                : `Tap the map to drop your pin. Pinch or tap + to zoom in up to ${MAX_SCALE}× for small countries, and drag to pan.`}
            </p>
            <button
              type="button"
              disabled={!pin}
              onClick={lockIn}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] py-3.5 font-black text-[var(--on-accent)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <MapPinIcon size={19} aria-hidden /> Lock in pin
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
