"use client";

import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import RotatingText from "@/components/RotatingText";
import { WebGLSurface } from "@/components/webgl-surface";
import { Container } from "@/components/layout-primitives";
import { MorphText } from "@/components/morph-text";
import {
  GLYPH_RAMP,
  SECTIONS,
  sectionFor,
  sectionRoot,
  type SectionId,
} from "@/components/sections";

// ~30KB of WebGL that nothing above the fold needs synchronously.
const GradientASCII = dynamic(() => import("@/components/GradientASCII"), {
  ssr: false,
});

/** How long the field takes to re-tint between sections. */
const TINT_MS = 900;

export type HeroSite = {
  name: string;
  role: string;
  tagline: string;
  roles: string[];
  substackUrl: string;
  goodreadsUrl: string;
};

type Copy = {
  eyebrow: string;
  title: string;
  tagline: string;
  note?: string;
  cta?: { label: string; href: string };
};

const copyFor = (id: SectionId, site: HeroSite): Copy => {
  switch (id) {
    case "home":
      return { eyebrow: site.role, title: site.name, tagline: site.tagline };
    case "work":
      return {
        eyebrow: "Selected work",
        title: "Work",
        tagline: "Everything I've built worth showing.",
        note: "Hackathon wins, research engines, and things made because they were interesting.",
      };
    case "writing":
      return {
        eyebrow: "Essays & notes",
        title: "Writing",
        tagline: "Notes on what I'm building and learning.",
        note: "Published here and on Substack. Posts marked ↗ open there.",
        cta: { label: "Subscribe on Substack ↗", href: site.substackUrl },
      };
    case "bookshelf":
      return {
        eyebrow: "Reading list",
        title: "Bookshelf",
        tagline: "What I'm reading, what I've read, and what's next.",
        note: "Synced live from Goodreads.",
        cta: { label: "Goodreads profile ↗", href: site.goodreadsUrl },
      };
    case "about":
      return {
        eyebrow: "Who I am",
        title: "About",
        tagline: "Hi, I'm Yuvraaj. I like making things.",
        note: "AI · iOS · quantitative finance",
      };
  }
};

const toRgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const mixHex = (a: string, b: string, t: number) =>
  `#${toRgb(a)
    .map((v, i) => Math.round(v + (toRgb(b)[i] - v) * t))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;

/** Eases the field's palette toward `target`, starting from wherever it is. */
const useTweenedPalette = (target: string[]) => {
  const [colors, setColors] = useState(target);
  const current = useRef(target);

  useEffect(() => {
    const from = current.current;
    if (from === target) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = reduce ? 1 : Math.min(1, (now - t0) / TINT_MS);
      const eased = 1 - (1 - p) ** 3;
      const next =
        p === 1 ? target : from.map((c, i) => mixHex(c, target[i], eased));
      current.current = next;
      setColors(next);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  return colors;
};

/**
 * Section links navigate without Next's scroll-to-segment. The hero lives in
 * the layout, so the changed segment is the page *below* it, and Next would
 * scroll straight past the hero to reach it. Instead: keep the hero, glide to
 * the top, and let the re-tint carry the change.
 *
 * Capture phase, so this runs before `next/link`, which skips its own
 * navigation when the event arrives `defaultPrevented`.
 */
const useSectionNavigation = () => {
  const router = useRouter();

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      )
        return;

      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.hasAttribute("download")) return;
      if (a.target && a.target !== "_self") return;

      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (!sectionRoot(url.pathname)) return;
      if (url.pathname === window.location.pathname) return;

      e.preventDefault();
      router.push(url.pathname + url.search + url.hash, { scroll: false });
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: reduce ? "instant" : "smooth" });
    };

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [router]);
};

/**
 * The site's one hero, mounted in the (site) layout so it survives
 * navigation. Every section landing page shares it: same field, same layout,
 * same type. Changing section re-tints the field and morphs the title — the
 * name on the home page literally scrambles into "Writing".
 *
 * Also renders the `data-section` marker on every page (detail pages
 * included) that globals.css keys the site accent off.
 */
export const SectionHero = ({ site }: { site: HeroSite }) => {
  const pathname = usePathname();
  const section = sectionFor(pathname);
  const root = sectionRoot(pathname);
  useSectionNavigation();

  return (
    <>
      <span hidden data-section={section} />
      {/* About opts out of the shared glyph field: that page has its own
          hero — the 3D writing room — and two GPU surfaces on one screen
          would blow the one-surface-per-viewport budget in PLAN.md. */}
      {root && root !== "about" ? <Hero id={root} site={site} /> : null}
    </>
  );
};

const Hero = ({ id, site }: { id: SectionId; site: HeroSite }) => {
  const colors = useTweenedPalette(SECTIONS[id].tone.field);
  const copy = copyFor(id, site);

  // The swap animation only plays after a section change: on first load the
  // tagline is the LCP element and must paint immediately.
  const [prevId, setPrevId] = useState(id);
  const [moved, setMoved] = useState(false);
  if (id !== prevId) {
    setPrevId(id);
    setMoved(true);
  }
  const swap = moved ? "animate-[hero-swap_700ms_var(--ease-out-expo)_both]" : "";

  return (
    <section className="relative isolate flex min-h-[92svh] flex-col justify-end overflow-hidden">
      <WebGLSurface
        className="absolute inset-0 -z-10"
        // Static gradient stand-in for reduced-motion users and pre-mount.
        fallback={
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(120% 80% at 50% 0%, ${colors[0]} 0%, color-mix(in srgb, ${colors[0]} 35%, #07080a) 35%, #07080a 72%)`,
            }}
          />
        }
      >
        <GradientASCII
          colors={colors}
          // Capped below a retina screen's 2×: the field is several
          // full-screen passes, and 1.5× is ~44% fewer pixels for glyphs
          // that still read crisp at this cell size.
          dpr={Math.min(typeof window === "undefined" ? 1 : window.devicePixelRatio || 1, 1.5)}
          shape="horizon"
          characters={GLYPH_RAMP}
          cellSize={18}
          density={0.8}
          glyphOpacity={1}
          gradientOpacity={1}
          scrambleRadius={0.14}
          clickEffect="wave"
        />
      </WebGLSurface>

      {/* Nav scrim. The ASCII field is near-white at the top of the `horizon`
          shape, which leaves the fixed nav unreadable. A short gradient only
          over the top ~140px restores contrast without dimming the field. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-[#07080a]/85 to-transparent"
      />

      <Container className="relative pb-20 md:pb-28">
        <p className="eyebrow mb-6 flex items-center gap-3 !text-white/70">
          <span className="inline-block size-1.5 animate-pulse rounded-full bg-[var(--color-accent-bright)]" />
          <MorphText
            text={copy.eyebrow}
            characters={GLYPH_RAMP}
            speed={24}
            scrambledClassName="text-[var(--color-accent-bright)]"
          />
        </p>

        <h1 className="text-[clamp(2.5rem,8vw,5.5rem)] leading-[0.95] font-medium tracking-[-0.03em] text-white">
          <MorphText
            text={copy.title}
            characters={GLYPH_RAMP}
            speed={34}
            scrambledClassName="text-[var(--color-accent-bright)]/70"
          />
        </h1>

        <div key={id} className={swap}>
          {/* Sans, not serif, deliberately. This is the LCP element, and
              pulling Source Serif 4 onto the critical path for one line cost
              3.2s of render delay on throttled mobile. */}
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/80 md:text-xl">
            {copy.tagline}
          </p>

          <div className="mt-8 flex items-center gap-2 font-mono text-xs text-white/55 md:text-sm">
            <span aria-hidden className="text-[var(--color-accent-bright)]">
              &gt;
            </span>
            {id === "home" ? (
              <RotatingText
                texts={site.roles}
                rotationInterval={2600}
                staggerDuration={0.015}
                splitBy="characters"
                mainClassName="text-[var(--color-accent-bright)]"
                splitLevelClassName="overflow-hidden"
              />
            ) : (
              <span className="text-[var(--color-accent-bright)]">{copy.note}</span>
            )}
          </div>

          {copy.cta ? (
            <a
              href={copy.cta.href}
              target="_blank"
              rel="noreferrer"
              className="mt-8 inline-block border border-white/20 px-5 py-2.5 font-mono text-xs text-white transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent-bright)]"
            >
              {copy.cta.label}
            </a>
          ) : null}
        </div>
      </Container>

      {/* Scroll affordance */}
      <div className="pointer-events-none absolute bottom-6 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 md:flex">
        <span className="font-mono text-[10px] tracking-[0.2em] text-white/35">
          SCROLL
        </span>
        <span className="block h-8 w-px animate-pulse bg-gradient-to-b from-white/40 to-transparent" />
      </div>
    </section>
  );
};
