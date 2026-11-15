/** The knowledge-graph shape rendered by components/synapse-graph.tsx. */

/**
 * Node roles, in drawing order of importance. `kind` drives size, label
 * policy and spring length — it is the only thing the renderer needs to know
 * about what a node *means*.
 */
export type GraphNodeKind = "domain" | "project" | "tech";

export type GraphNode = {
  id: string;
  label: string;
  kind: GraphNodeKind;
  /** Index into the renderer's tint ramp. Domains own a tint; everything
   *  else inherits the tint of the domain it hangs off. */
  cluster: number;
  /** Shown in the detail card when the node is focused. */
  detail?: string;
  /** Small mono line under the detail — year, stack count, award. */
  meta?: string;
  href?: string;
  /** True when `href` leaves the site, so the renderer's card can mark it. */
  external?: boolean;
};

export type GraphEdge = {
  a: string;
  b: string;
};

export type Graph = {
  nodes: GraphNode[];
  edges: GraphEdge[];
};
