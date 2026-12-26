import * as React from "react";

import { activePlacements, pending } from "./frame-state";
import {
  commitBeforePaint,
  dispatchAnimation,
  duringFrame,
  killEngineTweens,
  onNextFrame,
  useEngineRuntimes,
  type EngineRuntimes,
} from "./hooks";
import { useAnimationEngine } from "./runtime";
import type { MotionPreference } from "./motion";
import type { AnimationEngine } from "./types";

/** Animated properties, as `dispatchAnimation` takes them. */
export type TweenProps = Record<string, unknown>;

export interface TweenOptions {
  duration?: number;
  ease?: string;
  delay?: number;
}

function writeFrame(
  engine: AnimationEngine,
  runtimes: EngineRuntimes,
  element: Element,
  frame: TweenProps,
) {
  const gsap = engine === "gsap" ? runtimes.gsap.current : null;
  if (gsap?.set) {
    gsap.set(element, { ...frame });
    // Like the other routes: a transition left by a CSS-route tween (one that ran before the
    // runtime loaded) would otherwise drag every GSAP frame behind it.
    (element as HTMLElement).style.transition = "none";
  } else dispatchAnimation("css", runtimes, [{ element, props: { ...frame, transition: "none" } }]);
}

/**
 * Writes a frame at once through the engine that will animate from it. A stopped Motion tween can
 * still render its last value on the next frame, so the frame is written again then, unless an
 * animation has started from it.
 */
export function setFrame(
  engine: AnimationEngine,
  runtimes: EngineRuntimes,
  element: Element,
  frame: TweenProps,
) {
  killEngineTweens(runtimes, element);
  writeFrame(engine, runtimes, element, frame);
  // CSS has no pending engine tick to replay after this synchronous write.
  if (engine === "css") return;
  const token = (pending.get(element) ?? 0) + 1;
  pending.set(element, token);
  if (typeof requestAnimationFrame === "undefined") return;
  requestAnimationFrame(() => {
    if (pending.get(element) === token && activePlacements.get(element)?.canReplay() !== false) {
      writeFrame(engine, runtimes, element, frame);
    }
  });
}

/**
 * Plays `from` to `to` through the selected engine. `dispatchAnimation` starts from the current
 * frame, so this writes `from` first; Motion and Anime.js keep their own transform values, and
 * WAAPI would read `from` back as a matrix (which loses a full turn), so those three also get each
 * property as a `[from, to]` keyframe pair. The tween starts before the next paint.
 */
export function animateFromTo(
  engine: AnimationEngine,
  runtimes: EngineRuntimes,
  element: Element,
  from: TweenProps,
  to: TweenProps,
  options: TweenOptions = {},
) {
  setFrame(engine, runtimes, element, from);
  // The animation takes over from here, so the pending rewrite of `from` is dropped.
  pending.set(element, (pending.get(element) ?? 0) + 1);
  // The CSS route transitions from the computed frame, so `from` is committed before `to` lands.
  // A JS engine whose chunk has not landed yet also takes this route (see dispatchAnimation).
  const cssRoute =
    engine === "css" ||
    (engine === "gsap" && !runtimes.gsap.current) ||
    (engine === "motion" && !runtimes.motion?.current) ||
    (engine === "animejs" && !runtimes.anime.current);
  if (cssRoute) {
    commitBeforePaint(element, () => {
      const run = activePlacements.get(element);
      const write = () => dispatchAnimation(engine, runtimes, [{ element, props: to }], options);
      if (run) run.commitTransition(write);
      else write();
    });
    return;
  }
  // Other engines take explicit `[from, to]` keyframes or set state directly, with no reflow.
  const paired = engine === "motion" || engine === "animejs" || engine === "waapi";
  const props = paired
    ? Object.fromEntries(Object.entries(to).map(([key, value]) => [key, [from[key], value]]))
    : to;
  if (
    engine === "motion" &&
    typeof from.scale === "number" &&
    typeof to.scale === "number" &&
    runtimes.motion?.current?.animate &&
    runtimes.motionHandles
  ) {
    // Motion binds transform values for the lifetime of a node. Keep the same key
    // when this clip or face enters, is selected again, or leaves.
    const slot = element.getAttribute("data-slot");
    if (
      (slot === "timeline-clip" || slot === "timeline-keyframe-face") &&
      Object.keys(to).every((key) => key === "scale" || key === "opacity")
    ) {
      delete props.scale;
      props.transform = [`scale(${from.scale})`, `scale(${to.scale})`];
      const run = activePlacements.get(element);
      if (run && "bindScale" in run && typeof run.bindScale === "function")
        run.bindScale(runtimes.motionHandles.current);
    }
  }
  dispatchAnimation(engine, runtimes, [{ element, props }], options);
}

/** The frame an element shows now, mid-tween included, read from its computed style. */
export function readFrame(element: Element) {
  const style = getComputedStyle(element);
  // Test DOMs without DOMMatrix read as untransformed.
  const matrix =
    style.transform && style.transform !== "none" && typeof DOMMatrixReadOnly !== "undefined"
      ? new DOMMatrixReadOnly(style.transform)
      : { a: 1, b: 0, c: 0, d: 1, m41: 0, m42: 0 };
  return {
    x: matrix.m41,
    y: matrix.m42,
    scaleX: Math.hypot(matrix.a, matrix.b),
    scaleY: Math.hypot(matrix.c, matrix.d),
    rotateZ: (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI,
    opacity: Number(style.opacity),
  };
}

/**
 * Runs callbacks at their offsets (ms) on animation frames, then `onDone`. Returns a cancel
 * function. Effects use it to start one tween per character or child at its own time. A tween a
 * step starts takes the step's frame as its start on every engine (`duringFrame`).
 */
export function runTimeline(steps: Array<[number, () => void]>, onDone?: () => void): () => void {
  const ordered = [...steps].sort((a, b) => a[0] - b[0]);
  let index = 0;
  let frame = 0;
  let start: number | null = null;
  const tick = (now: number) => {
    const origin = (start ??= now);
    duringFrame(now, () => {
      while (index < ordered.length && ordered[index]![0] <= now - origin) ordered[index++]![1]();
    });
    if (index < ordered.length) frame = requestAnimationFrame(tick);
    else onDone?.();
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}

/**
 * The tween functions above, bound to the selected engine, its runtimes and the motion config: `play` is
 * `animateFromTo` (snappy ease by default), `set` is `setFrame`, and `stop` ends running tweens
 * where they stand. The object keeps its identity until one of them changes, so a part can hand it
 * to memoized rows.
 */
export function useEnginePlayer(animationEngine?: AnimationEngine, motion?: MotionPreference) {
  const {
    effectiveAnimationEngine: engine,
    reduceMotion,
    motion: timing,
    motionStyle,
  } = useAnimationEngine(animationEngine, { motion });
  const runtimes = useEngineRuntimes(engine, timing);

  const set = React.useCallback(
    (element: Element, props: TweenProps) => setFrame(engine, runtimes, element, props),
    [engine, runtimes],
  );

  const play = React.useCallback(
    (element: Element, from: TweenProps, to: TweenProps, options: TweenOptions = {}) =>
      animateFromTo(engine, runtimes, element, from, to, {
        ...options,
        ease: options.ease ?? "snappy",
      }),
    [engine, runtimes],
  );

  const stop = React.useCallback(
    (...elements: (Element | null | undefined)[]) => killEngineTweens(runtimes, ...elements),
    [runtimes],
  );

  return React.useMemo(
    () => ({ engine, reduceMotion, motion: timing, motionStyle, play, set, stop }),
    [engine, reduceMotion, timing, motionStyle, play, set, stop],
  );
}

export interface EnginePoseOptions {
  animationEngine?: AnimationEngine;
  motion?: MotionPreference;
  /** Off leaves the classes in charge on every engine. Default: true. */
  enabled?: boolean;
  /** Selector of the posed parts inside the root; none when only the root is posed. */
  parts?: string;
  /** The root has a pose of its own too. */
  self?: boolean;
  /** The engine also plays the pose's `filter`; otherwise it stays a CSS transition. */
  filter?: boolean;
  /** Timing toward a deeper pose, and back from it. */
  press: TweenOptions;
  release: TweenOptions;
}

/** What changes a pose: the events behind `:hover` and `:active`, and the state attributes. */
const POSE_EVENTS = [
  "pointerenter",
  "pointerleave",
  "pointerdown",
  "pointerup",
  "pointercancel",
  "keydown",
  "keyup",
  "focusout",
];
const POSE_ATTRIBUTES = [
  "data-pressed",
  "data-dragging",
  "data-checked",
  "disabled",
  "aria-disabled",
];

function readPose(element: Element) {
  const style = getComputedStyle(element);
  const [, y] = (style.translate || "none").split(" ");
  return {
    y: parseFloat(y ?? "") || 0,
    scale: parseFloat(style.scale) || 1,
    filter: style.filter && style.filter !== "none" ? style.filter : "brightness(1)",
  };
}

/**
 * Plays hover and press poses through the selected engine. The classes stay the source of each pose
 * (`translate`, `scale`, `filter` under `:hover`, `:active`, `data-pressed`, `data-dragging`), and
 * the CSS engine keeps their transitions. On the other engines this reads the pose the classes
 * reach, then tweens a `transform` from the pose on screen to it. At rest the classes take over
 * again. Reduced motion leaves everything to the classes.
 */
export function useEnginePose(
  rootRef: React.RefObject<Element | null>,
  {
    animationEngine,
    motion,
    enabled = true,
    parts,
    self,
    filter,
    press,
    release,
  }: EnginePoseOptions,
) {
  const {
    engine,
    reduceMotion,
    motion: timing,
    play,
    set,
    stop,
  } = useEnginePlayer(animationEngine, motion);
  const active = enabled && engine !== "css" && !reduceMotion;
  /** Per part: the pose the classes last reached, and the running tween's end (`run` ids it). */
  const poses = React.useRef(
    new Map<HTMLElement, { pose: ReturnType<typeof readPose>; run: number; timer?: number }>(),
  );
  const latest = React.useRef({ play, set, stop, timing, press, release });
  const targets = React.useCallback(() => {
    const root = rootRef.current as HTMLElement | null;
    if (!root) return [];
    const inside = parts ? [...root.querySelectorAll<HTMLElement>(parts)] : [];
    return self ? [root, ...inside] : inside;
  }, [parts, rootRef, self]);
  /** The classes' transitions that stay CSS: everything but the pose. */
  const kept = filter
    ? "background-color, border-color, color, opacity"
    : "background-color, border-color, color, opacity, filter";
  const lift = React.useCallback(
    (element: HTMLElement) => {
      latest.current.stop(element);
      for (const property of ["transform", "translate", "rotate", "scale", "transition"]) {
        element.style.removeProperty(property);
      }
      if (filter) element.style.removeProperty("filter");
    },
    [filter],
  );

  // Keeps the callbacks current and records the pose of each part as it appears.
  React.useLayoutEffect(() => {
    latest.current = { play, set, stop, timing, press, release };
    if (!active) return;
    for (const element of targets()) {
      if (poses.current.has(element)) continue;
      element.style.transitionProperty = kept;
      poses.current.set(element, { pose: readPose(element), run: 0 });
    }
  });

  React.useEffect(() => {
    const root = rootRef.current;
    if (!active || !root) return;
    const states = poses.current;
    let frame: number | null = null;

    const frameOf = (pose: ReturnType<typeof readPose>) => ({
      y: pose.y,
      scale: pose.scale,
      ...(filter ? { filter: pose.filter } : null),
    });
    /** Hands the part back to its classes. */
    const rest = (element: HTMLElement) => {
      lift(element);
      element.style.transitionProperty = kept;
      const state = states.get(element);
      if (state) state.timer = undefined;
    };
    // A stopped Motion tween can render once more on a later frame, which would add its
    // transform to the classes' pose. So write the end frame first and hand back two frames on.
    const finish = (element: HTMLElement) => {
      const state = states.get(element);
      if (!state) return;
      const { run } = state;
      latest.current.set(element, frameOf(state.pose));
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (states.get(element)?.run === run) rest(element);
        }),
      );
    };
    const move = (element: HTMLElement) => {
      const state = states.get(element);
      if (!state) return;
      const moving = state.timer !== undefined;
      state.run += 1;
      let from = state.pose;
      if (moving) {
        window.clearTimeout(state.timer);
        const shown = readFrame(element);
        from = {
          y: shown.y,
          scale: shown.scaleX,
          filter: filter ? readPose(element).filter : from.filter,
        };
      }
      // Without the tween's overrides and without transitions, the classes show the target.
      lift(element);
      element.style.transition = "none";
      const to = readPose(element);
      state.pose = to;
      const deeper = to.y - from.y > 0.01 || from.scale - to.scale > 0.001;
      if (
        !moving &&
        Math.abs(to.y - from.y) <= 0.01 &&
        Math.abs(to.scale - from.scale) <= 0.001 &&
        (!filter || to.filter === from.filter)
      ) {
        rest(element);
        return;
      }
      const { play, timing, press, release } = latest.current;
      const options = deeper ? press : release;
      // The transform carries the pose while the tween runs.
      element.style.translate = "none";
      element.style.scale = "none";
      play(element, frameOf(from), frameOf(to), options);
      const duration =
        options.ease === "spring"
          ? timing.springDurationMs
          : timing.scaleDuration(options.duration ?? 260);
      state.timer = window.setTimeout(() => finish(element), duration + 40);
    };
    const schedule = () => {
      frame ??= onNextFrame(() => {
        frame = null;
        for (const element of targets()) move(element);
      });
    };
    // A press that ends outside the key sends it no `pointerup`.
    const onDown = () => {
      window.addEventListener("pointerup", schedule, { once: true });
      window.addEventListener("pointercancel", schedule, { once: true });
    };

    for (const type of POSE_EVENTS) root.addEventListener(type, schedule);
    root.addEventListener("pointerdown", onDown);
    const observer =
      typeof MutationObserver === "undefined" ? null : new MutationObserver(schedule);
    observer?.observe(root, { attributes: true, attributeFilter: POSE_ATTRIBUTES });
    return () => {
      for (const type of POSE_EVENTS) root.removeEventListener(type, schedule);
      root.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", schedule);
      window.removeEventListener("pointercancel", schedule);
      observer?.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
      for (const [element, state] of states) {
        state.run += 1;
        window.clearTimeout(state.timer);
        lift(element);
        element.style.removeProperty("transition-property");
      }
      states.clear();
    };
  }, [active, engine, filter, kept, lift, rootRef, targets]);
}
