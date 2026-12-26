import * as React from "react";

import {
  animateFromTo,
  killEngineTweens,
  setFrame,
  useAnimationEngine,
  useEngineRuntimes,
  type AnimationEngine,
} from "@/the-kit/lib/animation";
import type { MotionPreference } from "@/the-kit/lib/animation/motion";
import {
  isKeyStyle,
  LIT_KEY_STYLES,
  type KeyLight,
  type KeyPressStyle,
  type KeyStyle,
  type KeyTravel,
} from "@/the-kit/lib/hardware";

/** The LED tones a lit key can take (the same names as `Led` `tone`). */
export type KeyLightTone =
  | "signal"
  | "success"
  | "warning"
  | "destructive"
  | "info"
  | "chart-1"
  | "chart-2"
  | "chart-3"
  | "chart-4"
  | "chart-5";

/**
 * Inline variables of a lit key (`edge`, `ring`): its light color (`color` wins over `tone`) and
 * its unlit tint (`idleLight`, 0–1). styles/lit-keys.css reads them.
 */
export function litKeyVars({
  tone,
  color,
  idleLight,
}: {
  tone?: KeyLightTone;
  color?: string;
  idleLight?: number;
}): Record<string, string> {
  const vars: Record<string, string> = {};
  if (color) vars["--lit-tone"] = color;
  else if (tone) vars["--lit-tone"] = `var(--${tone})`;
  if (idleLight !== undefined && Number.isFinite(idleLight)) {
    vars["--lit-idle"] = String(Math.min(1, Math.max(0, idleLight)));
  }
  return vars;
}

/** How a lit key's legend takes the light (see `UseKeyMotionOptions.legend`). */
export function legendMode(light: KeyLight | undefined, hasLegend2: boolean) {
  if (hasLegend2) return "swap" as const;
  return light === "legend" || light === "both" || light === "bar"
    ? ("follow" as const)
    : ("none" as const);
}

/**
 * A lit key's legend: the printed legend (unlit ink) plus a lit copy on top whose opacity the
 * selected engine fades (`legendRef`, `legend2Ref`). The copy is hidden from assistive tech; the
 * printed legend names the key. With `legend2` the two legends sit on a diagonal and one is lit.
 */
export function KeyLegends({
  mode,
  legend2,
  legendRef,
  legend2Ref,
  children,
}: {
  mode: "none" | "follow" | "swap";
  legend2?: React.ReactNode;
  legendRef: React.RefObject<HTMLSpanElement | null>;
  legend2Ref: React.RefObject<HTMLSpanElement | null>;
  children?: React.ReactNode;
}) {
  if (mode === "none") return children;
  const h = React.createElement;
  const pair = (lit: boolean) =>
    mode === "swap"
      ? [
          h(
            "span",
            { key: "1", ref: lit ? legendRef : undefined, "data-slot": "key-legend" },
            children,
          ),
          h(
            "span",
            { key: "2", ref: lit ? legend2Ref : undefined, "data-slot": "key-legend-2" },
            legend2,
          ),
        ]
      : lit
        ? h("span", { ref: legendRef, "data-slot": "key-legend" }, children)
        : children;
  return h(
    "span",
    { "data-slot": "key-legends", "data-legend2": mode === "swap" || undefined },
    pair(false),
    h(
      "span",
      {
        "aria-hidden": "true",
        "data-slot": "key-legend-light",
        "data-legend2": mode === "swap" || undefined,
      },
      pair(true),
    ),
  );
}

const PRESS_MS = 60;
const FLAT_DARKEN_MS = 180;
const LATCH_MS = 200;
const HOVER_MS = 200;
/** A choice control eases back from its press like its classes (`--motion-duration-fast`). */
const CHOICE_RELEASE_MS = 150;
/** Light layers (backlit glow, lamp window, touch ring, collapsed dome) fade out on release. */
const LIGHT_RELEASE_MS = 220;
/**
 * Lit keys (`edge`, `ring`) light like an LED behind rubber: the press lights at once (`--lit-attack`),
 * the release dies away with a short tail (`--lit-decay`), and a `lit` or latched key holds a step
 * below a press (`--lit-hold`), so a press always reads, even on a lit key.
 */
const LIT_ATTACK_MS = 24;
const LIT_DECAY_MS = 260;
const LIT_HOLD = 0.9;
/** A lit key switched on (latch, `lit`) rises a little slower than a press: it warms up. */
const LIT_WARM_MS = 140;
/** Hovered (or keyboard-focused) lit keys pre-light their pipe a little. */
const LIT_HOVER = 0.22;
/** An edge key's rubber cap squashes a little at the bottom of its travel. */
const EDGE_SQUASH = 0.98;

/** Face darkening at full press, per key style (scaled by `pressDarken`). */
const PRESS_DARKEN: Record<KeyStyle, number> = {
  sculpted: 0.06,
  flat: 0.08,
  backlit: 0.04,
  latch: 0.06,
  touch: 0,
  membrane: 0.1,
  edge: 0.08,
  ring: 0.12,
};

/** Styles that sit flush in the panel: no wall, no travel. A ring key's cap darkens in its bezel. */
const FLUSH_STYLES = new Set<KeyStyle>(["touch", "membrane", "ring"]);
const EASE_OUT = "cubic-bezier(0.16, 1, 0.3, 1)";

/**
 * The hardware appearances (`keycap`, `tact`, `arcade`, `rubber`) pose the key or its cap with
 * classes; `useEnginePose` plays those poses with the same timing as the key styles.
 */
export const HARDWARE_KEY_POSE = {
  parts: "[data-slot$=-keycap-face]",
  self: true,
  press: { duration: PRESS_MS, ease: EASE_OUT },
  release: { ease: "spring" },
};

/**
 * Checkbox, Radio and Switch sink on press with classes (`:active` translate and scale; the
 * hardware choice skin also sinks while checked); `useEnginePose` plays the pose on the selected
 * engine with the key press timing, and eases back out.
 */
export const CHOICE_POSE = {
  self: true,
  press: { duration: PRESS_MS, ease: EASE_OUT },
  release: { duration: CHOICE_RELEASE_MS, ease: EASE_OUT },
};

/**
 * The Selector Switch seats its drawn cap (rotary) or block face (slide) while a pointer holds it
 * (`data-pressed`); `useEnginePose` plays that pose with the key press timing.
 */
export const SELECTOR_POSE = {
  parts: "[data-slot=selector-switch-body], [data-slot=selector-switch-slider-face]",
  press: { duration: PRESS_MS, ease: EASE_OUT },
  release: { duration: CHOICE_RELEASE_MS, ease: EASE_OUT },
};

export interface UseKeyMotionOptions {
  /** Key style override (see `KeyStyle`). When omitted, reads `data-key-style` from theme scope. */
  keyStyle?: KeyStyle;
  /** Wall height and press depth (`"none"` | `"short"` | `"deep"`). */
  travel?: KeyTravel;
  /** Flat key press style (`"darken"` | `"travel"`). */
  pressStyle?: KeyPressStyle;
  /** Base travel px for the size (`3` at xs/sm, `4` at default/lg). */
  baseTravelPx?: number;
  /** Press darkening multiplier (`0`..`2`). */
  pressDarken?: number;
  /** Whether the key is disabled / non-interactive. */
  disabled?: boolean;
  /** Latched state for Toggle (`undefined` for momentary Button). */
  pressed?: boolean;
  /** Whether the key has no wall (e.g. ghost, link, outline, puck, flat surface). */
  hasWall?: boolean;
  /** Whether the key shows the bottom signal bar when pressed (`"flat"` shows only when resolved style is flat). */
  showBar?: boolean | "flat";
  /** Lit keys (`edge`, `ring`): the light stays on without a press (a Button's `lit`). */
  lit?: boolean;
  /**
   * Lit keys' legend light: `none`, `follow` (the lit legend fades with the light) or `swap` (two
   * legends: the first is lit while the key is off, the second while it is on).
   */
  legend?: "none" | "follow" | "swap";
  /** Animation engine override. */
  animationEngine?: AnimationEngine;
  /** Motion preference override. */
  motion?: MotionPreference;
}

function clamp02(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.min(2, Math.max(0, value));
}

function resolveEffectiveKeyStyle(root: HTMLElement | null, explicit?: KeyStyle): KeyStyle {
  if (explicit) return explicit;
  const scoped = root?.closest<HTMLElement>("[data-key-style]")?.dataset.keyStyle;
  return isKeyStyle(scoped) ? scoped : "sculpted";
}

function resolveDepthPx(
  style: KeyStyle,
  travel: KeyTravel,
  pressStyle: KeyPressStyle,
  basePx: number,
  hasWall: boolean,
): number {
  if (!hasWall) return 0;
  if (style === "flat" && pressStyle !== "travel") return 0;
  if (FLUSH_STYLES.has(style)) return 0;
  if (travel === "none") return 0;
  const scale = travel === "deep" ? 1.5 : 1;
  return Math.round(basePx * scale);
}

/**
 * Whether the key's surface is flat, resolved as the flat rule of styles/keys.css does: the key's own
 * `surface`, else the theme's button surface, which outline keys keep out of.
 */
function readFlat(root: HTMLElement | null): boolean {
  if (!root) return false;
  const { surface, variant } = root.dataset;
  if (surface) return surface === "flat";
  return variant !== "outline" && root.closest('[data-button-surface="flat"]') !== null;
}

/** How far a latched key stays down, as a share of its travel (`--key-latch`, 0–1). */
function readLatch(root: HTMLElement | null): number {
  if (!root || typeof getComputedStyle === "undefined") return 0.5;
  const value = Number.parseFloat(getComputedStyle(root).getPropertyValue("--key-latch"));
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.5;
}

/** A lit key's light clock and hold level, from `--lit-attack`, `--lit-decay` and `--lit-hold`. */
function readLitTiming(root: HTMLElement | null) {
  const fallback = { attack: LIT_ATTACK_MS, decay: LIT_DECAY_MS, hold: LIT_HOLD };
  if (!root || typeof getComputedStyle === "undefined") return fallback;
  const cs = getComputedStyle(root);
  const ms = (name: string, value: number) => {
    const raw = cs.getPropertyValue(name).trim();
    const n = Number.parseFloat(raw);
    if (!Number.isFinite(n)) return value;
    return Math.min(400, Math.max(0, raw.endsWith("ms") ? n : raw.endsWith("s") ? n * 1000 : n));
  };
  const hold = Number.parseFloat(cs.getPropertyValue("--lit-hold"));
  return {
    attack: ms("--lit-attack", fallback.attack),
    decay: ms("--lit-decay", fallback.decay),
    hold: Number.isFinite(hold) ? Math.min(1, Math.max(0.2, hold)) : fallback.hold,
  };
}

/** The opacity on screen (mid-tween included), so a retrigger starts where the light is. */
function liveOpacity(el: HTMLElement | null, fallback: number): number {
  if (!el || typeof getComputedStyle === "undefined") return fallback;
  const value = Number.parseFloat(getComputedStyle(el).opacity);
  return Number.isFinite(value) ? value : fallback;
}

/**
 * The light layer's level (0–1) for a key style: the bloom under a backlit pad, a latch switch's
 * lamp window, a touch key's ring, a membrane key's collapsed dome. Sculpted and flat keys have none.
 * Lit keys have steps: a press is full, a lit or latched key holds at `hold`, a hovered one glows.
 */
function lightLevel(
  style: KeyStyle,
  activePress: boolean,
  isLatched: boolean,
  hold: number,
  glow: boolean,
): number {
  switch (style) {
    case "backlit":
    case "latch":
    case "touch":
    case "membrane":
      return activePress || isLatched ? 1 : 0;
    case "edge":
    case "ring":
      return activePress ? 1 : isLatched ? hold : glow ? LIT_HOVER : 0;
    default:
      return 0;
  }
}

/**
 * Five-engine key motion for Button and Toggle:
 * - Press: 60 ms down (`power2.out`) on face, content, light and wall (`scaleY`), plus press darken
 *   and, for the alternative styles, the light layer.
 * - Release: 220 ms spring back to rest (or latched pose for Toggle); the light fades in 220 ms.
 * - Latch (Toggle): 200 ms `power2.out` between raised and latched depth (`--key-latch`), plus the
 *   flat bar (`scaleX` + `opacity`) and the light layer.
 * - Hover / focus: 200 ms `power2.out` on the subtle highlight lip layer.
 * - Lit keys (`edge`, `ring`): the press is one `--lit-attack` clock (24 ms) for travel and light,
 *   with a small squash on an edge cap; the light dies away in `--lit-decay` (260 ms, ease-out tail);
 *   a lit or latched key holds at `--lit-hold` (0.9) and warms up in 140 ms; hover or keyboard focus
 *   pre-lights the pipe (0.16). A retrigger starts from the light on screen.
 * - Reduced motion / `motion={false}`: instant state with zero transform travel; the light steps
 *   (off, hover, hold, press) stay.
 */
export function useKeyMotion({
  keyStyle,
  travel = "short",
  pressStyle = "darken",
  baseTravelPx = 4,
  pressDarken,
  disabled = false,
  pressed,
  hasWall = true,
  showBar = false,
  lit = false,
  legend = "none",
  animationEngine,
  motion,
}: UseKeyMotionOptions) {
  const rootRef = React.useRef<HTMLButtonElement | null>(null);
  const faceRef = React.useRef<HTMLSpanElement | null>(null);
  const wallRef = React.useRef<HTMLSpanElement | null>(null);
  const contentRef = React.useRef<HTMLSpanElement | null>(null);
  const darkenRef = React.useRef<HTMLSpanElement | null>(null);
  const barRef = React.useRef<HTMLSpanElement | null>(null);
  const hoverLipRef = React.useRef<HTMLSpanElement | null>(null);
  const lightRef = React.useRef<HTMLSpanElement | null>(null);
  const legendRef = React.useRef<HTMLSpanElement | null>(null);
  const legend2Ref = React.useRef<HTMLSpanElement | null>(null);

  const isPressedRef = React.useRef(false);
  const isHoveredRef = React.useRef(false);
  const isFocusedRef = React.useRef(false);
  const currentYRef = React.useRef(0);
  const currentWallScaleRef = React.useRef(1);
  const currentDarkenRef = React.useRef(0);
  const currentBarRef = React.useRef(pressed ? 1 : 0);
  const currentHoverRef = React.useRef(0);
  const currentLightRef = React.useRef(0);
  const currentLegendRef = React.useRef(0);
  const currentLegend2Ref = React.useRef(0);
  const prevPressedPropRef = React.useRef<boolean | undefined>(pressed);
  const prevLitRef = React.useRef(lit);
  const currentScaleRef = React.useRef(1);
  // A lit key pre-lights while hovered or keyboard-focused (`LIT_HOVER`).
  const isGlowRef = React.useRef(false);

  const {
    effectiveAnimationEngine: engine,
    reduceMotion,
    motion: timing,
    motionStyle,
  } = useAnimationEngine(animationEngine, { motion });
  const runtimes = useEngineRuntimes(engine, timing);

  const darkenFactor = clamp02(pressDarken, 1);

  const computeTargets = React.useCallback(
    (activePress: boolean, isLatched: boolean) => {
      const style = resolveEffectiveKeyStyle(rootRef.current, keyStyle);
      const depthPx = resolveDepthPx(
        style,
        travel,
        pressStyle,
        baseTravelPx,
        hasWall && !readFlat(rootRef.current),
      );
      const heightPx = Math.max(24, rootRef.current?.offsetHeight || 40);

      let targetY = 0;
      if (!reduceMotion && depthPx > 0) {
        if (activePress) {
          targetY = Math.max(1, depthPx - 1);
        } else if (isLatched) {
          targetY = Math.round(depthPx * readLatch(rootRef.current));
        }
      }

      const targetWallScale = depthPx > 0 ? Math.max(0.5, (heightPx - targetY) / heightPx) : 1;

      const targetDarken = activePress ? Math.min(0.4, PRESS_DARKEN[style] * darkenFactor) : 0;

      const targetBar =
        (showBar === true || (showBar === "flat" && style === "flat")) && isLatched ? 1 : 0;
      const isLit = LIT_KEY_STYLES.has(style);
      const litTiming = isLit ? readLitTiming(rootRef.current) : null;
      // A lit key's light also stays on while the app says so (`lit`).
      const targetLight = lightLevel(
        style,
        activePress,
        isLatched || (isLit && lit),
        litTiming?.hold ?? 1,
        !disabled && isGlowRef.current,
      );
      // The rubber cap of an edge key squashes at the bottom of its travel.
      const targetScale = style === "edge" && activePress && targetY > 0 ? EDGE_SQUASH : 1;
      const on = isLatched || lit;
      const targetLegend = !isLit
        ? 0
        : legend === "swap"
          ? on
            ? 0
            : 1
          : legend === "follow"
            ? targetLight
            : 0;
      const targetLegend2 = isLit && legend === "swap" && on ? 1 : 0;
      return {
        style,
        depthPx,
        targetY,
        targetScale,
        targetWallScale,
        targetDarken,
        targetBar,
        targetLight,
        targetLegend,
        targetLegend2,
        litTiming,
      };
    },
    [
      baseTravelPx,
      darkenFactor,
      disabled,
      hasWall,
      keyStyle,
      legend,
      lit,
      pressStyle,
      reduceMotion,
      showBar,
      travel,
    ],
  );

  const applyPose = React.useCallback(
    (
      mode: "instant" | "press" | "release" | "latch" | "hover",
      activePress: boolean,
      isLatched: boolean,
    ) => {
      const {
        style,
        targetY,
        targetScale,
        targetWallScale,
        targetDarken,
        targetBar,
        targetLight,
        targetLegend,
        targetLegend2,
        litTiming,
      } = computeTargets(activePress, isLatched);
      const legendEl = legendRef.current;
      const legend2El = legend2Ref.current;
      const face = faceRef.current;
      const wall = wallRef.current;
      const content = contentRef.current;
      const darken = darkenRef.current;
      const bar = barRef.current;
      // Only the alternative styles paint a light layer; the base styles leave it untouched.
      const light = style === "sculpted" || style === "flat" ? null : lightRef.current;
      // Only an edge key squashes, so the other styles never get an inline scale.
      const squash = style === "edge";

      const fromY = currentYRef.current;
      const fromScale = currentScaleRef.current;
      const fromWall = currentWallScaleRef.current;
      const fromDarken = currentDarkenRef.current;
      const fromBar = currentBarRef.current;
      // A lit key retriggers from the light on screen, so a fast roll never dips to dark first.
      const fromLight = litTiming
        ? liveOpacity(light, currentLightRef.current)
        : currentLightRef.current;
      const fromLegend = litTiming
        ? liveOpacity(legendEl, currentLegendRef.current)
        : currentLegendRef.current;
      const fromLegend2 = litTiming
        ? liveOpacity(legend2El, currentLegend2Ref.current)
        : currentLegend2Ref.current;

      currentYRef.current = targetY;
      currentScaleRef.current = targetScale;
      currentWallScaleRef.current = targetWallScale;
      currentDarkenRef.current = targetDarken;
      currentBarRef.current = targetBar;
      currentLightRef.current = targetLight;
      currentLegendRef.current = targetLegend;
      currentLegend2Ref.current = targetLegend2;

      const instant = mode === "instant" || reduceMotion;
      const pose = (y: number, scale: number) => (squash ? { y, scale } : { y });

      if (instant) {
        if (legendEl) setFrame(engine, runtimes, legendEl, { opacity: targetLegend });
        if (legend2El) setFrame(engine, runtimes, legend2El, { opacity: targetLegend2 });
        if (face) setFrame(engine, runtimes, face, pose(targetY, targetScale));
        if (content) setFrame(engine, runtimes, content, pose(targetY, targetScale));
        if (light) {
          setFrame(engine, runtimes, light, {
            ...pose(targetY, targetScale),
            opacity: targetLight,
          });
        }
        if (wall) setFrame(engine, runtimes, wall, { scaleY: targetWallScale });
        if (darken) setFrame(engine, runtimes, darken, { opacity: targetDarken });
        if (bar) {
          setFrame(engine, runtimes, bar, {
            opacity: targetBar,
            scaleX: targetBar > 0 ? 1 : 0.2,
          });
        }
        return;
      }

      // A lit key's press is one fast clock for travel and light: the LED lights as the cap lands.
      const pressMs = litTiming ? litTiming.attack : PRESS_MS;
      const travelOptions =
        mode === "press"
          ? { duration: pressMs, ease: EASE_OUT }
          : mode === "latch"
            ? { duration: LATCH_MS, ease: EASE_OUT }
            : { ease: "spring" };
      /** A light or legend fade: rises fast, dies away with a tail (lit keys), never linear. */
      const fadeOptions = (from: number, to: number) => {
        if (!litTiming) {
          return {
            duration: mode === "press" ? PRESS_MS : mode === "latch" ? LATCH_MS : LIGHT_RELEASE_MS,
            ease: EASE_OUT,
          };
        }
        if (to > from) {
          return {
            duration:
              mode === "press" ? litTiming.attack : mode === "hover" ? HOVER_MS : LIT_WARM_MS,
            ease: EASE_OUT,
          };
        }
        return { duration: mode === "hover" ? HOVER_MS : litTiming.decay, ease: EASE_OUT };
      };
      const moved = Math.abs(fromY - targetY) > 0.01 || Math.abs(fromScale - targetScale) > 0.001;

      if (moved) {
        if (face) {
          animateFromTo(
            engine,
            runtimes,
            face,
            pose(fromY, fromScale),
            pose(targetY, targetScale),
            travelOptions,
          );
        }
        if (content) {
          animateFromTo(
            engine,
            runtimes,
            content,
            pose(fromY, fromScale),
            pose(targetY, targetScale),
            travelOptions,
          );
        }
      }
      if (light && (moved || Math.abs(fromLight - targetLight) > 0.001)) {
        // One tween per layer: the light rides with the face and fades on its own clock.
        animateFromTo(
          engine,
          runtimes,
          light,
          { ...pose(fromY, fromScale), opacity: fromLight },
          { ...pose(targetY, targetScale), opacity: targetLight },
          fadeOptions(fromLight, targetLight),
        );
      }
      // The lit legend fades on the light's clock; it rides with the content, so it never moves.
      // With two legends the incoming one rises fast while the outgoing one dies away: a handover,
      // never a moment with both half lit.
      if (legendEl && Math.abs(fromLegend - targetLegend) > 0.001) {
        animateFromTo(
          engine,
          runtimes,
          legendEl,
          { opacity: fromLegend },
          { opacity: targetLegend },
          fadeOptions(fromLegend, targetLegend),
        );
      }
      if (legend2El && Math.abs(fromLegend2 - targetLegend2) > 0.001) {
        animateFromTo(
          engine,
          runtimes,
          legend2El,
          { opacity: fromLegend2 },
          { opacity: targetLegend2 },
          fadeOptions(fromLegend2, targetLegend2),
        );
      }
      if (wall && Math.abs(fromWall - targetWallScale) > 0.001) {
        animateFromTo(
          engine,
          runtimes,
          wall,
          { scaleY: fromWall },
          { scaleY: targetWallScale },
          travelOptions,
        );
      }

      if (darken && Math.abs(fromDarken - targetDarken) > 0.001) {
        const darkenMs = style === "flat" ? FLAT_DARKEN_MS : mode === "press" ? pressMs : 180;
        animateFromTo(
          engine,
          runtimes,
          darken,
          { opacity: fromDarken },
          { opacity: targetDarken },
          { duration: darkenMs, ease: EASE_OUT },
        );
      }

      if (bar && Math.abs(fromBar - targetBar) > 0.001) {
        animateFromTo(
          engine,
          runtimes,
          bar,
          { opacity: fromBar, scaleX: fromBar > 0 ? 1 : 0.2 },
          { opacity: targetBar, scaleX: targetBar > 0 ? 1 : 0.2 },
          { duration: LATCH_MS, ease: EASE_OUT },
        );
      }
    },
    [computeTargets, engine, reduceMotion, runtimes],
  );

  const applyHover = React.useCallback(
    (active: boolean) => {
      // A lit key also pre-lights its pipe: under the pointer, or with keyboard focus.
      const root = rootRef.current;
      const glow =
        !disabled &&
        (isHoveredRef.current ||
          (isFocusedRef.current && Boolean(root?.matches(":focus-visible"))));
      if (glow !== isGlowRef.current) {
        isGlowRef.current = glow;
        if (!isPressedRef.current && LIT_KEY_STYLES.has(resolveEffectiveKeyStyle(root, keyStyle))) {
          applyPose("hover", false, Boolean(pressed));
        }
      }
      const lip = hoverLipRef.current;
      const target = active && !disabled ? 1 : 0;
      const from = currentHoverRef.current;
      if (Math.abs(from - target) < 0.01) return;
      currentHoverRef.current = target;
      if (!lip) return;
      if (reduceMotion) {
        setFrame(engine, runtimes, lip, { opacity: target });
        return;
      }
      animateFromTo(
        engine,
        runtimes,
        lip,
        { opacity: from },
        { opacity: target },
        { duration: HOVER_MS, ease: EASE_OUT },
      );
    },
    [applyPose, disabled, engine, keyStyle, pressed, reduceMotion, runtimes],
  );

  // Sync initial pose and latch transitions when `pressed` changes.
  React.useLayoutEffect(() => {
    const prev = prevPressedPropRef.current;
    const prevLit = prevLitRef.current;
    prevPressedPropRef.current = pressed;
    prevLitRef.current = lit;
    const isLatched = Boolean(pressed);
    const pressedChanged = prev !== undefined && prev !== pressed;
    // `lit` turning on or off fades the light like a latch.
    if (pressedChanged || prevLit !== lit) {
      applyPose("latch", isPressedRef.current, isLatched);
    } else {
      applyPose("instant", isPressedRef.current, isLatched);
    }
  }, [applyPose, pressed, lit, keyStyle, travel, pressStyle, hasWall, showBar, legend]);

  // Cleanup active tweens on unmount or engine change.
  React.useLayoutEffect(() => {
    const face = faceRef.current;
    const wall = wallRef.current;
    const content = contentRef.current;
    const darken = darkenRef.current;
    const bar = barRef.current;
    const lip = hoverLipRef.current;
    const light = lightRef.current;
    const legendEl = legendRef.current;
    const legend2El = legend2Ref.current;
    return () => {
      killEngineTweens(runtimes, face, wall, content, darken, bar, lip, light, legendEl, legend2El);
    };
  }, [runtimes]);

  /** A held lit key runs its LED hot (`data-key-down`, painted by styles/lit-keys.css). */
  const markDown = React.useCallback(
    (down: boolean) => {
      const root = rootRef.current;
      if (!root) return;
      if (down && LIT_KEY_STYLES.has(resolveEffectiveKeyStyle(root, keyStyle))) {
        root.setAttribute("data-key-down", "");
      } else root.removeAttribute("data-key-down");
    },
    [keyStyle],
  );

  const handlePointerDown = React.useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      if (disabled || event.button !== 0) return;
      isPressedRef.current = true;
      markDown(true);
      applyPose("press", true, Boolean(pressed));
    },
    [applyPose, disabled, markDown, pressed],
  );

  const handleRelease = React.useCallback(() => {
    if (!isPressedRef.current) return;
    isPressedRef.current = false;
    markDown(false);
    applyPose("release", false, Boolean(pressed));
  }, [applyPose, markDown, pressed]);

  const handleKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (disabled || event.repeat) return;
      if (event.key === " " || event.key === "Enter") {
        isPressedRef.current = true;
        markDown(true);
        applyPose("press", true, Boolean(pressed));
      }
    },
    [applyPose, disabled, markDown, pressed],
  );

  const handleKeyUp = React.useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === " " || event.key === "Enter") {
        handleRelease();
      }
    },
    [handleRelease],
  );

  const handlePointerEnter = React.useCallback(() => {
    isHoveredRef.current = true;
    applyHover(true);
  }, [applyHover]);

  const handlePointerLeave = React.useCallback(() => {
    isHoveredRef.current = false;
    handleRelease();
    applyHover(isFocusedRef.current);
  }, [applyHover, handleRelease]);

  const handleFocus = React.useCallback(() => {
    isFocusedRef.current = true;
    applyHover(true);
  }, [applyHover]);

  const handleBlur = React.useCallback(() => {
    isFocusedRef.current = false;
    handleRelease();
    applyHover(isHoveredRef.current);
  }, [applyHover, handleRelease]);

  return {
    rootRef,
    faceRef,
    wallRef,
    contentRef,
    darkenRef,
    barRef,
    hoverLipRef,
    lightRef,
    legendRef,
    legend2Ref,
    engine,
    reduceMotion,
    motionStyle,
    handlers: {
      onPointerDown: handlePointerDown,
      onPointerUp: handleRelease,
      onPointerCancel: handleRelease,
      onPointerEnter: handlePointerEnter,
      onPointerLeave: handlePointerLeave,
      onKeyDown: handleKeyDown,
      onKeyUp: handleKeyUp,
      onFocus: handleFocus,
      onBlur: handleBlur,
    },
  };
}
