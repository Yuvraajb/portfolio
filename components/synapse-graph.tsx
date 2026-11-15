"use client";

import { useEffect, useMemo, useRef, useState } from "react";
// Not `layout.ts`: anything under app/ with that name is claimed by the App
// Router as a route layout, and the build fails on the mismatch.
import { adjacencyOf, layoutGraph } from "@/app/lib/graph/force-layout";
import type { Graph, GraphNodeKind } from "@/app/lib/graph/types";
import { usePrefersReducedMotion } from "@/app/utils/use-reduced-motion";

/**
 * The work graph, rendered as a rotating 3D synapse field.
 *
 * Canvas 2D with the perspective maths done by hand, rather than three.js.
 * The scene is a few dozen points, some lines and a bloom — all of which a
 * 2D context does well — and the entire file is smaller than the gzipped
 * cost of importing a WebGL scene graph to draw dots. It also means the
 * depth cue, the glow and the pulse trails are the same three numbers
 * everywhere, so the whole thing stays coherent.
 *
 * Three things carry the "synapse" read, in order of how much they matter:
 *
 *  1. Depth. Every node and edge is projected through a real perspective
 *     divide, so near nodes are larger, brighter and move further per frame
 *     than far ones. This is what separates it from a flat node diagram with
 *     a rotation applied.
 *  2. Signals. Pulses travel along edges continuously, biased toward whatever
 *     is focused — the graph looks like it is firing, not merely spinning.
 *  3. Additive light. Glows composite with `lighter`, so overlapping nodes
 *     bloom into each other the way light does. Labels are the only thing
 *     drawn normally, because text has to stay legible rather than pretty.
 *
 * Layout comes pre-settled from lib/graph/force-layout — see the note there
 * on why the simulation deliberately isn't live.
 */

/**
 * Domain tints, all drawn from the hero's blue→cyan ramp. Exported as hex
 * for the DOM chrome around the canvas (legend, focus card) so the legend
 * can never disagree with what the graph actually drew.
 */
export const TINT_HEX = ["#7dd3fc", "#a5d8ff", "#60a5fa", "#3b82f6"];

const TINTS = TINT_HEX.map(
  (hex): [number, number, number] => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ],
);

/** Core radius in CSS px at unit depth. */
const SIZE: Record<GraphNodeKind, number> = { domain: 6.5, project: 4, tech: 2.2 };
/** Glow radius as a multiple of the core. */
const BLOOM = 7.5;
/** Camera distance in unit-sphere lengths. Smaller = more dramatic depth. */
const CAM = 2.4;
/** Pulses in flight. Enough to read as constant traffic, few enough to stay
 *  legible as individual signals. */
const PULSES = 14;

const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

type Pulse = { edge: number; t: number; speed: number };
type Controls = { start: () => void; stop: () => void; once: () => void };

/** One pre-rendered glow per tint, so no frame ever builds a gradient. */
const makeSprites = (dpr: number) => {
  const r = Math.round(64 * dpr);
  return TINTS.map(([red, green, blue]) => {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = r * 2;
    const ctx = sprite.getContext("2d");
    if (!ctx) return sprite;
    const grad = ctx.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, `rgba(255,255,255,0.95)`);
    grad.addColorStop(0.12, `rgba(${red},${green},${blue},0.75)`);
    grad.addColorStop(0.38, `rgba(${red},${green},${blue},0.2)`);
    grad.addColorStop(1, `rgba(${red},${green},${blue},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, r * 2, r * 2);
    return sprite;
  });
};

export const SynapseGraph = ({
  graph,
  className = "",
}: {
  graph: Graph;
  className?: string;
}) => {
  const reduced = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);

  // Settling the layout is ~20ms of blocking work, so it waits until the
  // section is nearly on screen — on the hydration path it would show up as
  // Total Blocking Time for a visual nobody has scrolled to yet, and the
  // observer's rootMargin is the lead time. `ready` then latches, so
  // scrolling back and forth doesn't re-settle the layout, rebuild the
  // sprites, or snap the camera back to its opening angle.
  const positions = useMemo(
    () => (ready ? layoutGraph(graph) : null),
    [graph, ready],
  );
  const adjacency = useMemo(() => adjacencyOf(graph), [graph]);
  const edges = useMemo(() => {
    const index = new Map(graph.nodes.map((node, i) => [node.id, i]));
    return graph.edges
      .map(({ a, b }) => ({ a: index.get(a), b: index.get(b) }))
      .filter(
        (edge): edge is { a: number; b: number } =>
          edge.a !== undefined && edge.b !== undefined,
      );
  }, [graph]);

  // Selection wins over hover: once you pin a node, sweeping the pointer
  // across the field shouldn't steal it back.
  const focusId = selected ?? hovered;
  const focus = focusId ? graph.nodes.find((n) => n.id === focusId) : undefined;
  const pinned = focus !== undefined && focus.id === selected;

  // Live values the render loop reads without re-subscribing. Keeping focus in
  // a ref as well as in state is what lets the loop stay mounted for the life
  // of the section instead of being torn down on every hover.
  const focusRef = useRef<string | null>(null);
  const pointer = useRef<{ x: number; y: number; inside: boolean }>({
    x: 0,
    y: 0,
    inside: false,
  });
  /** Loop handles, published by the render effect. Visibility and
   *  reduced-motion repaints drive the loop through these rather than by
   *  re-running the effect, which would rebuild the sprites and snap the
   *  camera back to its starting angle every time you scrolled past. */
  const controls = useRef<Controls | undefined>(undefined);
  /** Set when a drag actually moved, so releasing a spin isn't also a click. */
  const dragged = useRef(false);

  // Declared before the repaint effects below so they see the new focus.
  useEffect(() => {
    focusRef.current = focusId ?? null;
  }, [focusId]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        setVisible(entry.isIntersecting);
        if (entry.isIntersecting) setReady(true);
      },
      { rootMargin: "120px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || reduced === null || !positions) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const nodes = graph.nodes;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const sprites = makeSprites(dpr);

    let width = 0;
    let height = 0;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(() => {
      resize();
      // Setting canvas.width wipes the backing store, and the observer always
      // delivers once on observe(). With the loop running that costs a frame;
      // under reduced motion there is no next frame, so the one static render
      // has to be reissued or the section is simply blank.
      if (reduced) once();
    });
    ro.observe(canvas);

    // Camera. `spin` advances on its own; the drag deltas ride on top of it.
    let spin = 0.6;
    let yaw = 0;
    let pitch = -0.12;
    let yawVel = 0;
    let pitchVel = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const pulses: Pulse[] = [];
    const seedPulse = (pulse: Pulse) => {
      // Signals prefer the focused node's edges, so focusing something makes
      // it visibly light up its neighbourhood rather than just un-dimming.
      const id = focusRef.current;
      let pool = edges;
      if (id) {
        const near = edges.filter(
          (e) => nodes[e.a].id === id || nodes[e.b].id === id,
        );
        if (near.length > 0 && Math.random() < 0.75) pool = near;
      }
      pulse.edge = edges.indexOf(pool[(Math.random() * pool.length) | 0]);
      pulse.t = 0;
      pulse.speed = 0.00022 + Math.random() * 0.0004;
    };
    for (let i = 0; i < PULSES; i++) {
      const pulse: Pulse = { edge: 0, t: 0, speed: 0 };
      seedPulse(pulse);
      // Stagger the first wave, or every signal departs on frame one.
      pulse.t = Math.random();
      pulses.push(pulse);
    }

    // Per-node wobble phase — a shared phase would make the whole graph
    // breathe in unison, which reads as a camera bob rather than as life.
    const phase = nodes.map((_, i) => i * 2.399963);

    const sx = new Float32Array(nodes.length);
    const sy = new Float32Array(nodes.length);
    const sk = new Float32Array(nodes.length);
    const order = nodes.map((_, i) => i);

    let raf = 0;
    let last = 0;

    const frame = (now: number) => {
      const dt = last === 0 ? 16 : Math.min(48, now - last);
      last = now;

      if (!reduced) {
        if (!dragging) {
          spin += dt * 0.00009;
          yawVel *= 0.93;
          pitchVel *= 0.93;
          yaw += yawVel;
          pitch += pitchVel;
          // Ease the tilt back toward level once the throw has died out.
          pitch += (-0.12 - pitch) * 0.01;
        }
      }
      pitch = Math.max(-0.75, Math.min(0.75, pitch));

      // Height-led: the box is far wider than it is tall on desktop, and
      // scaling off the short side left the graph floating in the middle of
      // it. 0.47 is the point at which the outermost node at full perspective
      // still clears the top and bottom edges.
      const scale = Math.min(width * 0.45, height * 0.47);
      const cx = width / 2;
      const cy = height / 2;
      const cosY = Math.cos(spin + yaw);
      const sinY = Math.sin(spin + yaw);
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);

      /** Unit-space point → screen, returning the perspective factor. */
      const project = (x: number, y: number, z: number) => {
        const rx = x * cosY + z * sinY;
        const rz = z * cosY - x * sinY;
        const ry = y * cosP - rz * sinP;
        const rz2 = rz * cosP + y * sinP;
        const k = CAM / Math.max(0.35, CAM - rz2);
        return { x: cx + rx * k * scale, y: cy + ry * k * scale, k };
      };

      const wobble = reduced ? 0 : 0.016;
      for (let i = 0; i < nodes.length; i++) {
        const p = positions[i];
        const w = wobble * (nodes[i].kind === "domain" ? 0.35 : 1);
        const t = now * 0.00032;
        const out = project(
          p.x + Math.sin(t + phase[i]) * w,
          p.y + Math.cos(t * 1.17 + phase[i]) * w,
          p.z + Math.sin(t * 0.83 + phase[i] * 1.7) * w,
        );
        sx[i] = out.x;
        sy[i] = out.y;
        sk[i] = out.k;
      }

      // Hit test against this frame's screen positions, so what you click is
      // exactly what you see — no stale copy of the layout to disagree with.
      if (pointer.current.inside && !dragging) {
        let best = -1;
        let bestScore = Infinity;
        for (let i = 0; i < nodes.length; i++) {
          const dx = sx[i] - pointer.current.x;
          const dy = sy[i] - pointer.current.y;
          const reach = SIZE[nodes[i].kind] * sk[i] + 14;
          const dist = Math.hypot(dx, dy);
          if (dist > reach) continue;
          // Nearer to the camera wins a tie, like a real pick.
          const score = dist - sk[i] * 6;
          if (score < bestScore) {
            bestScore = score;
            best = i;
          }
        }
        const id = best === -1 ? null : nodes[best].id;
        setHovered((prev) => (prev === id ? prev : id));
      }

      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = "lighter";

      const id = focusRef.current;
      const near = id ? adjacency.get(id) : undefined;
      const lit = (nodeId: string) =>
        !id ? 1 : nodeId === id ? 1 : near?.has(nodeId) ? 0.9 : 0.12;

      // Edges, back to front. The control point is the 3D midpoint pushed
      // away from the origin, so every link bows outward in space — a flat
      // bow would unbend as the camera came round to the side.
      for (let e = 0; e < edges.length; e++) {
        const { a, b } = edges[e];
        const strength = Math.min(lit(nodes[a].id), lit(nodes[b].id));
        const depth = (sk[a] + sk[b]) / 2;
        const alpha = strength * 0.09 * depth * (strength > 0.5 ? 2.4 : 1);
        if (alpha < 0.004) continue;
        const ctrl = bow(positions[a], positions[b]);
        const c = project(ctrl.x, ctrl.y, ctrl.z);
        const [r, g, bl] = TINTS[nodes[b].cluster % TINTS.length];
        ctx.strokeStyle = `rgba(${r},${g},${bl},${alpha})`;
        ctx.lineWidth = Math.max(0.4, depth * (strength > 0.5 ? 1.1 : 0.7));
        ctx.beginPath();
        ctx.moveTo(sx[a], sy[a]);
        ctx.quadraticCurveTo(c.x, c.y, sx[b], sy[b]);
        ctx.stroke();
      }

      // Signals
      if (!reduced) {
        for (const pulse of pulses) {
          pulse.t += pulse.speed * dt;
          if (pulse.t >= 1) seedPulse(pulse);
          const edge = edges[pulse.edge];
          if (!edge) continue;
          const strength = Math.min(lit(nodes[edge.a].id), lit(nodes[edge.b].id));
          if (strength < 0.3) continue;
          const ctrl = bow(positions[edge.a], positions[edge.b]);
          const [r, g, bl] = TINTS[nodes[edge.b].cluster % TINTS.length];
          // Four samples behind the head make the trail; drawing a stroked
          // path instead would lose the per-sample perspective scaling.
          for (let s = 0; s < 4; s++) {
            const t = pulse.t - s * 0.05;
            if (t < 0) break;
            const point = bezier(positions[edge.a], ctrl, positions[edge.b], t);
            const out = project(point.x, point.y, point.z);
            const fade = (1 - s / 4) * strength;
            // Ease in and out at the synapse, so signals arrive rather than
            // vanishing mid-flight.
            const ends = Math.sin(Math.min(1, t) * Math.PI);
            const radius = (2.6 - s * 0.45) * out.k * ends;
            if (radius <= 0) continue;
            ctx.fillStyle = `rgba(${r},${g},${bl},${0.9 * fade * ends})`;
            ctx.beginPath();
            ctx.arc(out.x, out.y, radius, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Nodes, far to near, so near bloom lands on top of far bloom.
      order.sort((i, j) => sk[i] - sk[j]);
      for (const i of order) {
        const node = nodes[i];
        const strength = lit(node.id);
        const core = SIZE[node.kind] * sk[i];
        const sprite = sprites[node.cluster % sprites.length];
        const bloom = core * BLOOM * (node.id === id ? 1.35 : 1);
        ctx.globalAlpha = Math.min(1, strength * 0.5 * sk[i]);
        ctx.drawImage(sprite, sx[i] - bloom, sy[i] - bloom, bloom * 2, bloom * 2);

        ctx.globalAlpha = strength;
        const [r, g, bl] = TINTS[node.cluster % TINTS.length];
        ctx.fillStyle =
          node.kind === "tech" ? `rgba(${r},${g},${bl},0.95)` : "rgba(248,252,255,0.96)";
        ctx.beginPath();
        ctx.arc(sx[i], sy[i], core, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Labels last and composited normally — text has to stay readable, and
      // additive text on top of a bloom turns to mush.
      ctx.globalCompositeOperation = "source-over";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.shadowColor = "rgba(0,0,0,0.9)";
      ctx.shadowBlur = 6;

      // Labels are placed greedily by importance and any that would collide
      // with one already down is dropped. Without this the middle of the
      // graph — which is exactly where the domains are — turns into stacked
      // text as the camera brings clusters in front of each other, and *all*
      // of it becomes unreadable rather than just the least important line.
      const taken: number[][] = [];
      const candidates = order
        .map((i) => {
          const node = nodes[i];
          const focused = node.id === id || Boolean(near?.has(node.id));
          const show =
            node.kind === "domain" ||
            focused ||
            (node.kind === "project" && sk[i] > 1.06);
          if (!show) return null;
          // Domains outrank everything, then whatever is focused, then
          // projects by how close to camera they are.
          const rank =
            node.kind === "domain" ? 1000 : focused ? 500 + sk[i] : sk[i];
          return { i, node, focused, rank };
        })
        .filter((c): c is NonNullable<typeof c> => c !== null)
        .sort((a, b) => b.rank - a.rank);

      for (const { i, node, focused } of candidates) {
        const size = node.kind === "domain" ? 12 : node.kind === "project" ? 10.5 : 9.5;
        // Depth fade, floored for domains: they're the legend, and a domain
        // that happens to be round the back of the sphere still has to be
        // readable or the colour coding stops meaning anything.
        const depth = Math.min(1, (sk[i] - 0.8) * 1.6);
        const alpha = focused
          ? 1
          : node.kind === "domain"
            ? Math.max(0.55, depth * 0.95)
            : depth * 0.6;
        if (alpha <= 0.02) continue;

        ctx.font = `${size}px ${MONO}`;
        const w = ctx.measureText(node.label).width;
        const x = sx[i];
        const y = sy[i] + SIZE[node.kind] * sk[i] + 7;
        const free = (b: number[]) =>
          taken.every(
            (r) => b[2] < r[0] || b[0] > r[2] || b[3] < r[1] || b[1] > r[3],
          );

        let box = [x - w / 2 - 4, y - 2, x + w / 2 + 4, y + size + 2];
        let drop = 0;
        // Domains are the map's legend and are never dropped. When two of
        // them project close together they get nudged below each other
        // instead, which costs a few pixels of accuracy and saves the label.
        if (node.kind === "domain") {
          while (!free(box) && drop < 2) {
            drop++;
            box = [box[0], box[1] + size + 5, box[2], box[3] + size + 5];
          }
        } else if (!free(box)) {
          continue;
        }
        taken.push(box);

        ctx.fillStyle =
          node.id === id
            ? "rgba(125,211,252,1)"
            : `rgba(232,234,237,${id && !focused ? alpha * 0.25 : alpha})`;
        ctx.fillText(node.label, x, y + drop * (size + 5));
      }
      ctx.shadowBlur = 0;

      raf = requestAnimationFrame(frame);
    };

    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const start = () => {
      if (raf) return;
      last = 0;
      raf = requestAnimationFrame(frame);
    };
    // Reduced motion gets the same picture, just no loop: one frame on mount
    // and one after anything that changes what should be lit.
    const once = () => {
      stop();
      raf = requestAnimationFrame((now) => {
        frame(now);
        stop();
      });
    };
    controls.current = { start, stop, once };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        inside: true,
      };
      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        if (Math.abs(dx) + Math.abs(dy) > 2) dragged.current = true;
        yaw += dx * 0.007;
        pitch += dy * 0.005;
        yawVel = dx * 0.007;
        pitchVel = dy * 0.005;
        lastX = e.clientX;
        lastY = e.clientY;
      }
      if (reduced) once();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (reduced) return;
      dragging = true;
      dragged.current = false;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const onLeave = () => {
      pointer.current.inside = false;
      setHovered(null);
      if (reduced) once();
    };

    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("pointerleave", onLeave);

    return () => {
      stop();
      controls.current = undefined;
      ro.disconnect();
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("pointerleave", onLeave);
    };
  }, [graph, positions, adjacency, edges, reduced]);

  // Run only while on screen — an orbiting graph two sections above the fold
  // is pure battery drain.
  useEffect(() => {
    if (reduced === null) return;
    if (reduced) controls.current?.once();
    else if (visible) controls.current?.start();
    else controls.current?.stop();
  }, [visible, reduced]);

  // Reduced motion has no loop to pick the change up on the next frame.
  useEffect(() => {
    if (reduced) controls.current?.once();
  }, [focusId, reduced]);

  const onClick = () => {
    if (dragged.current) return;
    setSelected((prev) => (hovered && prev !== hovered ? hovered : null));
  };

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      {/* Ambient halo. Drawing this in CSS rather than on the canvas keeps the
          canvas free of a full-surface gradient fill every frame. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_55%_at_50%_45%,rgba(59,130,246,0.14),transparent_70%)]"
      />

      <canvas
        ref={canvasRef}
        onClick={onClick}
        aria-hidden
        className="relative block size-full cursor-crosshair touch-pan-y"
      />

      {/* Focus card. Real DOM, not canvas text — it holds a link, and it has
          to be selectable and readable at any zoom. */}
      <div
        className={`pointer-events-none absolute inset-x-3 bottom-3 transition-opacity duration-300 md:inset-x-5 md:bottom-5 md:max-w-sm ${
          focus ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="rounded-lg border border-[var(--color-line-bright)] bg-[var(--color-bg)]/88 p-4 backdrop-blur-md">
          <p className="flex items-baseline gap-2">
            <span
              aria-hidden
              className="size-1.5 shrink-0 translate-y-[-2px] rounded-full"
              style={{
                background: focus
                  ? `rgb(${TINTS[focus.cluster % TINTS.length].join(",")})`
                  : "transparent",
              }}
            />
            <span className="text-sm text-[var(--color-ink)]">
              {focus?.label ?? ""}
            </span>
          </p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--color-muted)]">
            {focus?.detail ?? ""}
          </p>
          {focus?.meta ? (
            <p className="eyebrow mt-2 !text-[10px]">{focus.meta}</p>
          ) : null}
          {/* The link only appears once the node is pinned. While you are
              merely hovering, reaching for the link moves the pointer off the
              node and the card would vanish under your cursor. */}
          {focus?.href ? (
            pinned ? (
              <a
                href={focus.href}
                target={focus.external ? "_blank" : undefined}
                rel={focus.external ? "noreferrer" : undefined}
                className="pointer-events-auto mt-2.5 inline-block font-mono text-xs text-[var(--color-accent-bright)] underline-offset-4 hover:underline"
              >
                View the project →
              </a>
            ) : (
              <p className="mt-2.5 font-mono text-xs text-[var(--color-faint)]">
                Click to pin
              </p>
            )
          ) : null}
        </div>
      </div>

      <p className="pointer-events-none absolute top-3 right-3 font-mono text-[10px] tracking-[0.16em] text-[var(--color-faint)] uppercase md:top-5 md:right-5">
        {selected
          ? "Click empty space to release"
          : reduced
            ? "Hover a node"
            : "Drag to orbit · hover a node"}
      </p>

      {/* The graph's actual content, for anyone the canvas can't serve. */}
      <ul className="sr-only">
        {graph.nodes.map((node) => (
          <li key={node.id}>
            {node.href ? (
              <a href={node.href} target="_blank" rel="noreferrer">
                {node.label}
              </a>
            ) : (
              node.label
            )}
            {node.detail ? ` — ${node.detail}` : null}
          </li>
        ))}
      </ul>
    </div>
  );
};

type Vec = { x: number; y: number; z: number };

/** Midpoint of a–b, pushed out from the origin so the link bows in 3D. */
const bow = (a: Vec, b: Vec): Vec => {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const mz = (a.z + b.z) / 2;
  return { x: mx * 1.14, y: my * 1.14, z: mz * 1.14 };
};

const bezier = (a: Vec, c: Vec, b: Vec, t: number): Vec => {
  const u = 1 - t;
  const w0 = u * u;
  const w1 = 2 * u * t;
  const w2 = t * t;
  return {
    x: a.x * w0 + c.x * w1 + b.x * w2,
    y: a.y * w0 + c.y * w1 + b.y * w2,
    z: a.z * w0 + c.z * w1 + b.z * w2,
  };
};
