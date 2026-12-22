"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { WritingRoomApi, WritingRoomOptions } from "./writing-room";

/**
 * The low-poly bedroom that anchors the About page.
 *
 * `writing-room.js` is a vendored, framework-free ES module that draws
 * everything in code (no models, no textures on disk) and pulls in `three`
 * plus three addons. That's ~700KB of module graph nothing else on the site
 * needs, and it touches `matchMedia` and WebGL the moment it's imported — so
 * it is loaded with a dynamic `import()` inside an effect, after an idle
 * tick, rather than being part of the page bundle.
 *
 * The module runs its own IntersectionObserver and `visibilitychange`
 * handling, so it parks itself when off screen or in a hidden tab, and shows
 * a still first draft under `prefers-reduced-motion`. If WebGL is
 * unavailable the host is hidden and the page reads on without it.
 */
export const WritingRoom = ({
  className = "",
  openHref = "/writing",
  options,
}: {
  className?: string;
  /** Where a second click on the monitor goes. */
  openHref?: string;
  options?: WritingRoomOptions;
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  // Kept in a ref so changing options never tears the scene down and
  // rebuilds it — a full rebuild is tens of milliseconds of geometry work.
  const latest = useRef({ openHref, options });
  useEffect(() => {
    latest.current = { openHref, options };
  }, [openHref, options]);

  const router = useRouter();

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let room: WritingRoomApi | null = null;
    let cancelled = false;

    const start = async () => {
      try {
        const { createWritingRoom } = await import("./writing-room");
        if (cancelled) return;
        room = createWritingRoom(host, {
          onOpen: () => router.push(latest.current.openHref),
          ...latest.current.options,
        });
      } catch (error) {
        console.error(error);
        if (!cancelled) setFailed(true);
      }
    };

    // Building the room is a long block of geometry and texture work; one
    // idle tick keeps it off the critical path for the text above it.
    const supportsIdle = typeof window.requestIdleCallback === "function";
    const handle: number = supportsIdle
      ? window.requestIdleCallback(() => void start(), { timeout: 1200 })
      : window.setTimeout(() => void start(), 240);

    return () => {
      cancelled = true;
      if (supportsIdle) window.cancelIdleCallback(handle);
      else window.clearTimeout(handle);
      room?.dispose();
    };
  }, [router]);

  if (failed) return null;

  return (
    <div
      ref={hostRef}
      role="img"
      aria-label="Low-poly bedroom where a 90s computer is typing. Drag to turn it, click the monitor to read along, click the lamp for night."
      className={className}
    />
  );
};

export default WritingRoom;
