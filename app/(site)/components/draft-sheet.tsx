"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

// three.js is the heaviest thing on the page. Importing it lazily means the
// chunk loads when WebGLSurface mounts the sheet near the viewport, not with
// the rest of the landing page.
const PaperCrumple = dynamic(() => import("@/components/PaperCrumple"), {
  ssr: false,
});
import { WebGLSurface } from "@/components/webgl-surface";

const W = 260;
const H = 325;
/** Texture resolution multiplier — sharp once the sheet is lit and folded. */
const RES = 2;
const PAPER = "#f4f0e8";
/** Glyph size. Larger glyphs mean fewer cells, so each scroll step types
 *  less and the page fills at a readable pace. */
const FONT_PX = 14;
const RULE = 19;
/** The greeting is a serif heading on its own line above the ruled body. */
const HEADING_PX = 24;
const HEADING_Y = 46;
const BODY_TOP = HEADING_Y + 30;
const LEFT = 44;
const TEXT_W = W - LEFT - 12;

const GREETING = "Hi, this is Yuvraaj";
const INK = "#16181d";
/** What the rest of the page gets "written" in: code-ish noise, in blues. */
const GLYPHS = "=+xX0S8#@{}[]<>/\\|;:*%&$abcdefghijklmnopqrstuvwxyz";
const BLUES = ["#1e3fd8", "#3b82f6", "#2563eb"];
/** Cells at the typing head that are still scrambling. */
const HEAD = 6;

/**
 * Scroll choreography, by where the sheet's centre sits as a fraction of
 * viewport height: it starts typing at FROM and is fully balled up at TO.
 * The first TYPE_END of that span types the page; the crumple takes the rest.
 */
const FROM = 0.92;
const TO = 0.18;
const TYPE_END = 0.55;
const CRUMPLE_START = 0.62;

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

type Cell = {
  x: number;
  y: number;
  ch: string;
  ink: string;
  greeting: boolean;
  font: string;
  size: number;
};

/**
 * A sheet of ruled paper as a live canvas. The ruling is drawn once; `paint(n)`
 * types the first `n` cells — the greeting in black, then blue ASCII running
 * on from the same line until every rule on the page is full.
 */
const createSheet = () => {
  const make = () => {
    const c = document.createElement("canvas");
    c.width = W * RES;
    c.height = H * RES;
    const ctx = c.getContext("2d")!;
    ctx.scale(RES, RES);
    return { c, ctx };
  };
  const base = make();
  const live = make();
  const ctx = base.ctx;

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(59,130,246,0.14)";
  ctx.lineWidth = 0.5;
  for (let y = BODY_TOP + 3; y < H - 6; y += RULE) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(227,68,39,0.35)";
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.lineTo(34, H);
  ctx.stroke();

  const font = `500 ${FONT_PX}px "Geist Mono", ui-monospace, monospace`;
  live.ctx.font = font;
  const charW = live.ctx.measureText("0").width || FONT_PX * 0.6;
  const perRow = Math.floor(TEXT_W / charW);

  // The heading, typed a letter at a time like the rest. Proportional type,
  // so each letter sits at the measured width of what precedes it, and the
  // size steps down if the line would overrun the page.
  let headingPx = HEADING_PX;
  const headingFont = (px: number) => `700 ${px}px "Source Serif 4", Georgia, serif`;
  live.ctx.font = headingFont(headingPx);
  const fullWidth = live.ctx.measureText(GREETING).width;
  if (fullWidth > TEXT_W) {
    headingPx = Math.floor((headingPx * TEXT_W) / fullWidth);
    live.ctx.font = headingFont(headingPx);
  }
  const cells: Cell[] = [];
  for (let k = 0; k < GREETING.length; k++) {
    if (GREETING[k] === " ") continue;
    cells.push({
      x: LEFT + live.ctx.measureText(GREETING.slice(0, k)).width,
      y: HEADING_Y,
      ch: GREETING[k],
      ink: INK,
      greeting: true,
      font: headingFont(headingPx),
      size: headingPx,
    });
  }

  // Then every rule below, edge to edge, in ASCII — with the odd word space
  // so it reads as writing rather than a grid.
  let i = 0;
  for (let ly = BODY_TOP; ly < H - 6; ly += RULE) {
    for (let col = 0; col < perRow; col++, i++) {
      if (hash(i + 0.5) < 0.12) continue;
      cells.push({
        x: LEFT + col * charW,
        y: ly,
        ch: GLYPHS[Math.floor(hash(i) * GLYPHS.length)],
        ink: BLUES[Math.floor(hash(i + 9.1) * BLUES.length)],
        greeting: false,
        font,
        size: FONT_PX,
      });
    }
  }

  let typed = -1;
  const paint = (n: number) => {
    if (n === typed) return false;
    typed = n;
    const out = live.ctx;
    out.drawImage(base.c, 0, 0, W, H);
    for (let k = 0; k < n; k++) {
      const cell = cells[k];
      const scrambling = !cell.greeting && k >= n - HEAD;
      out.font = cell.font;
      out.globalAlpha = cell.greeting ? 1 : scrambling ? 0.55 : 0.9;
      out.fillStyle = cell.ink;
      out.fillText(
        scrambling ? GLYPHS[Math.floor(Math.random() * GLYPHS.length)] : cell.ch,
        cell.x,
        cell.y,
      );
    }
    // Block cursor at the head while there is still page left to write.
    if (n > 0 && n < cells.length) {
      const head = cells[n];
      out.globalAlpha = 0.85;
      out.fillStyle = head.greeting ? INK : "#3b82f6";
      out.fillRect(head.x, head.y - head.size * 0.8, head.size * 0.5, head.size);
    }
    out.globalAlpha = 1;
    return true;
  };

  // Static stand-in (reduced motion / pre-mount): the finished page.
  paint(cells.length);
  const still = live.c.toDataURL("image/png");
  paint(0);

  return { canvas: live.c, cells: cells.length, paint, still };
};

/**
 * A sheet of paper that writes itself as you scroll — "Hi, this is Yuvraaj",
 * then blue ASCII until the page is full — and then crumples. Scroll back up
 * and it opens again, creases and all, and un-writes.
 * Client-only (mounted through `next/dynamic` with `ssr: false`), so the
 * lazy initialiser can use the canvas API.
 */
export const DraftSheet = () => {
  const [sheet] = useState(createSheet);
  const [state, setState] = useState({ version: 0, crumple: 0 });
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    let raf = 0;
    let version = 0;
    const measure = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const centre = (r.top + r.height / 2) / window.innerHeight;
      const p = Math.min(1, Math.max(0, (FROM - centre) / (FROM - TO)));
      const typing = Math.min(1, p / TYPE_END);
      const crumple = Math.min(1, Math.max(0, (p - CRUMPLE_START) / (1 - CRUMPLE_START)));
      // Paint before the state update, so the texture re-upload that
      // `version` triggers picks up this frame's text.
      if (sheet.paint(Math.round(typing * sheet.cells))) version++;
      setState((s) =>
        s.version === version && s.crumple === crumple ? s : { version, crumple },
      );
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [sheet]);

  return (
    <figure ref={ref} className="flex flex-col items-center">
      <WebGLSurface
        className="relative h-[420px] w-full"
        fallback={
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={sheet.still}
            alt=""
            width={W}
            height={H}
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-3 shadow-2xl"
          />
        }
      >
        <PaperCrumple
          src={sheet.still}
          textureCanvas={sheet.canvas}
          textureVersion={state.version}
          alt="A sheet of paper reading “Hi, this is Yuvraaj”"
          width={W}
          height={H}
          sceneHeight={420}
          // Scroll drives it (a local patch to the vendored component), so
          // input is off — and the hit target's `touch-action: none` must not
          // swallow the very swipe that scrolls the page.
          progress={state.crumple}
          disabled
          crumpleAmount={0.9}
          paperColor={PAPER}
          rotation={-3}
          shadowOpacity={0.35}
          lightAngle={-40}
          className="size-full [&_button]:pointer-events-none"
        />
      </WebGLSurface>
    </figure>
  );
};
