"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * Soft rays of light rising from a source beyond the frame.
 *
 * Written in-house against the documented prop surface of React Bits Pro's
 * `AxialBeam` (pro.reactbits.dev/docs/components/axial-beam). The Pro source
 * is licence-gated and not in the free registry, so the props match its docs
 * one for one — if the licensed component is ever added, it drops in here
 * without touching call sites. No dependencies: one fragment shader on a
 * WebGL2 full-screen triangle.
 */
export type AxialBeamProps = {
  /** Up to four colours, outer body → core. */
  colors?: string[];
  /** `"transparent"` composites over the page. */
  backgroundColor?: string;
  blend?: "add" | "ink";
  /** Source position: x 0–1 across, y in frame heights from the bottom edge
   *  (negative = below the frame, giving near-parallel rays). */
  originX?: number;
  originY?: number;
  /** Ray direction in degrees, 0 = up, 180 = down. */
  angle?: number;
  /** Perspective lean, degrees. */
  tilt?: number;
  /** Half-width of the fan, degrees. */
  spread?: number;
  /** 1–16. */
  rays?: number;
  rayWidth?: number;
  /** How far light travels before fading, in frame heights. */
  reach?: number;
  swing?: number;
  /** 0–1. */
  flicker?: number;
  haze?: number;
  intensity?: number;
  /** 0 holds the current frame. */
  speed?: number;
  interactive?: boolean;
  cursorBoost?: number;
  /** Pointer's angular reach, degrees. */
  cursorWidth?: number;
  grain?: number;
  seed?: number;
  paused?: boolean;
  /** Upper bound on device pixel ratio. */
  dpr?: number;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
};

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
out vec4 outColor;

uniform vec2 uRes;
uniform float uTime;
uniform vec3 uColors[4];
uniform int uColorCount;
uniform vec4 uBg;          // rgb + alpha (0 when transparent)
uniform int uInk;
uniform vec2 uOrigin;
uniform float uAngle, uTilt, uSpread, uRayWidth, uReach, uSwing, uFlicker;
uniform float uHaze, uIntensity, uGrain, uSeed;
uniform int uRays;
uniform float uCursorTheta, uCursorActive, uCursorBoost, uCursorWidth;

float hash(float n) { return fract(sin(n * 127.1 + uSeed * 311.7) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), u.x),
             mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), u.x), u.y);
}

vec3 tone(float t) {
  float x = clamp(t, 0.0, 1.0) * float(uColorCount - 1);
  int i = int(floor(x));
  return mix(uColors[i], uColors[min(i + 1, uColorCount - 1)], fract(x));
}

// Shared with the pointer mapping in JS: angle (deg) of a frame point as seen
// from the source, 0 along the beam axis.
float thetaOf(vec2 q) {
  float persp = 1.0 + radians(uTilt) * 0.45 * max(q.y, 0.0);
  float th = degrees(atan(q.x / persp, q.y)) - uAngle;
  return mod(th + 180.0, 360.0) - 180.0;
}

void main() {
  float aspect = uRes.x / uRes.y;
  vec2 p = gl_FragCoord.xy / uRes.y;
  vec2 o = vec2(uOrigin.x * aspect, uOrigin.y);
  vec2 q = p - o;
  float theta = thetaOf(q);
  float r = length(q);
  // Distance travelled inside the frame, so reach is measured from the edge.
  float along = max(r - max(-o.y, 0.0), 0.0);
  float t = uTime;

  float v = 0.0;
  float n = float(uRays);
  for (int i = 0; i < 16; i++) {
    if (i >= uRays) break;
    float fi = float(i);
    float h1 = hash(fi + 1.0), h2 = hash(fi + 17.0), h3 = hash(fi + 43.0);

    float rest = uSpread * (((fi + 0.5) / n) * 2.0 - 1.0) + (h1 - 0.5) * uSpread / n * 0.9;
    float drift = uSwing * (3.6 * sin(t * (0.22 + 0.16 * h2) + h3 * 6.283)
                          + 1.6 * sin(t * (0.55 + 0.35 * h1) + h2 * 9.0));
    float a = rest + drift;

    // Calibrated so rayWidth reads like the Pro preview at the same value.
    float w = uRayWidth * (0.6 + 1.2 * h3) * (uSpread / n) * 0.2 * (1.0 + along * 0.2);
    float d = theta - a;
    // Most pixels sit near only one or two rays; past ~3 widths a ray adds
    // under 0.01% light, so skip the rest of its maths.
    if (abs(d) > w * 3.0) continue;
    float body = exp(-d * d / (w * w));
    float core = exp(-d * d / (w * w * 0.08));

    float fl = 1.0 - uFlicker * 0.5 * (1.0 + sin(t * (0.9 + 1.2 * h2) + h1 * 20.0))
                              * (0.5 + 0.5 * sin(t * 0.37 + h3 * 7.0));
    float fade = exp(-along / (uReach * (0.55 + 0.7 * h2)));
    float cd = (a - uCursorTheta) / max(uCursorWidth, 0.01);
    float boost = 1.0 + uCursorBoost * uCursorActive * 1.6 * exp(-cd * cd);
    // Haze travelling up the ray.
    float shimmer = 0.8 + 0.2 * sin(along * 3.5 - t * 0.7 + fi * 2.3);

    // Packets of light travelling up the ray, each ray on its own clock.
    float pulse = pow(0.5 + 0.5 * sin(along * (6.0 + 4.0 * h3) - t * (1.6 + 1.4 * h1) + h2 * 6.283), 6.0);

    v += (body * 0.45 + core * 0.35) * fl * fade * boost * shimmer * (0.8 + 0.6 * pulse);
  }

  float fan = theta / (uSpread * 1.2);
  float haze = uHaze * 0.26 * exp(-fan * fan) * exp(-along / (uReach * 0.85))
             * (0.6 + 0.4 * noise(vec2(along * 2.2 - t * 0.3, theta * 0.06)));
  // The source itself: a low glow where the light enters the frame.
  vec2 g = vec2((p.x - o.x) * 0.55, p.y - max(o.y, 0.0));
  float glow = uHaze * 0.35 * exp(-length(g) * 3.2);

  v = (v + haze + glow) * uIntensity;
  float lit = 1.0 - exp(-v * 1.5);
  vec3 col = tone(v * 0.75) * lit;
  col += (hash2(gl_FragCoord.xy + fract(t) * 100.0) - 0.5) * uGrain * 0.12;
  col = max(col, 0.0);

  if (uInk == 1) {
    // Shade instead of emit: darken toward the palette on light grounds.
    outColor = vec4(uBg.rgb * (1.0 - lit) * uBg.a + tone(v) * lit * 0.35, max(uBg.a, lit));
  } else {
    float a = max(uBg.a, max(col.r, max(col.g, col.b)));
    outColor = vec4(uBg.rgb * uBg.a + col, a);
  }
}`;

/** Resolves any CSS colour via a 1px canvas. Cached, because `draw` asks for
 *  the palette every frame and each miss is a synchronous GPU readback. */
const parseColor = (() => {
  let probe: CanvasRenderingContext2D | null = null;
  const cache = new Map<string, [number, number, number, number]>();
  return (value: string): [number, number, number, number] => {
    if (value === "transparent") return [0, 0, 0, 0];
    const hit = cache.get(value);
    if (hit) return hit;
    probe ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    if (!probe) return [0, 0, 0, 1];
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = "#000";
    probe.fillStyle = value;
    probe.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
    const rgba: [number, number, number, number] = [r / 255, g / 255, b / 255, a / 255];
    cache.set(value, rgba);
    return rgba;
  };
})();

const compile = (gl: WebGL2RenderingContext, type: number, src: string) => {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.warn("[AxialBeam]", gl.getShaderInfoLog(s));
    return null;
  }
  return s;
};

export default function AxialBeam({
  colors = ["#5227FF", "#B84DFF", "#FF9FFC", "#FFE6FA"],
  backgroundColor = "#06040d",
  blend = "add",
  originX = 0.5,
  originY = -0.7,
  angle = 0,
  tilt = 20,
  spread = 34,
  rays = 10,
  rayWidth = 1,
  reach = 1.1,
  swing = 1,
  flicker = 0.6,
  haze = 1,
  intensity = 1,
  speed = 1,
  interactive = true,
  cursorBoost = 1,
  cursorWidth = 5,
  grain = 0,
  seed = 0,
  paused = false,
  dpr = 1.5,
  className = "",
  style,
  children,
}: AxialBeamProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef<Required<Omit<AxialBeamProps, "className" | "style" | "children">>>(null!);
  const wakeRef = useRef<(() => void) | null>(null);

  // Props reach the render loop through a ref, so changing them never
  // rebuilds the GL context. Declared before the setup effect, which reads
  // it on mount; also wakes a paused or reduced-motion canvas to redraw.
  useEffect(() => {
    propsRef.current = {
      colors, backgroundColor, blend, originX, originY, angle, tilt, spread, rays,
      rayWidth, reach, swing, flicker, haze, intensity, speed, interactive,
      cursorBoost, cursorWidth, grain, seed, paused, dpr,
    };
    wakeRef.current?.();
  });

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const gl = canvas?.getContext("webgl2", { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!root || !canvas || !gl) return;

    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;
    const program = gl.createProgram()!;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const u = (name: string) => gl.getUniformLocation(program, name);
    const U = {
      res: u("uRes"), time: u("uTime"), colors: u("uColors"), colorCount: u("uColorCount"),
      bg: u("uBg"), ink: u("uInk"), origin: u("uOrigin"), angle: u("uAngle"), tilt: u("uTilt"),
      spread: u("uSpread"), rayWidth: u("uRayWidth"), reach: u("uReach"), swing: u("uSwing"),
      flicker: u("uFlicker"), haze: u("uHaze"), intensity: u("uIntensity"), grain: u("uGrain"),
      seed: u("uSeed"), rays: u("uRays"), cursorTheta: u("uCursorTheta"),
      cursorActive: u("uCursorActive"), cursorBoost: u("uCursorBoost"), cursorWidth: u("uCursorWidth"),
    };

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let time = 0;
    let last = 0;
    let raf = 0;
    let visible = false;
    let disposed = false;
    const cursor = { theta: 0, target: 0, active: 0, inside: false };

    // Adaptive resolution. Soft light reads the same at a fraction of the
    // pixels, so when frames run long the canvas renders smaller (CSS scales
    // it back up) and climbs back toward the cap once there's headroom.
    // This is what keeps the beam smooth on integrated GPUs.
    let quality = 1;
    let windowMs = 0;
    let windowFrames = 0;
    const QUALITY_MIN = 0.35;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, propsRef.current.dpr) * quality;
      const { width, height } = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    /** Mirrors `thetaOf` in the shader. */
    const thetaAt = (clientX: number, clientY: number) => {
      const s = propsRef.current;
      const rect = canvas.getBoundingClientRect();
      const aspect = rect.width / Math.max(1, rect.height);
      const px = (clientX - rect.left) / rect.height;
      const py = (rect.bottom - clientY) / rect.height;
      const qx = px - s.originX * aspect;
      const qy = py - s.originY;
      const persp = 1 + ((s.tilt * Math.PI) / 180) * 0.45 * Math.max(qy, 0);
      const th = (Math.atan2(qx / persp, qy) * 180) / Math.PI - s.angle;
      return ((((th + 180) % 360) + 360) % 360) - 180;
    };

    const draw = () => {
      const s = propsRef.current;
      const palette = s.colors.slice(0, 4).map(parseColor);
      if (palette.length === 1) palette.push(palette[0]);
      const flat = new Float32Array(12);
      palette.forEach((c, i) => flat.set(c.slice(0, 3), i * 3));
      const bg = parseColor(s.backgroundColor);

      gl.uniform2f(U.res, canvas.width, canvas.height);
      gl.uniform1f(U.time, time);
      gl.uniform3fv(U.colors, flat);
      gl.uniform1i(U.colorCount, palette.length);
      gl.uniform4f(U.bg, bg[0], bg[1], bg[2], bg[3]);
      gl.uniform1i(U.ink, s.blend === "ink" ? 1 : 0);
      gl.uniform2f(U.origin, s.originX, s.originY);
      gl.uniform1f(U.angle, s.angle);
      gl.uniform1f(U.tilt, s.tilt);
      gl.uniform1f(U.spread, Math.max(1, s.spread));
      gl.uniform1f(U.rayWidth, s.rayWidth);
      gl.uniform1f(U.reach, Math.max(0.05, s.reach));
      gl.uniform1f(U.swing, s.swing);
      gl.uniform1f(U.flicker, Math.min(1, Math.max(0, s.flicker)));
      gl.uniform1f(U.haze, s.haze);
      gl.uniform1f(U.intensity, s.intensity);
      gl.uniform1f(U.grain, s.grain);
      gl.uniform1f(U.seed, s.seed);
      gl.uniform1i(U.rays, Math.round(Math.min(16, Math.max(1, s.rays))));
      gl.uniform1f(U.cursorTheta, cursor.theta);
      gl.uniform1f(U.cursorActive, s.interactive ? cursor.active : 0);
      gl.uniform1f(U.cursorBoost, s.cursorBoost);
      gl.uniform1f(U.cursorWidth, s.cursorWidth);

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const frame = (now: number) => {
      raf = 0;
      if (disposed || !visible) return;
      const s = propsRef.current;
      const raw = last ? now - last : 0;
      const dt = Math.min(0.05, raw / 1000);
      last = now;
      if (!s.paused) time += dt * s.speed;

      if (raw > 0) {
        windowMs += raw;
        if (++windowFrames === 40) {
          const avg = windowMs / windowFrames;
          windowMs = windowFrames = 0;
          // Hysteresis: drop below ~42fps, recover only when comfortably at 60.
          const next =
            avg > 24 ? Math.max(QUALITY_MIN, quality * 0.8) : avg < 17.5 ? Math.min(1, quality * 1.15) : quality;
          if (next !== quality) {
            quality = next;
            resize();
          }
        }
      }

      // Ease the pointer so the flare glides between rays instead of jumping.
      const k = Math.min(1, dt * 6);
      cursor.theta += (cursor.target - cursor.theta) * k;
      cursor.active += ((cursor.inside ? 1 : 0) - cursor.active) * Math.min(1, dt * 3);

      draw();
      raf = requestAnimationFrame(frame);
    };

    const wake = () => {
      if (disposed) return;
      if (reduce) {
        draw();
        return;
      }
      if (!raf && visible) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    };
    wakeRef.current = wake;

    const onPointer = (e: PointerEvent) => {
      // Window-wide listener: skip the layout reads while off screen.
      if (!visible) return;
      const rect = root.getBoundingClientRect();
      cursor.inside =
        e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
      if (cursor.inside) cursor.target = thetaAt(e.clientX, e.clientY);
    };

    time = (propsRef.current.seed % 97) * 3.1;
    const ro = new ResizeObserver(() => {
      resize();
      if (reduce) draw();
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      wake();
    });
    io.observe(root);
    window.addEventListener("pointermove", onPointer, { passive: true });
    resize();

    return () => {
      disposed = true;
      wakeRef.current = null;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onPointer);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      // Release the GPU context now rather than whenever GC gets to it —
      // WebGLSurface unmounts this whenever it scrolls away, and browsers
      // (Safari especially) cap live contexts at ~16. Skipped in development:
      // StrictMode's double-mount would leave the remount holding a dead
      // context (see GradientASCII's patch).
      if (process.env.NODE_ENV !== "development") {
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
    };
  }, []);

  return (
    <div ref={rootRef} className={`relative overflow-hidden ${className}`} style={style}>
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 block size-full" />
      {children ? <div className="relative">{children}</div> : null}
    </div>
  );
}
