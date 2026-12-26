import * as React from "react";

import {
  animateFromTo,
  killEngineTweens,
  setFrame,
  type AnimationEngine,
  type EngineRuntimes,
} from "@/the-kit/lib/animation";

/** Cap designs for `instrument` skin (`Fader` and `Slider` default handle). */
export type FaderCapStyle = "sculpted" | "flat" | "block" | "t-bar" | "line" | "dome" | "clear";
/** Cap material override; `theme` follows the preset's Control material. */
export type FaderMaterial = "theme" | "metal" | "plastic" | "rubber" | "glass";
/** Cap color preset: the material's own, dark, light, or the theme signal color. */
export type FaderCapColor = "default" | "dark" | "light" | "signal";

export const DEFAULT_CAP_STYLE: FaderCapStyle = "sculpted";

export const FADER_CAP_STYLES: readonly FaderCapStyle[] = [
  "sculpted",
  "flat",
  "block",
  "t-bar",
  "line",
  "dome",
  "clear",
];

export interface CapSizeRange {
  default: number;
  min: number;
  max: number;
}

/** Per-design cap width ranges (across travel, px) for Fader. */
export const FADER_CAP_WIDTHS: Record<FaderCapStyle, CapSizeRange> = {
  sculpted: { default: 48, min: 32, max: 56 },
  flat: { default: 40, min: 24, max: 48 },
  block: { default: 48, min: 32, max: 56 },
  "t-bar": { default: 56, min: 40, max: 64 },
  line: { default: 52, min: 32, max: 60 },
  dome: { default: 32, min: 24, max: 40 },
  clear: { default: 48, min: 32, max: 56 },
};

/** Per-design cap length ranges (along travel, px) for Fader. */
export const FADER_CAP_LENGTHS: Record<FaderCapStyle, CapSizeRange> = {
  sculpted: { default: 28, min: 20, max: 36 },
  flat: { default: 24, min: 16, max: 32 },
  block: { default: 24, min: 16, max: 32 },
  "t-bar": { default: 32, min: 24, max: 40 },
  line: { default: 8, min: 4, max: 12 },
  dome: { default: 32, min: 24, max: 40 },
  clear: { default: 28, min: 20, max: 32 },
};

/** Per-design thumb width ranges (across travel, px) for Slider. */
export const SLIDER_CAP_WIDTHS: Record<FaderCapStyle, CapSizeRange> = {
  sculpted: { default: 24, min: 20, max: 28 },
  flat: { default: 20, min: 16, max: 24 },
  block: { default: 24, min: 20, max: 28 },
  "t-bar": { default: 28, min: 24, max: 32 },
  line: { default: 24, min: 20, max: 28 },
  dome: { default: 24, min: 20, max: 28 },
  clear: { default: 24, min: 20, max: 28 },
};

/** Per-design thumb length ranges (along travel, px) for Slider. */
export const SLIDER_CAP_LENGTHS: Record<FaderCapStyle, CapSizeRange> = {
  sculpted: { default: 16, min: 12, max: 20 },
  flat: { default: 20, min: 16, max: 24 },
  block: { default: 16, min: 12, max: 20 },
  "t-bar": { default: 8, min: 4, max: 12 },
  line: { default: 8, min: 4, max: 12 },
  dome: { default: 24, min: 20, max: 28 },
  clear: { default: 16, min: 12, max: 20 },
};

/** Clamp a dimension to its design's allowed bounds and snap to the 4 px grid. */
export function clampCapGrid4(value: number, range: CapSizeRange): number {
  if (!Number.isFinite(value)) return range.default;
  const clamped = Math.min(range.max, Math.max(range.min, value));
  const snapped = Math.round(clamped / 4) * 4;
  return Math.min(range.max, Math.max(range.min, snapped));
}

export interface CapLookOptions {
  capStyle?: FaderCapStyle;
  material?: FaderMaterial;
  highlight?: number;
  capWidth?: number;
  capLength?: number;
  target?: "fader" | "slider";
}

/**
 * Builds root inline custom properties only for explicitly passed cap overrides so theme and
 * wrapper tokens continue to win when props are omitted.
 */
export function capMaterialStyle({
  capStyle = DEFAULT_CAP_STYLE,
  material,
  highlight,
  capWidth,
  capLength,
  target = "fader",
}: CapLookOptions): React.CSSProperties {
  const style: Record<string, string> = {};
  if (material && material !== "theme") {
    style["--mat-control-fill"] = `var(--mat-${material}-fill)`;
    style["--mat-control-rim"] = `var(--mat-${material}-rim)`;
    style["--mat-control-specular"] = `var(--mat-${material}-specular)`;
    style["--mat-control-grain"] = material === "metal" ? "var(--mat-metal-grain)" : "none";
  }
  if (highlight !== undefined && Number.isFinite(highlight)) {
    style["--fader-highlight"] = String(Math.min(2, Math.max(0, highlight)));
  }
  if (capWidth !== undefined) {
    const widths = target === "slider" ? SLIDER_CAP_WIDTHS : FADER_CAP_WIDTHS;
    style["--fader-cap-width"] = `${clampCapGrid4(capWidth, widths[capStyle])}px`;
  }
  if (capLength !== undefined) {
    const lengths = target === "slider" ? SLIDER_CAP_LENGTHS : FADER_CAP_LENGTHS;
    style["--fader-cap-length"] = `${clampCapGrid4(capLength, lengths[capStyle])}px`;
  }
  return style as React.CSSProperties;
}

const CAP_EASE_OUT = "cubic-bezier(0.16, 1, 0.3, 1)";
const HOVER_IN_MS = 180;
const HOVER_OUT_MS = 220;
const DRAG_IN_MS = 120;
const DRAG_OUT_MS = 220;

function readElementOpacity(element: HTMLElement, fallback: number): number {
  const raw = getComputedStyle(element).opacity;
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function tweenOpacity(
  engine: AnimationEngine,
  runtimes: EngineRuntimes,
  element: HTMLElement | null,
  from: number,
  to: number,
  duration: number,
  instant: boolean,
) {
  if (!element) return;
  if (instant || Math.abs(from - to) < 0.001) {
    setFrame(engine, runtimes, element, { opacity: to });
    return;
  }
  animateFromTo(
    engine,
    runtimes,
    element,
    { opacity: from },
    { opacity: to },
    { duration, ease: CAP_EASE_OUT },
  );
}

/**
 * Drives the cap hover/drag sheen (`opacity: 0 <-> 1`) and cast shadow (`opacity: 1 <-> 0.35`)
 * across all five animation engines and reduced motion.
 */
export function useFaderCapMotion({
  sheenRef,
  castRef,
  hovered,
  dragging,
  disabled,
  engine,
  runtimes,
  reduceMotion,
}: {
  sheenRef: React.RefObject<HTMLElement | null>;
  castRef?: React.RefObject<HTMLElement | null>;
  hovered: boolean;
  dragging: boolean;
  disabled: boolean;
  engine: AnimationEngine;
  runtimes: EngineRuntimes;
  reduceMotion: boolean;
}) {
  const initializedRef = React.useRef(false);
  const sheenOpacityRef = React.useRef(0);
  const castOpacityRef = React.useRef(1);

  React.useLayoutEffect(() => {
    const sheen = sheenRef.current;
    const cast = castRef?.current ?? null;
    const sheenTarget = !disabled && (hovered || dragging) ? 1 : 0;
    const castTarget = !disabled && dragging ? 0.35 : 1;

    if (!initializedRef.current) {
      initializedRef.current = true;
      sheenOpacityRef.current = sheenTarget;
      castOpacityRef.current = castTarget;
      if (sheen) setFrame(engine, runtimes, sheen, { opacity: sheenTarget });
      if (cast) setFrame(engine, runtimes, cast, { opacity: castTarget });
      return;
    }

    const fromSheen = sheen ? readElementOpacity(sheen, sheenOpacityRef.current) : sheenTarget;
    const fromCast = cast ? readElementOpacity(cast, castOpacityRef.current) : castTarget;
    const prevSheenTarget = sheenOpacityRef.current;
    const prevCastTarget = castOpacityRef.current;
    sheenOpacityRef.current = sheenTarget;
    castOpacityRef.current = castTarget;

    if (sheen && prevSheenTarget !== sheenTarget) {
      const duration = dragging ? DRAG_IN_MS : sheenTarget === 1 ? HOVER_IN_MS : HOVER_OUT_MS;
      tweenOpacity(engine, runtimes, sheen, fromSheen, sheenTarget, duration, reduceMotion);
    } else if (sheen && reduceMotion) {
      setFrame(engine, runtimes, sheen, { opacity: sheenTarget });
    }

    if (cast && prevCastTarget !== castTarget) {
      const duration = dragging ? DRAG_IN_MS : DRAG_OUT_MS;
      tweenOpacity(engine, runtimes, cast, fromCast, castTarget, duration, reduceMotion);
    } else if (cast && reduceMotion) {
      setFrame(engine, runtimes, cast, { opacity: castTarget });
    }
  }, [castRef, disabled, dragging, engine, hovered, reduceMotion, runtimes, sheenRef]);

  React.useEffect(() => {
    const sheen = sheenRef.current;
    const cast = castRef?.current ?? null;
    return () => {
      killEngineTweens(runtimes, sheen, cast);
    };
  }, [castRef, runtimes, sheenRef]);
}
