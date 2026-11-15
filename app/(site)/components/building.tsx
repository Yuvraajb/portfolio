"use client";

import { useMemo } from "react";
import Link from "next/link";
import { buildWorkGraph } from "@/app/lib/graph/build";
import type { Pillar, Project } from "@/app/lib/content/types";
import { SynapseGraph, TINT_HEX } from "@/components/synapse-graph";
import { Container, Section, SectionHeading } from "@/components/layout-primitives";

/**
 * "What I'm building" — the first thing under the hero.
 *
 * Everything I've worked on, as one graph: domains at the core, projects
 * hanging off them, and the tools underneath shared between projects, so the
 * map shows how the work actually connects rather than listing it twice. It
 * sits here, above the written sections, because the shape of the work is a
 * faster answer to "what does he do" than three paragraphs are.
 *
 * The graph is built here rather than in the renderer so the renderer stays a
 * generic 3D graph view and this file owns the editorial decisions.
 */
export const Building = ({
  projects,
  pillars,
}: {
  projects: Project[];
  pillars: Pillar[];
}) => {
  const graph = useMemo(() => buildWorkGraph(projects, pillars), [projects, pillars]);

  const domains = graph.nodes.filter((node) => node.kind === "domain");
  const counts = {
    projects: graph.nodes.filter((node) => node.kind === "project").length,
    tools: graph.nodes.filter((node) => node.kind === "tech").length,
    links: graph.edges.length,
  };

  return (
    <Section id="building">
      <Container>
        <SectionHeading
          index="01"
          eyebrow="What I'm building"
          title="Everything I'm working on, and how it connects."
          action={
            <Link
              href="/work"
              className="font-mono text-xs text-[var(--color-muted)] transition-colors hover:text-[var(--color-accent-bright)]"
            >
              Read it as a list →
            </Link>
          }
        />

        {/* No frame: the graph floats on the page. */}
        <div>
          <SynapseGraph
            graph={graph}
            className="h-[62svh] min-h-[380px] w-full md:h-[72svh] md:min-h-[520px]"
          />

          {/* Legend. The tints mean something — without this the graph is
              pretty but unreadable, and the colour is doing no work. */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 md:px-5">
            {domains.map((domain) => (
              <span
                key={domain.id}
                className="flex items-center gap-2 font-mono text-[11px] text-[var(--color-muted)]"
              >
                <span
                  aria-hidden
                  className="size-1.5 rounded-full"
                  style={{ background: TINT_HEX[domain.cluster % TINT_HEX.length] }}
                />
                {domain.label}
              </span>
            ))}
            <span className="ml-auto font-mono text-[11px] text-[var(--color-faint)] tabular-nums">
              {counts.projects} projects · {counts.tools} tools · {counts.links} links
            </span>
          </div>
        </div>
      </Container>
    </Section>
  );
};
