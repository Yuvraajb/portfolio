import { getSite } from "@/app/lib/content";
import getMetadata from "@/app/lib/metadata";
import { Container, Section } from "@/components/layout-primitives";
import { WritingRoom } from "@/components/writing-room";

export const metadata = getMetadata({
  title: "About",
  path: "/about",
  description:
    "Yuvraaj Bhatter — Computer Science at Santa Clara University, building at the intersection of AI, iOS, and quantitative finance.",
});

/** Hand-maintained; short enough that a CMS would be overhead. */
const TIMELINE = [
  {
    year: "2026",
    title: "Swift Student Challenge Winner",
    detail: "One of 350 winners worldwide. Three days at Apple Park for WWDC '26.",
  },
  {
    year: "2026",
    title: "1st Place, Hack4Humanity",
    detail: "ElevenLabs track, for CRIS.ai — a real-time AI crisis response system.",
  },
  {
    year: "2025",
    title: "3rd Place, AWS × INRIX Hackathon",
    detail: "AI for Scalable Solutions track, against 254 participants.",
  },
  {
    year: "2025",
    title: "Quantitative research",
    detail: "Mean-reversion backtesting, market-regime modelling, trading agents.",
  },
  {
    year: "2024",
    title: "Computer Science, Santa Clara University",
    detail: "Where the AI, iOS, and quant threads started converging.",
  },
];

export default async function AboutPage() {
  const site = await getSite();
  const paragraphs = site.bio.split("\n\n");

  return (
    <>
      {/*
        About runs its own hero: the writing room instead of the glyph field
        every other section shares (see section-hero.tsx). The room is the
        page's one GPU surface, so it gets the whole first screen, and the
        copy reads underneath it.

        `pt-16` clears the fixed nav, which the shared hero used to sit under.
      */}
      <section className="flex min-h-[88svh] flex-col justify-center pt-16">
        <Container>
          <WritingRoom className="mx-auto h-[clamp(300px,52svh,620px)] w-full max-w-[920px]" />
          <p className="mt-2 text-center font-mono text-[10px] tracking-[0.18em] text-[var(--color-faint)] uppercase">
            Drag to turn
          </p>
        </Container>
      </section>

      <Section className="pt-6 md:pt-10">
        <Container>
          <div className="mx-auto max-w-[62ch]">
            <p className="eyebrow mb-6 flex items-center justify-center gap-3">
              <span className="inline-block size-1.5 animate-pulse rounded-full bg-[var(--color-accent-bright)]" />
              Who I am
            </p>
            <h1 className="mb-10 text-center text-[clamp(2.25rem,6vw,4rem)] leading-[0.95] font-medium tracking-[-0.03em] text-[var(--color-ink)]">
              About
            </h1>

            <div className="prose-content">
              {paragraphs.map((paragraph, i) => (
                <p key={paragraph.slice(0, 40)}>
                  {paragraph}
                  {/* Typewriter caret, on the last line only — the copy reads
                      as something still being typed on the screen above. */}
                  {i === paragraphs.length - 1 ? (
                    <span
                      aria-hidden
                      className="ml-1 inline-block h-[1.05em] w-[0.55ch] translate-y-[0.16em] animate-[caret-blink_1.05s_steps(1,end)_infinite] bg-[var(--color-accent-bright)] motion-reduce:animate-none"
                    />
                  ) : null}
                </p>
              ))}
            </div>

            <h2 className="eyebrow mt-16 mb-4">Elsewhere</h2>
            <ul className="flex flex-col">
              {site.social.map((link) => (
                <li key={link.url}>
                  <a
                    href={link.url}
                    target={link.url.startsWith("http") ? "_blank" : undefined}
                    rel="noreferrer"
                    className="group flex items-center justify-between border-b border-[var(--color-line)] py-2.5 font-mono text-xs text-[var(--color-muted)] transition-colors hover:text-[var(--color-ink)]"
                  >
                    {link.label}
                    <span className="text-[var(--color-faint)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-accent-bright)]">
                      ↗
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </Container>
      </Section>

      <Section className="border-t border-[var(--color-line)]">
        <Container>
          <h2 className="eyebrow mb-10">Timeline</h2>
          <ol className="flex flex-col">
            {TIMELINE.map((entry) => (
              <li
                key={`${entry.year}-${entry.title}`}
                className="grid gap-2 border-b border-[var(--color-line)] py-6 md:grid-cols-[100px_1fr] md:gap-8"
              >
                <span className="font-mono text-[11px] text-[var(--color-accent)] md:pt-1">
                  {entry.year}
                </span>
                <span className="flex flex-col gap-1">
                  <span className="text-[var(--color-ink)]">{entry.title}</span>
                  <span className="text-sm text-[var(--color-muted)]">
                    {entry.detail}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </Container>
      </Section>
    </>
  );
}
