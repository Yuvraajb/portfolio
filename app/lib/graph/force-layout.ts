import type { Graph, GraphNodeKind } from "./types";

/**
 * Force-directed layout for the synapse graph, in three dimensions.
 *
 * Deliberately *not* a live simulation. A graph that is still relaxing while
 * the camera orbits reads as two unrelated motions fighting each other, and
 * any un-settled spring shows up as jitter on nodes that should feel anchored.
 * So this runs the whole relaxation to completion once, synchronously, and
 * hands back fixed positions; the renderer then supplies all the motion
 * (camera orbit plus a per-node wobble) on top of a stable skeleton.
 *
 * It is cheap enough to do that: the repulsion pass is O(n²), but n here is
 * the few dozen nodes of one person's work, so ~300 iterations is a couple of
 * milliseconds — far less than the first frame it replaces.
 *
 * The RNG is seeded, so the layout is identical on every load and between
 * server and client. A graph that rearranges itself each refresh stops being
 * a map of anything.
 */

export type Positioned = { x: number; y: number; z: number };

const ITERATIONS = 320;
/**
 * Repulsion and gravity are a matched pair: together they set how far the
 * satellite cloud expands relative to the pinned core shell below, and that
 * ratio is the whole look. These values put the cores at ~0.6 of the final
 * radius with the nearest two ~0.7 apart — enough room for the domain labels,
 * which are the only text always on screen. Weaker gravity lets the cloud run
 * out to 3× the shell, and the normalise step at the end then squeezes the
 * cores into an illegible knot in the middle.
 */
const REPULSION = 0.03;
const GRAVITY = 0.015;
/** Spring stiffness along edges. */
const STIFFNESS = 0.035;
const DAMPING = 0.86;
/** Below this separation, repulsion is clamped — two coincident nodes would
 *  otherwise divide by ~zero and fire each other across the scene. */
const MIN_SEP = 0.12;

/** Natural edge length by the heavier of the two endpoint kinds. */
const REST: Record<GraphNodeKind, number> = {
  domain: 0.85,
  project: 0.55,
  tech: 0.42,
};

/**
 * Radius the domain cores are pinned at.
 *
 * They are pinned rather than simulated because the graph is heavily
 * cross-linked by design — a tool shared between an iOS project and an ML one
 * pulls those two domains together — and left free, all four cores collapse
 * into a knot in the middle about a quarter of a unit across. Their labels
 * are the largest text in the scene and the only ones always drawn, so that
 * knot is exactly where legibility breaks. Pinning them to a spread shell
 * fixes the skeleton and lets the cross-links show up where they belong: in
 * how far the projects and tools pull away from their own core.
 */
const ANCHOR_R = 0.62;
/** Golden angle — the standard way to spread N points over a sphere without
 *  special-casing N. */
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** How strongly a node resists being moved — domains are the anchors. */
const MASS: Record<GraphNodeKind, number> = {
  domain: 3.2,
  project: 1.4,
  tech: 0.8,
};

/** Small, fast, seedable. Enough for scattering points on a sphere. */
const mulberry32 = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const layoutGraph = (graph: Graph, seed = 20260211): Positioned[] => {
  const { nodes, edges } = graph;
  const n = nodes.length;
  const rand = mulberry32(seed);

  const pos: Positioned[] = [];
  const vel: Positioned[] = [];

  const pinned = nodes.map((node) => node.kind === "domain");
  const domainCount = pinned.filter(Boolean).length;
  let placed = 0;

  for (let i = 0; i < n; i++) {
    if (pinned[i]) {
      // Evenly spread over the anchor shell, in node order so a domain keeps
      // its position as long as the domain list is stable.
      const y = domainCount === 1 ? 0 : 1 - (2 * (placed + 0.5)) / domainCount;
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = GOLDEN * placed;
      pos.push({
        x: Math.cos(theta) * ring * ANCHOR_R,
        y: y * ANCHOR_R,
        z: Math.sin(theta) * ring * ANCHOR_R,
      });
      placed++;
    } else {
      // Uniform direction: cosine-distributed polar angle, not a naive
      // uniform one, which would bunch points at the poles.
      const u = rand() * 2 - 1;
      const theta = rand() * Math.PI * 2;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      pos.push({
        x: Math.cos(theta) * s * 0.9,
        y: Math.sin(theta) * s * 0.9,
        z: u * 0.9,
      });
    }
    vel.push({ x: 0, y: 0, z: 0 });
  }

  const index = new Map(nodes.map((node, i) => [node.id, i]));
  const links = edges
    .map(({ a, b }) => ({ a: index.get(a), b: index.get(b) }))
    .filter((l): l is { a: number; b: number } => l.a !== undefined && l.b !== undefined);

  for (let step = 0; step < ITERATIONS; step++) {
    // Cooling: late iterations only polish, so the layout stops twitching
    // between near-equivalent arrangements.
    const cool = 1 - step / ITERATIONS;

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = pos[i].x - pos[j].x;
        let dy = pos[i].y - pos[j].y;
        let dz = pos[i].z - pos[j].z;
        let dist = Math.hypot(dx, dy, dz);
        if (dist < MIN_SEP) {
          // Jitter apart along a deterministic direction.
          dx = dx || (i % 2 ? MIN_SEP : -MIN_SEP);
          dy = dy || MIN_SEP * 0.5;
          dz = dz || (j % 2 ? MIN_SEP : -MIN_SEP);
          dist = MIN_SEP;
        }
        const f = (REPULSION / (dist * dist)) * cool;
        const ux = (dx / dist) * f;
        const uy = (dy / dist) * f;
        const uz = (dz / dist) * f;
        const mi = MASS[nodes[i].kind];
        const mj = MASS[nodes[j].kind];
        vel[i].x += ux / mi;
        vel[i].y += uy / mi;
        vel[i].z += uz / mi;
        vel[j].x -= ux / mj;
        vel[j].y -= uy / mj;
        vel[j].z -= uz / mj;
      }
    }

    for (const { a, b } of links) {
      const dx = pos[b].x - pos[a].x;
      const dy = pos[b].y - pos[a].y;
      const dz = pos[b].z - pos[a].z;
      const dist = Math.max(MIN_SEP, Math.hypot(dx, dy, dz));
      const rest = Math.max(REST[nodes[a].kind], REST[nodes[b].kind]);
      const f = STIFFNESS * (dist - rest) * cool;
      const ux = (dx / dist) * f;
      const uy = (dy / dist) * f;
      const uz = (dz / dist) * f;
      const ma = MASS[nodes[a].kind];
      const mb = MASS[nodes[b].kind];
      vel[a].x += ux / ma;
      vel[a].y += uy / ma;
      vel[a].z += uz / ma;
      vel[b].x -= ux / mb;
      vel[b].y -= uy / mb;
      vel[b].z -= uz / mb;
    }

    for (let i = 0; i < n; i++) {
      // Pinned cores still *exert* repulsion and spring force on everything
      // else; they just never move in response to it.
      if (pinned[i]) continue;

      vel[i].x -= pos[i].x * GRAVITY;
      vel[i].y -= pos[i].y * GRAVITY;
      vel[i].z -= pos[i].z * GRAVITY;

      vel[i].x *= DAMPING;
      vel[i].y *= DAMPING;
      vel[i].z *= DAMPING;

      pos[i].x += vel[i].x;
      pos[i].y += vel[i].y;
      pos[i].z += vel[i].z;
    }
  }

  // Recentre on the centroid first. The pinned shell is symmetric but the
  // satellites hanging off it are not — one domain owns half the projects —
  // so the cloud's visual centre sits off the origin, and the render would
  // orbit a point that isn't the middle of what you can see.
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const p of pos) {
    cx += p.x;
    cy += p.y;
    cz += p.z;
  }
  cx /= n;
  cy /= n;
  cz /= n;
  for (const p of pos) {
    p.x -= cx;
    p.y -= cy;
    p.z -= cz;
  }

  // Normalise into the unit sphere so the renderer can scale by pixels
  // without knowing anything about the force constants above.
  let max = 0;
  for (const p of pos) max = Math.max(max, Math.hypot(p.x, p.y, p.z));
  const k = max > 0 ? 1 / max : 1;
  // Flatten z a little: a graph that is as deep as it is wide spends half its
  // nodes unreadably small behind the near ones.
  for (const p of pos) {
    p.x *= k;
    p.y *= k;
    p.z *= k * 0.72;
  }

  return pos;
};

/** Adjacency as a set of ids per node id, for highlighting a focused node. */
export const adjacencyOf = ({ nodes, edges }: Graph): Map<string, Set<string>> => {
  const map = new Map<string, Set<string>>(
    nodes.map((node) => [node.id, new Set<string>()]),
  );
  for (const { a, b } of edges) {
    map.get(a)?.add(b);
    map.get(b)?.add(a);
  }
  return map;
};
