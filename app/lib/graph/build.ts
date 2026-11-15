import type { Pillar, Project, ProjectCategory } from "@/app/lib/content/types";
import type { Graph, GraphEdge, GraphNode } from "./types";

/**
 * Turns the project list into a knowledge graph.
 *
 * The structure is the argument the section is making: four domains at the
 * core, every project hanging off the domain it belongs to, and every tool
 * it was built with hanging off *it*. Because tools are shared nodes rather
 * than per-project tags, a stack repeated across projects physically pulls
 * them together — the clusters in the render are real, not decorative. That
 * cross-linking is the whole reason this is a graph and not a grid.
 *
 * Nothing is hand-placed: add a project to content/projects.json and it finds
 * its own position in the map.
 */

/** Which core each project category hangs off, and what that core says. */
const DOMAINS: Record<ProjectCategory, { key: string; label: string; detail: string }> = {
  ai: {
    key: "ai",
    label: "AI / ML",
    detail: "Agents, model pipelines, and applied machine learning.",
  },
  ios: {
    key: "apple",
    label: "Apple Platforms",
    detail: "Swift, SwiftUI and SceneKit — things that feel native.",
  },
  quant: {
    key: "quant",
    label: "Quant Finance",
    detail: "Market-regime modelling, backtesting, trading agents.",
  },
  // Two categories, one core: a domain holding a single project reads as a
  // mistake in the layout rather than as a deliberate area of work.
  hardware: {
    key: "systems",
    label: "Systems & Tools",
    detail: "Hardware, robotics, and the tooling around writing code.",
  },
  tools: {
    key: "systems",
    label: "Systems & Tools",
    detail: "Hardware, robotics, and the tooling around writing code.",
  },
};

/** Fixed tint order, so a domain keeps its colour as projects come and go. */
const TINT_ORDER = ["ai", "apple", "quant", "systems"];

export const buildWorkGraph = (projects: Project[], pillars: Pillar[]): Graph => {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const seen = new Set<string>();

  const push = (node: GraphNode) => {
    if (seen.has(node.id)) return;
    seen.add(node.id);
    nodes.push(node);
  };

  const tintOf = (key: string) => {
    const i = TINT_ORDER.indexOf(key);
    return i === -1 ? 0 : i;
  };

  // Domains, in tint order rather than in the order projects happen to
  // mention them, so the colour ramp reads left to right in the legend.
  const used = new Set(
    projects.map((project) => DOMAINS[project.category]?.key).filter(Boolean),
  );
  for (const key of TINT_ORDER) {
    if (!used.has(key)) continue;
    const domain = Object.values(DOMAINS).find((d) => d.key === key);
    if (!domain) continue;
    // Prefer the copy in site.json when a pillar covers the same ground, so
    // the graph and the "what I do" section can't drift apart.
    const pillar = pillars.find((p) => p.label === domain.label);
    push({
      id: `d:${key}`,
      label: domain.label,
      kind: "domain",
      cluster: tintOf(key),
      detail: pillar?.description ?? domain.detail,
      meta: `${projects.filter((p) => DOMAINS[p.category]?.key === key).length} projects`,
    });
  }

  // The core: every domain linked to every other. Without it the graph is
  // four separate tufts that drift apart under repulsion.
  const domainIds = nodes.map((node) => node.id);
  for (let i = 0; i < domainIds.length; i++) {
    for (let j = i + 1; j < domainIds.length; j++) {
      edges.push({ a: domainIds[i], b: domainIds[j] });
    }
  }

  // Featured work first: it is drawn with priority, and the layout settles
  // earlier nodes closer to the core.
  const ordered = [...projects].sort(
    (a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)),
  );

  for (const project of ordered) {
    const domain = DOMAINS[project.category];
    if (!domain) continue;
    const cluster = tintOf(domain.key);

    push({
      id: `p:${project.slug}`,
      label: project.name,
      kind: "project",
      cluster,
      detail: project.summary,
      meta: [project.year, project.award ?? project.tag].filter(Boolean).join(" · "),
      // The on-site case study, not the repo: it has the write-up, and it
      // links out to the code itself anyway.
      href: `/work/${project.slug}`,
    });
    edges.push({ a: `d:${domain.key}`, b: `p:${project.slug}` });

    for (const tech of project.stack) {
      push({
        id: `t:${tech}`,
        label: tech,
        kind: "tech",
        cluster,
        detail: tech,
      });
      edges.push({ a: `p:${project.slug}`, b: `t:${tech}` });
    }
  }

  // A tool's own count is only knowable once every project has been walked.
  for (const node of nodes) {
    if (node.kind !== "tech") continue;
    const count = projects.filter((p) => p.stack.includes(node.label)).length;
    node.detail = `Used across ${count} project${count === 1 ? "" : "s"}.`;
    node.meta = "tool";
  }

  return { nodes, edges };
};
