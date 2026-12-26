import { resolveAnimateFunction, type EngineRuntimes } from "./hooks";
import { DEFAULT_MOTION } from "./motion";
import type { AnimationEngine } from "./types";

type LoopHandle = { kill?: () => void; cancel?: () => void };

// The travel of the `ui-skeleton-shimmer` keyframes, in percent of the light's width, and its slant.
const FROM = -100;
const TO = 200;
const SKEW = -20;

/**
 * Plays Skeleton's shimmer through an engine other than CSS, and returns its stop. The CSS route is
 * the lights' own `animation`: it plays until this takes over, and again after. Load this module on
 * demand, so a page on the CSS engine never fetches it.
 */
export function playShimmer(
  root: HTMLElement,
  engine: AnimationEngine,
  runtimes: EngineRuntimes,
  duration: number,
) {
  const timing = runtimes.timing ?? DEFAULT_MOTION;
  const ms = timing.scaleDuration(duration);
  const ease = timing.easeFunction;
  const frames = [FROM, TO].map((x) => `translateX(${x}%) skewX(${SKEW}deg)`);
  const gsap = runtimes.gsap.current;
  const motion = runtimes.motion?.current;
  const anime = runtimes.anime.current && resolveAnimateFunction(runtimes.anime.current);
  const play = (element: HTMLElement): unknown => {
    if (engine === "waapi") {
      return element.animate?.(
        frames.map((transform) => ({ transform })),
        { duration: ms, easing: timing.easeCss, iterations: Infinity },
      );
    }
    if (engine === "gsap") {
      // `x: 0`, because GSAP keeps the resting transform of the stylesheet as an offset.
      const end = { x: 0, xPercent: TO, skewX: SKEW, duration: ms / 1000, ease, repeat: -1 };
      return gsap?.fromTo?.(element, { x: 0, xPercent: FROM, skewX: SKEW }, end);
    }
    if (engine === "motion") {
      const options = { duration: ms / 1000, ease: [...timing.config.ease], repeat: Infinity };
      return motion?.animate?.(element, { transform: frames }, options);
    }
    const slant = `${SKEW}deg`;
    return anime?.(element, {
      translateX: [`${FROM}%`, `${TO}%`],
      skewX: [slant, slant],
      duration: ms,
      ease,
      loop: true,
    });
  };
  const elements = [...root.querySelectorAll<HTMLElement>(":scope > .ui-skeleton-solid > span")];
  let handles: unknown[] = [];
  const stop = () => {
    handles.forEach((item, index) => {
      const handle = item as LoopHandle | null | undefined;
      if (handle?.kill) handle.kill();
      else handle?.cancel?.();
      for (const name of ["animation-name", "transform", "translate", "rotate", "scale"]) {
        elements[index]!.style.removeProperty(name);
      }
    });
    handles = [];
  };
  // GSAP and Anime.js write every frame, so a loop nobody sees stops.
  const start = (visible: boolean) => {
    stop();
    if (!visible) return;
    handles = elements.map((element) => {
      element.style.animationName = "none";
      const handle = play(element);
      if (!handle) element.style.removeProperty("animation-name");
      return handle;
    });
  };
  if (typeof IntersectionObserver === "undefined") return stop;
  const observer = new IntersectionObserver((entries) => start(entries.at(-1)!.isIntersecting));
  observer.observe(root);
  return () => {
    observer.disconnect();
    stop();
  };
}
