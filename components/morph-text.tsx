"use client";

import { useEffect, useRef, useState } from "react";

type Glyph = { c: string; scrambled: boolean };

const settled = (text: string): Glyph[] =>
  text.split("").map((c) => ({ c, scrambled: false }));

/**
 * Text that morphs into its next value through random glyphs, resolving
 * left to right. Unlike `DecryptedText`, which decrypts one fixed string, this
 * carries whatever is on screen into whatever comes next — so "Yuvraaj
 * Bhatter" can dissolve straight into "Writing" without a cut.
 *
 * The real text is always in the DOM for screen readers and crawlers; only
 * the visual layer scrambles.
 */
export const MorphText = ({
  text,
  characters,
  /** Milliseconds per frame. */
  speed = 32,
  /** Roughly how many frames a full morph takes, whatever the length. */
  frames = 16,
  scrambledClassName = "",
}: {
  text: string;
  characters: string;
  speed?: number;
  frames?: number;
  scrambledClassName?: string;
}) => {
  const [glyphs, setGlyphs] = useState<Glyph[]>(() => settled(text));
  const shown = useRef(text);

  useEffect(() => {
    const from = shown.current;
    shown.current = text;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pool = characters.replace(/\s/g, "");
    const length = Math.max(from.length, text.length);
    // Reduced motion resolves on the first tick: no scramble frames at all.
    const perFrame = reduce ? length : Math.max(1, Math.ceil(length / frames));
    let revealed = 0;

    const id = window.setInterval(() => {
      revealed += perFrame;
      if (revealed >= length) {
        window.clearInterval(id);
        setGlyphs(settled(text));
        return;
      }

      const next: Glyph[] = [];
      for (let i = 0; i < length; i++) {
        if (i < revealed) {
          // Past the end of the new text: the old tail simply drops away.
          if (i < text.length) next.push({ c: text[i], scrambled: false });
          continue;
        }
        const base = text[i] ?? from[i];
        next.push(
          base === " "
            ? { c: " ", scrambled: false }
            : {
                c: pool[Math.floor(Math.random() * pool.length)],
                scrambled: true,
              },
        );
      }
      setGlyphs(next);
    }, speed);

    return () => window.clearInterval(id);
  }, [text, characters, speed, frames]);

  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="whitespace-pre-wrap">
        {glyphs.map((g, i) =>
          g.scrambled ? (
            <span key={i} className={scrambledClassName}>
              {g.c}
            </span>
          ) : (
            g.c
          ),
        )}
      </span>
    </>
  );
};
