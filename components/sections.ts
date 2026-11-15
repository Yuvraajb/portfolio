/**
 * Every top-level section of the site, and the colour that stands for it.
 *
 * The hero is one persistent glyph field shared by all of them (it lives in
 * the (site) layout); moving between sections only re-tints it. The hues are
 * picked to mean something, not just to differ:
 *
 *   home       blue    — the horizon; the identity colour the site opens on
 *   work       amber   — a forge: heat, energy, things being made
 *   writing    violet  — ink at dusk; the reflective hour writing happens in
 *   bookshelf  green   — the library lamp, and growth
 *   about      rose    — warmth; the human page
 */
export type SectionId = "home" | "work" | "writing" | "bookshelf" | "about";

export type SectionTone = {
  /** GradientASCII stops: deep, near-white, light, mid. */
  field: string[];
};

export const SECTIONS: Record<SectionId, { path: string; tone: SectionTone }> = {
  home: {
    path: "/",
    tone: { field: ["#1e3fd8", "#f6f8ff", "#a5d8ff", "#38bdf8"] },
  },
  work: {
    path: "/work",
    tone: { field: ["#c2410c", "#fff7ed", "#fed7aa", "#fb923c"] },
  },
  writing: {
    path: "/writing",
    tone: { field: ["#5b21b6", "#f5f3ff", "#ddd6fe", "#a78bfa"] },
  },
  bookshelf: {
    path: "/bookshelf",
    tone: { field: ["#047857", "#f0fdf4", "#bbf7d0", "#34d399"] },
  },
  about: {
    path: "/about",
    tone: { field: ["#be123c", "#fff1f2", "#fecdd3", "#fb7185"] },
  },
};

/** The glyph ramp shared by the field and every title scramble. */
export const GLYPH_RAMP = " =+xX0S8#@";

const IDS = Object.keys(SECTIONS) as SectionId[];

/** The section a path belongs to — detail pages inherit their parent's. */
export const sectionFor = (pathname: string): SectionId =>
  IDS.find(
    (id) =>
      id !== "home" &&
      (pathname === SECTIONS[id].path ||
        pathname.startsWith(`${SECTIONS[id].path}/`)),
  ) ?? "home";

/** Section landing pages: the routes that carry the full hero. */
export const sectionRoot = (pathname: string): SectionId | null =>
  IDS.find((id) => SECTIONS[id].path === pathname) ?? null;
