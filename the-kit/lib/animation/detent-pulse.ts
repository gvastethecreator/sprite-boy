import { rubberBand } from "@ui-sdk/react/gesture";
import { dispatchAnimation, killEngineTweens, onNextFrame, type EngineRuntimes } from "./hooks";
import { DEFAULT_MOTION } from "./motion";
import { animateFromTo } from "./tween";
import type { AnimationEngine } from "./types";

/** A cancelled fade can leave its last painted frame on the detent. */
export function clearDetentPulses<K>(
  runtimes: EngineRuntimes,
  frames: Map<K, number>,
  ...lights: (HTMLElement | SVGElement)[]
) {
  for (const frame of frames.values()) cancelAnimationFrame(frame);
  frames.clear();
  killEngineTweens(runtimes, ...lights);
  for (const light of lights) {
    light.style.transition = "none";
    light.style.opacity = "0";
    light.style.transform = "scale(1)";
  }
}

// GSAP also writes the independent transform properties. Leave unrelated styles alone.
const limitStyles = [
  "transform",
  "transformOrigin",
  "transformBox",
  "transition",
  "translate",
  "rotate",
  "scale",
] as const;

type LimitPulseOptions = {
  engine: AnimationEngine;
  runtimes: EngineRuntimes;
  element: HTMLElement | SVGElement | null | undefined;
  reduceMotion: boolean;
  /** Which end was hit; the squeeze leans toward it on `axis`. */
  edge: "min" | "max";
  /** Axis the value travels on. `radial` squeezes evenly (dials, pads). Default: `radial`. */
  axis?: "x" | "y" | "radial";
};

/**
 * Elastic bounce for a value that hits `min` or `max`: the part compresses against the stop,
 * then springs back on the selected engine. Plays once per hit, never while the value travels,
 * and does nothing under reduced motion (the stop itself is the cue). The squeeze is written as
 * the element's own `transform`, so pass an element that no engine positions with a transform
 * (the face of a cap, not the cap that travels).
 */
export function pulseLimit({
  engine,
  runtimes,
  element,
  reduceMotion,
  edge,
  axis = "radial",
}: LimitPulseOptions) {
  if (!element) return;
  if (runtimes.limitPulses?.has(element)) killEngineTweens(runtimes, element);
  if (reduceMotion || !element.isConnected) return;
  const pulses = (runtimes.limitPulses ??= new Map());
  const { style } = element;
  const original: Record<string, string> = {};
  for (const name of limitStyles) original[name] = style[name];
  let timer: number | undefined;
  const restore = () => {
    pulses.delete(element);
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
    Object.assign(style, original);
  };
  const origins = {
    x: ["0% 50%", "100% 50%"],
    y: ["50% 100%", "50% 0%"],
    radial: ["50% 50%", "50% 50%"],
  };
  element.style.transformBox = "fill-box";
  element.style.transformOrigin = origins[axis][edge === "max" ? 1 : 0]!;
  killEngineTweens(runtimes, element);
  const scale = axis === "radial" ? 0.94 : 0.9;
  dispatchAnimation("css", runtimes, [{ element, props: { scale, transition: "none" } }], {
    duration: 0,
  });
  // Commit the compressed start before the release, as the detent light does.
  const frame = onNextFrame(() => {
    if (!element.isConnected) return restore();
    // Share the engine handles but keep this pulse's own release (including the deferred
    // CSS write) from cancelling itself. A new external tween still takes ownership.
    const release = { ...runtimes, limitPulses: undefined };
    if (engine !== "css") element.style.transition = "none";
    // From a stated start: GSAP and Motion remember the 1 that the last cue ended on.
    animateFromTo(engine, release, element, { scale }, { scale: 1 }, { ease: "spring" });
    const duration = (runtimes.timing ?? DEFAULT_MOTION).springDurationMs;
    timer = window.setTimeout(() => killEngineTweens(runtimes, element), duration + 40);
  });
  pulses.set(element, restore);
}

/**
 * Rubber-band offset for a drag past a range end: `excess` is the signed travel past the end as a
 * ratio of the track (`onOvershoot`), `travelPx` the pixel length of that track, `reach` the most
 * the part may show. The offset resists more the further the drag goes, like an iOS scroll edge.
 */
export function rubberOffset(excess: number, travelPx: number, reach: number) {
  const past = Math.abs(excess) * Math.max(1, travelPx);
  return past === 0 ? 0 : Math.sign(excess) * rubberBand(past, reach);
}
