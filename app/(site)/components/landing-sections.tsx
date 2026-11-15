"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import AnimatedContent from "@/components/AnimatedContent";
import LogoLoop from "@/components/LogoLoop";
import AxialBeam from "@/components/AxialBeam";
import SlingButton from "@/components/SlingButton";
import { HugeiconsIcon } from "@hugeicons/react";
import { MailSend02Icon } from "@hugeicons/core-free-icons";
import { WebGLSurface } from "@/components/webgl-surface";
import { WorkReveal } from "./work-reveal";

// three.js and a canvas-drawn texture: client-only, and off the critical path.
const DraftSheet = dynamic(
  () => import("./draft-sheet").then((m) => m.DraftSheet),
  { ssr: false },
);
import { ContributionHeatmap } from "@/components/contribution-heatmap";
import {
  Container,
  Section,
  SectionHeading,
} from "@/components/layout-primitives";
import type { Book, PostSummary, Project } from "@/app/lib/content/types";
import type { ContributionCalendar } from "@/app/lib/sources/github-contributions";
import { formatDateShort } from "@/app/utils/format-date";

/** Tech marquee — a quiet band of capability between hero and content. */
export const StackMarquee = ({ stack }: { stack: string[] }) => (
  <div className="border-y border-[var(--color-line)] bg-[var(--color-surface)]/40 py-5">
    <LogoLoop
      logos={stack.map((tech) => ({
        node: (
          <span className="px-6 font-mono text-sm whitespace-nowrap text-[var(--color-faint)]">
            {tech}
          </span>
        ),
        title: tech,
      }))}
      speed={40}
      logoHeight={20}
      gap={0}
      pauseOnHover
      fadeOut
      fadeOutColor="#07080a"
      ariaLabel="Technologies I work with"
    />
  </div>
);

/** Selected work — hover-reveal rail: names left, generated art right. */
export const FeaturedWork = ({
  projects,
  contributions,
}: {
  projects: Project[];
  /** Null when GITHUB_TOKEN is unset or the API failed — section just omits it. */
  contributions: ContributionCalendar | null;
}) => (
  <Section id="work">
    <Container>
      <SectionHeading
        index="01"
        eyebrow="Selected work"
        title="Things I've built."
        action={
          <Link
            href="/work"
            className="font-mono text-xs text-[var(--color-muted)] transition-colors hover:text-[var(--color-accent-bright)]"
          >
            All work →
          </Link>
        }
      />
      {contributions ? (
        <ContributionHeatmap data={contributions} />
      ) : null}

      <WorkReveal projects={projects} />
    </Container>
  </Section>
);

/** Writing teaser — a dense list, dates right-aligned, mono throughout. */
export const WritingTeaser = ({ posts }: { posts: PostSummary[] }) => {
  if (posts.length === 0) return null;

  return (
    <Section id="writing">
      <Container>
        <SectionHeading
          index="02"
          eyebrow="Writing"
          title="Notes on what I'm building and learning."
          action={
            <Link
              href="/writing"
              className="font-mono text-xs text-[var(--color-muted)] transition-colors hover:text-[var(--color-accent-bright)]"
            >
              All writing →
            </Link>
          }
        />

        <div className="grid items-center gap-12 lg:grid-cols-[1fr_320px]">
          <ul className="border-t border-[var(--color-line)]">
            {posts.map((post, i) => (
              // AnimatedContent renders a <div>, so it has to live *inside* the
              // <li> — wrapping the <li> would put a div between <ul> and <li>
              // and break the list semantics screen readers rely on.
              <li key={post.slug}>
                <AnimatedContent distance={24} delay={i * 0.06}>
                  <Link
                    href={post.remoteUrl ?? `/writing/${post.slug}`}
                    target={post.remoteUrl ? "_blank" : undefined}
                    rel={post.remoteUrl ? "noreferrer" : undefined}
                    className="group flex items-baseline justify-between gap-6 border-b border-[var(--color-line)] py-5 transition-colors hover:border-[var(--color-line-bright)]"
                  >
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="truncate text-base text-[var(--color-ink)] transition-colors group-hover:text-[var(--color-accent-bright)]">
                        {post.title}
                      </span>
                      {post.description ? (
                        <span className="line-clamp-1 text-sm text-[var(--color-muted)]">
                          {post.description}
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-[var(--color-faint)]">
                      {formatDateShort(post.date)}
                      {post.remoteUrl ? " ↗" : ""}
                    </span>
                  </Link>
                </AnimatedContent>
              </li>
            ))}
          </ul>

          <DraftSheet />
        </div>
      </Container>
    </Section>
  );
};

/** Bookshelf teaser — covers only; the full shelf lives on its own page. */
export const BookshelfTeaser = ({ books }: { books: Book[] }) => {
  if (books.length === 0) return null;

  return (
    <Section id="reading">
      <Container>
        <SectionHeading
          index="03"
          eyebrow="Bookshelf"
          title="What I'm reading."
          action={
            <Link
              href="/bookshelf"
              className="font-mono text-xs text-[var(--color-muted)] transition-colors hover:text-[var(--color-accent-bright)]"
            >
              Full shelf →
            </Link>
          }
        />

        <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">
          {books.slice(0, 6).map((book, i) => (
            <AnimatedContent
              key={book.link ?? book.title}
              distance={30}
              delay={i * 0.06}
            >
              <a
                href={book.link}
                target="_blank"
                rel="noreferrer"
                className="group block"
              >
                <div className="relative aspect-2/3 overflow-hidden border border-[var(--color-line)] bg-[var(--color-surface)]">
                  {book.cover ? (
                    // Goodreads CDN covers; plain <img> keeps remote-host
                    // config out of the critical path.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={book.cover}
                      alt=""
                      loading="lazy"
                      className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : null}
                </div>
                <p className="mt-2 line-clamp-2 font-mono text-[11px] leading-snug text-[var(--color-muted)]">
                  {book.title}
                </p>
              </a>
            </AnimatedContent>
          ))}
        </div>
      </Container>
    </Section>
  );
};

/** The email a visitor starts from — structure to fill in, not words to keep. */
const EMAIL_SUBJECT = "Saw your site, let's talk";
const EMAIL_BODY = `Hi Yuvraaj,

I came across your website and wanted to reach out.

A little about me:
[who you are and what you're working on]

What I'd love to talk about:
[an internship, a collaboration, a project, or just saying hi]

Best,
[your name]
[a link to your work, LinkedIn, or GitHub]
`;

const mailtoDraft = (email: string) =>
  `mailto:${email}?subject=${encodeURIComponent(EMAIL_SUBJECT)}&body=${encodeURIComponent(EMAIL_BODY)}`;

/**
 * The site's closing frame. Light rising from the footer's top rule — the
 * same horizon the landing hero opens on, seen from the other side — so the
 * page ends where it began. Full-bleed, and pulled down onto the footer so
 * the rule reads as the horizon the rays come up from.
 */
export const ContactBand = ({ email }: { email: string }) => (
  <section
    id="contact"
    className="relative isolate -mb-32 flex min-h-[86svh] flex-col justify-center overflow-x-clip py-28"
  >
    {/* The light runs just past the section's edge and fades to black there,
        so the two read as one surface — and is fully dark before the
        footer's links begin, so they sit on a clean ground. */}
    <WebGLSurface
      className="absolute inset-x-0 top-0 -bottom-16 -z-10 [mask-image:linear-gradient(to_bottom,black_0%,black_62%,transparent_100%)]"
      fallback={
        <div className="absolute inset-0 bg-[radial-gradient(70%_60%_at_50%_100%,rgba(59,130,246,0.35),rgba(30,63,216,0.08)_55%,transparent)]" />
      }
    >
      {/* React Bits Pro's "Violet" preset as tuned on the docs page, in
          the site's blue. */}
      <AxialBeam
        className="size-full"
        colors={["#1e3fd8", "#3b82f6", "#7dd3fc", "#f6f8ff"]}
        backgroundColor="transparent"
        originX={0.48}
        originY={-0.79}
        angle={0}
        tilt={20}
        spread={34}
        rays={10}
        rayWidth={2.75}
        reach={1.1}
        swing={1}
        flicker={0.23}
        haze={1.2}
        intensity={1}
        speed={2.1}
        interactive
        cursorBoost={3}
        cursorWidth={5}
        grain={0}
        seed={0}
      />
    </WebGLSurface>

    {/* Feathers the top so the light emerges from the page, not a box. */}
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-40 bg-gradient-to-b from-[var(--color-bg)] to-transparent"
    />

    <Container className="relative text-center">
      {/* A soft pool of dark behind the copy: the core of the beam runs
          straight up the middle, and the text has to stay readable on it. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -inset-y-16 -z-10 bg-[radial-gradient(closest-side,rgba(7,8,10,0.7),transparent)]"
      />
      <h2 className="mx-auto max-w-2xl text-3xl font-medium tracking-tight text-[var(--color-ink)] md:text-5xl">
        Building something interesting?
      </h2>
      <p className="mx-auto mt-4 max-w-md text-[var(--color-muted)]">
        I&rsquo;m open to internships, collaborations, and conversations about
        anything at the edge of AI and good software.
      </p>

      {/* Pull back and let go — or just tap. The mail client opens once the
          shot has landed, so the launch is seen rather than cut off. */}
      <div className="mt-20 flex flex-col items-center gap-6">
        <SlingButton
          onSend={() => {
            window.setTimeout(() => {
              window.location.href = mailtoDraft(email);
            }, 450);
          }}
          size={64}
          // More room to pull and a livelier snap back: a longer band, a
          // springier pad, and a wider, farther burst on release.
          maxPull={260}
          armAt={64}
          launchSpeed={3400}
          recoil={0.62}
          flight={240}
          particles={24}
          spread={80}
          padColor="#f6f8ff"
          iconColor="#07080a"
          accentColor="#7dd3fc"
          wellColor="rgba(255,255,255,0.07)"
          bandColor="#3b82f6"
          ariaLabel="Shoot me an email"
          // The vendored root writes `[height:var(--sl-size)]` directly
          // against a template expression, so Tailwind's scanner never
          // generates it and the button collapses to 0px tall. Naming the
          // class here gets it generated.
          className="[height:var(--sl-size)]"
        >
          <HugeiconsIcon icon={MailSend02Icon} size={26} strokeWidth={2} />
        </SlingButton>
        <p className="font-mono text-xs tracking-[0.18em] text-white/75 uppercase">
          Shoot me an email
        </p>
      </div>
    </Container>
  </section>
);
