/**
 * Hand-written types for the vendored `writing-room.js`, which ships as a
 * plain ES module. Declaring the surface here keeps the source byte-for-byte
 * as delivered, so re-dropping a new build never conflicts.
 */

export type WritingRoomDraft = {
  /** Filename shown in the title bar, e.g. `ABOUT.TXT`. */
  file: string;
  /** Printable ASCII only; ~23 characters a line, scrolls after 8. */
  text: string;
};

export interface WritingRoomOptions {
  drafts?: WritingRoomDraft[];
  /** Start at night with the desk lamp on. */
  night?: boolean;
  /** Second click on the monitor (or the first, if `zoomOnClick` is false). */
  onOpen?: (() => void) | null;
  zoomOnClick?: boolean;
  floatingPages?: boolean;
  /** Lower to 1.5 if old phones struggle. */
  maxPixelRatio?: number;
}

export interface WritingRoomApi {
  zoomIn(): void;
  zoomOut(): void;
  setNight(night: boolean): void;
  readonly isNight: boolean;
  readonly isZoomed: boolean;
  dispose(): void;
  step(dt: number): void;
}

export function createWritingRoom(
  host: HTMLElement,
  options?: WritingRoomOptions,
): WritingRoomApi;
