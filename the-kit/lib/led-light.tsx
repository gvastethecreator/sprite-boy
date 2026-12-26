"use client";

import * as React from "react";

import {
  animateFromTo,
  killEngineTweens,
  readFrame,
  runTimeline,
  setFrame,
  useAnimationEngine,
  useEngineRuntimes,
  type AnimationEngine,
} from "@/the-kit/lib/animation";
import type { MotionPreference } from "@/the-kit/lib/animation/motion";
import { withMotionStyle } from "@/the-kit/lib/animation/motion-style";
import { useControlSkin, type ControlSkin } from "@/the-kit/lib/control-skin";
import { useThemeKit } from "@/the-kit/lib/theme-kit";
import { cn } from "@/the-kit/lib/custom-ui-utils";

/** One shared observer pauses every oscillating LED that is off screen. */
const visibilityListeners = new Map<Element, (visible: boolean) => void>();
let visibilityObserver: IntersectionObserver | null = null;

function observeVisibility(element: Element, listener: (visible: boolean) => void) {
  if (typeof IntersectionObserver === "undefined") return () => {};
  visibilityObserver ??= new IntersectionObserver((entries) => {
    for (const entry of entries) visibilityListeners.get(entry.target)?.(entry.isIntersecting);
  });
  visibilityListeners.set(element, listener);
  visibilityObserver.observe(element);
  return () => {
    visibilityListeners.delete(element);
    visibilityObserver?.unobserve(element);
  };
}

/** True while the element is on screen (assumed visible until the observer reports). */
function useOnScreen(ref: React.RefObject<Element | null>, active: boolean) {
  const [visible, setVisible] = React.useState(true);
  React.useEffect(() => {
    const element = ref.current;
    if (!active || !element) return;
    return observeVisibility(element, setVisible);
  }, [ref, active]);
  return visible;
}

export type LedState = "off" | "on" | "blink" | "pulse";

export type LedTone =
  | "signal"
  | "success"
  | "warning"
  | "destructive"
  | "chart-1"
  | "chart-2"
  | "chart-3"
  | "chart-4"
  | "chart-5";

export type LedSize = "xs" | "sm" | "md" | "lg";
export type LedShape = "round" | "square" | "bar";
/**
 * `"tinted"` is a coloured plastic lens with a hot spot; `"matte"` is a frosted light-guide face.
 * Alternative designs (drawn by `styles/led.css`; the `flat` and `minimal` skins ignore them):
 * `"diffused"` is a milky diffuser cap, `"jewel"` a faceted pilot-lamp jewel in a chrome rim,
 * `"vfd"` a phosphor dot behind a mesh grid and smoked glass, `"dot"` a flat UI status dot with a
 * ring that pings while it pulses.
 */
export type LedLens = "tinted" | "matte" | "diffused" | "jewel" | "vfd" | "dot";

export type HardwareLedPosition = "top" | "inside" | "left";

/** The light mounted on a Button or a Toggle (`led`). */
export interface HardwareLedConfig {
  state: LedState;
  tone?: LedTone;
  position?: HardwareLedPosition;
  rate?: number;
}

const LENS_SIZE_CLASSES: Record<LedShape, Record<LedSize, string>> = {
  round: {
    xs: "size-2 rounded-full",
    sm: "size-2.5 rounded-full",
    md: "size-3.5 rounded-full",
    lg: "size-5 rounded-full",
  },
  square: {
    xs: "size-2 rounded-xs",
    sm: "size-2.5 rounded-xs",
    md: "size-3.5 rounded-xs",
    lg: "size-5 rounded-sm",
  },
  bar: {
    xs: "h-1.5 w-4 rounded-full",
    sm: "h-2 w-5 rounded-full",
    md: "h-2.5 w-7 rounded-full",
    lg: "h-3 w-10 rounded-full",
  },
};

/** Alternative designs, drawn by `styles/led.css` on a lens with `data-design`. */
export type LedDesign = Exclude<LedLens, "tinted" | "matte">;

/** The design a lens draws; the flat and minimal skins keep their plain face for every lens. */
export function ledDesign(lens: LedLens, skin: ControlSkin): LedDesign | undefined {
  return lens === "tinted" || lens === "matte" || skin === "flat" || skin === "minimal"
    ? undefined
    : lens;
}

/** The alternative designs sit on the 4 px grid: 8, 12, 16, 20 px; bars 4 to 12 px high. */
const DESIGN_SIZE_CLASSES: Record<LedShape, Record<LedSize, string>> = {
  round: {
    xs: "size-2 rounded-full",
    sm: "size-3 rounded-full",
    md: "size-4 rounded-full",
    lg: "size-5 rounded-full",
  },
  square: {
    xs: "size-2 rounded-xs",
    sm: "size-3 rounded-xs",
    md: "size-4 rounded-xs",
    lg: "size-5 rounded-sm",
  },
  bar: {
    xs: "h-1 w-4 rounded-full",
    sm: "h-2 w-5 rounded-full",
    md: "h-2 w-7 rounded-full",
    lg: "h-3 w-10 rounded-full",
  },
};

/**
 * Each lens's own optics. Fades in ms: an incandescent jewel lamp warms and cools; a VFD phosphor
 * lights fast and leaves an afterglow; a flat UI dot is quick both ways. Hot spot and off tint: a
 * diffuser hides the die, a VFD phosphor is near black off.
 */
const LENS_OPTICS: Record<
  LedLens,
  readonly [fadeOn: number, fadeOff: number, hotSpot: number, offTint: number]
> = {
  tinted: [220, 220, 0.66, 0.5],
  matte: [220, 220, 0.66, 0.5],
  diffused: [220, 220, 0.5, 0.2],
  jewel: [260, 260, 0.8, 0.5],
  vfd: [180, 260, 0.4, 0.22],
  dot: [180, 180, 0, 0.3],
};

/**
 * A lit tone pulled toward the ink around it (`currentColor`), with its chroma kept. The ink holds
 * 4.5:1 on whatever face the LED sits on (a light key, a dark touch key, a filled key), so the lit
 * lens follows it to 3:1 there: a bright lamp on a dark face, a deep one on a light face. A pale
 * lit lens on a light key read 1.0–2.8:1. `--led-ink-keep` is the tone's share: 0.3 in light
 * themes, 0.5 in dark ones, where the lamp is already bright.
 */
function ledInk(color: string) {
  const keep = "var(--led-ink-keep, 0.5)";
  return `oklch(from color-mix(in oklab, ${color} calc(${keep} * 100%), currentColor) l calc(c / ${keep}) h)`;
}

/**
 * The signal lamp keeps its hue and chroma: the accent can be near black (Graphite light), so it
 * lights no darker than a lit lens (0.72) before the pull toward the ink.
 */
const SIGNAL_LAMP = ledInk("oklch(from var(--signal) clamp(0.72, l, 0.92) c h)");

/** Halo reach per size in rem; `LedRow` pads its strip by the same value so the glow is not clipped. */
export const HALO_REACH: Record<LedSize, number> = { xs: 0.625, sm: 0.75, md: 1, lg: 1.375 };

/** `value` inside `min..max`, or `fallback` when it is unset or not a number. */
export function finite(value: number | undefined, fallback: number, min: number, max: number) {
  return Math.min(Math.max((value !== null && value !== undefined) && Number.isFinite(value) ? value : fallback, min), max);
}

/**
 * Halo layers, built on the lit core so the glow fades with it. `--led-halo-k` softens the halo
 * in light themes; `--led-halo` is the instance's strength. The matte lens keeps a small halo.
 */
function ledGlow(lens: LedLens) {
  const color = "var(--led-tone)";
  const glow = "var(--glow, 0.4)";
  const k = "var(--led-halo-k, 1) * var(--led-halo, 1)";
  const mix = (amount: string) =>
    `color-mix(in oklab, ${color} calc(min(${amount}, 1) * 100%), transparent)`;
  if (lens === "matte") {
    return [
      `0 0 1px ${mix("0.85")}`,
      `0 0 calc(var(--led-bloom) * 0.3) ${mix(`${glow} * ${k}`)}`,
      `0 0 calc(var(--led-bloom) * 0.7) ${mix(`${glow} * 0.45 * ${k}`)}`,
    ].join(", ");
  }
  return [
    `0 0 1px ${mix("0.9")}`,
    `0 0 4px ${mix(`${glow} * 1.6 * ${k}`)}`,
    `0 0 calc(var(--led-bloom) * 0.55) 1px ${mix(`${glow} * 1.05 * ${k}`)}`,
    `0 0 var(--led-bloom) calc(var(--led-bloom) * 0.15) ${mix(`${glow} * 0.55 * ${k}`)}`,
  ].join(", ");
}

/**
 * Signal per design: a clear jewel shows its warm bulb, a VFD its own phosphor, and a flat dot the
 * raw accent, which stays an ink on light surfaces. Each is pulled toward the ink like any lit tone.
 */
const SIGNAL_BY_DESIGN: Partial<Record<LedDesign, string>> = {
  jewel: ledInk("var(--led-jewel-clear)"),
  vfd: ledInk("var(--led-vfd-phosphor)"),
  dot: ledInk("var(--signal)"),
};

/**
 * The tone colour alone, for parts that draw their own glow. The flat and minimal faces are inks,
 * like the status dot, so Signal takes the raw accent (pulled toward the ink, like every lit tone).
 */
function ledToneVars(tone: LedTone, design?: LedDesign, plain?: boolean): React.CSSProperties {
  const signal = plain ? ledInk("var(--signal)") : design && SIGNAL_BY_DESIGN[design];
  return {
    "--led-tone": tone === "signal" ? (signal ?? SIGNAL_LAMP) : `var(--${tone})`,
  } as React.CSSProperties;
}

function lensBaseSkinClass(skin: ControlSkin, lens: LedLens) {
  switch (skin) {
    case "instrument":
    case "hardware":
      // The mixed gradients live together in led.css. Keep the shadow and ring utilities
      // composable with the caller's lensClassName.
      return lens === "matte"
        ? "shadow-[inset_0_1px_1px_color-mix(in_oklab,var(--shadow-color)_min(var(--led-matte-depth)*55%,100%),transparent),0_0_0_1px_color-mix(in_oklab,var(--shadow-color)_min(var(--led-matte-gasket)*40%,100%),var(--control-edge)),0_1px_0_1px_color-mix(in_oklab,var(--highlight-color)_16%,transparent)]"
        : "shadow-[inset_0_1px_1.5px_color-mix(in_oklab,var(--shadow-color)_60%,transparent),inset_-1px_-1px_1px_color-mix(in_oklab,var(--led-tone)_30%,transparent),0_0.5px_0_color-mix(in_oklab,var(--highlight-color)_22%,transparent)] inset-ring-(length:--border-size) inset-ring-[color-mix(in_oklab,var(--led-rim)_min(var(--led-tint-rim)*100%,100%),transparent)]";
    case "flat":
      return "bg-[color-mix(in_oklab,var(--led-tone)_calc(var(--led-off)*44%),var(--muted))] inset-ring-(length:--border-size) inset-ring-[color-mix(in_oklab,color-mix(in_oklab,var(--led-tone)_36%,var(--border))_min(var(--led-flat-edge)*100%,100%),transparent)]";
    case "minimal":
      // A hairline ring with only a trace of colour while off, so it reads lighter than flat.
      return "bg-[color-mix(in_oklab,var(--led-tone)_calc(var(--led-off)*16%),transparent)] inset-ring-(length:--border-size) inset-ring-[color-mix(in_oklab,color-mix(in_oklab,var(--led-tone)_45%,var(--border))_min(var(--led-min-edge)*100%,100%),transparent)]";
    case "neon":
      return "bg-[color-mix(in_oklab,var(--led-tone)_calc(var(--led-off)*20%),var(--well-solid))] shadow-[inset_0_1px_2px_color-mix(in_oklab,var(--shadow-color)_55%,transparent)] inset-ring-(length:--border-size) inset-ring-[color-mix(in_oklab,var(--led-tone)_min(var(--led-neon-tube)*55%,100%),transparent)]";
  }
}

function lensCoreSkinClass(skin: ControlSkin, shape: LedShape) {
  const bar = shape === "bar";
  switch (skin) {
    case "instrument":
    case "hardware":
      // The physical core shares its lens's gradient and shadow rules in led.css.
      return;
    case "flat":
      // `--led-flat-glow` adds a soft, flat glow (0 = none, the default).
      return "bg-(--led-tone) shadow-[0_0_calc(var(--led-bloom)*0.5)_color-mix(in_oklab,var(--led-tone)_calc(var(--led-flat-glow)*60%),transparent)]";
    case "minimal":
      // `--led-min-fill` below 1 leaves a lit outline around a see-through face.
      return "bg-[color-mix(in_oklab,var(--led-tone)_calc(var(--led-min-fill)*100%),transparent)] inset-ring-[length:calc(var(--border-size)_+_(1_-_var(--led-min-fill))*1.5px)] inset-ring-(--led-tone)";
    case "neon":
      return cn(
        bar
          ? "bg-[radial-gradient(ellipse_78%_48%_at_50%_50%,color-mix(in_oklab,var(--highlight-color)_min(var(--led-neon-core)*94%,100%),var(--led-tone))_0%,color-mix(in_oklab,var(--highlight-color)_min(var(--led-neon-core)*64%,100%),var(--led-tone))_26%,var(--led-tone)_58%,color-mix(in_oklab,var(--led-tone)_88%,transparent)_100%)]"
          : "bg-[radial-gradient(circle_at_50%_50%,color-mix(in_oklab,var(--highlight-color)_min(var(--led-neon-core)*94%,100%),var(--led-tone))_0%,color-mix(in_oklab,var(--highlight-color)_min(var(--led-neon-core)*68%,100%),var(--led-tone))_24%,var(--led-tone)_56%,color-mix(in_oklab,var(--led-tone)_88%,transparent)_100%)]",
        "shadow-[var(--led-glow),inset_0_0_2px_color-mix(in_oklab,var(--highlight-color)_80%,transparent),inset_0_0_0_var(--border-size)_color-mix(in_oklab,var(--led-tone)_min(var(--led-neon-tube)*60%,100%),transparent)]",
      );
  }
}

export interface LedLightProps extends React.ComponentProps<"span"> {
  state?: LedState;
  /** Brightness when lit, `0..1`. */
  level?: number;
  tone?: LedTone;
  size?: LedSize;
  shape?: LedShape;
  skin?: ControlSkin;
  /** Unset, the theme kit's lens. */
  lens?: LedLens;
  rate?: number;
  /** Fades in ms. Unset, the lens's own. */
  fadeIn?: number;
  fadeOut?: number;
  /** How far `pulse` dims between beats, as a share of `level`. */
  pulseFloor?: number;
  lensClassName?: string;
  /** Classes that turn the box around the lens into a bezel. Unset, the light has none. */
  bezelClassName?: string;
  animationEngine?: AnimationEngine;
  motion?: MotionPreference;
}

/**
 * The light itself: a lens with its lit core, glow and engine-run states, drawn at the lens's own
 * optics. Button, Toggle, Switch and Badge light their faces with it, so a page with keys and no
 * status lamp loads nothing else of the LED. `Led` adds the optical settings, the bezel, the
 * caption and the accessible name through this part's `style`, `bezelClassName`, `children` and root attributes.
 */
export function LedLight({
  state = "off",
  level = 1,
  tone = "signal",
  size = "md",
  shape = "round",
  skin: skinProp,
  lens: lensProp,
  rate = 2,
  fadeIn,
  fadeOut,
  pulseFloor = 0.2,
  lensClassName,
  bezelClassName,
  animationEngine,
  motion,
  className,
  style,
  children,
  ...props
}: LedLightProps) {
  const skin = useControlSkin(skinProp);
  const kit = useThemeKit();
  const lens = lensProp ?? kit.led?.lens ?? "tinted";
  const design = ledDesign(lens, skin);
  // A design the skin does not draw keeps the tinted lens's optics.
  const [lensFadeOn, lensFadeOff, hotSpot, offTint] =
    LENS_OPTICS[design ?? (lens === "matte" ? "matte" : "tinted")];
  const fadeOnMs = fadeIn ?? lensFadeOn;
  const fadeOffMs = fadeOut ?? lensFadeOff;
  const litOpacity = state === "off" ? 0 : level;
  const isAnimatedState = state === "blink" || state === "pulse";
  const safeRate = Math.max(0.2, Math.min(20, Number.isFinite(rate) ? rate : 2));
  const periodMs = 1000 / safeRate;

  const coreRef = React.useRef<HTMLSpanElement>(null);
  const pingRef = React.useRef<HTMLSpanElement>(null);
  const needsMotionCommit = React.useRef(false);
  // The core's opacity belongs to the effect below: React paints the first value only, so a change
  // of state or level can fade from the rendered frame instead of jumping.
  const firstOpacity = React.useRef(litOpacity).current;
  const settledOpacity = React.useRef<number | null>(null);
  const {
    effectiveAnimationEngine: engine,
    reduceMotion,
    motion: timing,
    motionStyle,
  } = useAnimationEngine(animationEngine, {
    motion,
    loadOptionalRuntime: true,
  });
  const runtimes = useEngineRuntimes(engine, timing);
  const onScreen = useOnScreen(coreRef, isAnimatedState && !reduceMotion);
  const oscillating = isAnimatedState && !reduceMotion && level > 0 && onScreen;

  React.useLayoutEffect(() => {
    const core = coreRef.current;
    if (!core) return;

    if (!oscillating) {
      killEngineTweens(runtimes, core);
      const settle = () => {
        core.style.transition = "none";
        core.style.opacity = String(litOpacity);
      };
      const from = settledOpacity.current === null ? litOpacity : readFrame(core).opacity;
      settledOpacity.current = litOpacity;
      const duration = litOpacity > from ? fadeOnMs : fadeOffMs;
      if (!reduceMotion && duration > 0 && Math.abs(from - litOpacity) > 0.005) {
        // Off, on and level changes fade on the selected engine; opacity (and the halo riding on
        // it) is the only property that moves.
        if (engine === "motion") needsMotionCommit.current = true;
        animateFromTo(
          engine,
          runtimes,
          core,
          { opacity: from },
          { opacity: litOpacity },
          { duration, ease: "power2.out" },
        );
        // The CSS route leaves its transition on the core; clear it once the fade has landed.
        const clear = window.setTimeout(
          () => {
            core.style.transition = "none";
          },
          timing.scaleDuration(duration) + 34,
        );
        return () => {
          window.clearTimeout(clear);
          killEngineTweens(runtimes, core);
        };
      }
      settle();
      // Motion can render the stopped tween's last value once more on the next frame.
      if (needsMotionCommit.current) {
        const frame = requestAnimationFrame(() => {
          settle();
          needsMotionCommit.current = false;
        });
        return () => cancelAnimationFrame(frame);
      }
      return;
    }

    settledOpacity.current = litOpacity;
    if (engine === "motion") needsMotionCommit.current = true;
    if (engine !== "css") core.style.transition = "none";

    const halfMs = Math.max(60, Math.round(periodMs / 2));
    const tween = (opacity: number, duration: number, ease: string) => {
      animateFromTo(
        engine,
        runtimes,
        core,
        { opacity: readFrame(core).opacity },
        { opacity },
        { duration, ease },
      );
    };
    let cancel = () => {};
    // Shared clock: every LED of the same rate starts its cycle on the same period boundary,
    // so a bay of blinking lights flashes together instead of drifting.
    let startTimer = 0;
    const startOnClock = (cycle: () => void) => {
      const wait = periodMs - (performance.now() % periodMs);
      startTimer = window.setTimeout(cycle, wait);
    };

    const ping = pingRef.current;
    if (state === "pulse" && ping) {
      // A flat status dot holds its light and sends a ring out on every beat.
      if (Math.abs(readFrame(core).opacity - litOpacity) > 0.005) {
        if (fadeOnMs > 0) tween(litOpacity, fadeOnMs, "power2.out");
        else setFrame(engine, runtimes, core, { opacity: litOpacity });
      }
      const cycle = () => {
        animateFromTo(
          engine,
          runtimes,
          ping,
          { scale: 1, opacity: 0.6 * litOpacity },
          { scale: 2.4, opacity: 0 },
          { duration: Math.round(periodMs * 0.9), ease: "power2.out" },
        );
        cancel = runTimeline([[periodMs, () => {}]], cycle);
      };
      startOnClock(cycle);
    } else if (state === "blink") {
      // Crisp hardware LED switch: a short ease-in-out edge (never a one-frame pop), clear high/low dwell.
      const edgeMs = Math.min(90, Math.max(60, Math.round(halfMs * 0.28)));
      const cycle = () => {
        cancel = runTimeline(
          [
            [0, () => tween(litOpacity, edgeMs, "ease-in-out")],
            [halfMs, () => tween(litOpacity * 0.04, edgeMs, "ease-in-out")],
            [halfMs * 2, () => {}],
          ],
          cycle,
        );
      };
      startOnClock(cycle);
    } else {
      // Smooth breathing wave between full level and a dim floor; the halo is the core's shadow,
      // so it breathes with it.
      const troughOpacity = litOpacity * pulseFloor;
      const cycle = () => {
        cancel = runTimeline(
          [
            [0, () => tween(troughOpacity, halfMs, "ease-in-out")],
            [halfMs, () => tween(litOpacity, halfMs, "ease-in-out")],
            [halfMs * 2, () => {}],
          ],
          cycle,
        );
      };
      startOnClock(cycle);
    }

    return () => {
      window.clearTimeout(startTimer);
      cancel();
      killEngineTweens(runtimes, core);
      // The ring hides at once, and again on the next frame in case Motion paints a last one;
      // resetting its inline style drops the transform an engine (GSAP) leaves behind.
      if (ping) {
        killEngineTweens(runtimes, ping);
        const hide = () => {
          ping.style.cssText = "opacity: 0; transition: none";
        };
        hide();
        requestAnimationFrame(hide);
      }
    };
  }, [
    oscillating,
    litOpacity,
    state,
    periodMs,
    engine,
    runtimes,
    reduceMotion,
    fadeOnMs,
    fadeOffMs,
    pulseFloor,
    timing,
  ]);

  const isLit = state !== "off" && level > 0;
  const hasOpticalDetails = skin !== "flat" && skin !== "minimal";
  const matte = lens === "matte" && skin !== "neon";

  const lensElement = design ? (
    // An alternative design: styles/led.css draws the lens, the lit core and the glint; the
    // classes give only the 4 px grid size and the silhouette.
    <span
      data-slot="led-lens"
      data-design={design}
      className={cn(
        "relative inline-block shrink-0",
        DESIGN_SIZE_CLASSES[shape][size],
        lensClassName,
      )}
    >
      <span
        ref={coreRef}
        data-slot="led-core"
        data-animation-engine={isAnimatedState ? engine : undefined}
        className="pointer-events-none absolute rounded-[inherit]"
        style={{ opacity: firstOpacity }}
      />
      {design === "dot" && (
        <span
          ref={pingRef}
          aria-hidden="true"
          data-slot="led-ping"
          className="pointer-events-none absolute rounded-[inherit]"
        />
      )}
      <span aria-hidden="true" data-slot="led-highlight" className="pointer-events-none absolute" />
    </span>
  ) : (
    <span
      data-slot="led-lens"
      className={cn(
        "relative inline-block shrink-0",
        LENS_SIZE_CLASSES[shape][size],
        lensBaseSkinClass(skin, lens),
        lensClassName,
      )}
    >
      {hasOpticalDetails && !matte && (
        <span
          aria-hidden="true"
          data-slot="led-die"
          className={cn(
            // `--led-tint-die` shows the die and its cup through the unlit lens; a pale lens in a
            // light theme (`--led-halo-k` below 1) shows it fainter, so it does not read as a target.
            "pointer-events-none absolute scale-90 rounded-full opacity-[calc(var(--led-tint-die)*(0.45_+_0.55*var(--led-halo-k,1)))]",
            shape === "bar" ? "inset-x-[18%] inset-y-[32%]" : "inset-[28%]",
            skin === "neon" &&
              "bg-[radial-gradient(ellipse_at_center,color-mix(in_oklab,var(--led-tone)_44%,var(--highlight-color))_0%,transparent_75%)]",
          )}
        />
      )}
      <span
        ref={coreRef}
        data-slot="led-core"
        data-animation-engine={isAnimatedState ? engine : undefined}
        className={cn(
          "pointer-events-none absolute inset-0 rounded-[inherit]",
          lensCoreSkinClass(skin, shape),
        )}
        style={{ opacity: firstOpacity }}
      />
      <span
        aria-hidden="true"
        data-slot="led-highlight"
        className={cn(
          "pointer-events-none absolute rounded-full",
          matte
            ? "inset-0 rounded-[inherit] bg-[radial-gradient(ellipse_80%_55%_at_50%_0%,color-mix(in_oklab,var(--highlight-color)_min(var(--led-matte-sheen)*26%,100%),transparent)_0%,transparent_100%)]"
            : cn(
                "bg-[radial-gradient(ellipse_at_center,color-mix(in_oklab,var(--highlight-color)_min(var(--led-tint-glint)*92%,100%),transparent)_0%,color-mix(in_oklab,var(--highlight-color)_min(var(--led-tint-glint)*30%,100%),transparent)_55%,transparent_100%)]",
                shape === "bar"
                  ? "start-[9%] top-[12%] h-[28%] w-[50%] -rotate-2"
                  : "start-[15%] top-[11%] h-[28%] w-[40%] -rotate-32",
              ),
          !hasOpticalDetails && "hidden",
          skin === "neon" && "opacity-65",
        )}
      />
      {(skin === "instrument" || skin === "hardware") && !matte && (
        <span
          aria-hidden="true"
          data-slot="led-caustic"
          className={cn(
            "pointer-events-none absolute rounded-full bg-[radial-gradient(ellipse_at_center,color-mix(in_oklab,var(--highlight-color)_60%,var(--led-tone))_0%,transparent_70%)]",
            shape === "bar"
              ? "end-[10%] bottom-[16%] h-[26%] w-[18%]"
              : "end-[16%] bottom-[14%] size-[22%]",
            isLit
              ? "opacity-[calc(var(--led-tint-caustic)*0.7)]"
              : "opacity-[calc(var(--led-tint-caustic)*0.3)]",
          )}
        />
      )}
    </span>
  );

  return (
    <span
      aria-hidden="true"
      data-slot="led"
      data-state={state}
      data-tone={tone}
      data-size={size}
      data-shape={shape}
      data-skin={skin}
      data-lens={lens}
      data-animation-engine={isAnimatedState ? engine : undefined}
      className={cn(
        // Light themes get a softer halo and a deeper pull toward the ink; dark themes the full
        // halo and a lighter pull.
        "inline-flex shrink-0 items-center gap-2 align-middle select-none [--led-halo-k:0.45] [--led-ink-keep:0.3] dark:[--led-halo-k:1] dark:[--led-ink-keep:0.5]",
        className,
      )}
      {...props}
      style={withMotionStyle(motionStyle, {
        ...ledToneVars(tone, design, !hasOpticalDetails),
        "--led-bloom": `${HALO_REACH[size]}rem`,
        "--led-halo": 1,
        "--led-hot": hotSpot,
        "--led-off": offTint,
        // The designs draw their own glow in styles/led.css.
        ...(design ? null : { "--led-glow": ledGlow(lens) }),
        ...style,
      } as React.CSSProperties)}
    >
      <span
        aria-hidden="true"
        data-slot={bezelClassName ? "led-bezel" : undefined}
        className={cn("inline-flex shrink-0 items-center justify-center", bezelClassName)}
      >
        {lensElement}
      </span>
      {children}
    </span>
  );
}

/**
 * Renders the decorative hardware LED inside a `Button` or `Toggle` at `top`, `inside`, or `left`.
 */
export function HardwareKeyLed({
  led,
  skin,
  ledSize,
  animationEngine,
  motion,
}: {
  led: HardwareLedConfig;
  skin: ControlSkin;
  ledSize?: "sm" | "md" | "lg";
  animationEngine?: AnimationEngine;
  motion?: MotionPreference;
}) {
  const position = led.position ?? "left";
  const tone = led.tone ?? "signal";
  const lit = led.state !== "off";
  const resolvedLensClass = ledSize ? undefined : "size-(--key-led-size)";

  if (position === "inside") {
    return (
      <>
        {lit && (
          <span
            aria-hidden="true"
            data-slot="hardware-led-backlit"
            style={ledToneVars(tone)}
            className={cn(
              "pointer-events-none absolute inset-0 z-(--layer-below) rounded-[inherit]",
              skin === "flat" || skin === "minimal"
                ? "bg-[color-mix(in_oklab,var(--led-tone)_10%,transparent)]"
                : "bg-[radial-gradient(ellipse_90%_80%_at_50%_50%,color-mix(in_oklab,var(--led-tone)_16%,transparent)_0%,color-mix(in_oklab,var(--led-tone)_9%,transparent)_55%,transparent_100%)] shadow-[inset_0_0_8px_color-mix(in_oklab,var(--led-tone)_30%,transparent)]",
            )}
          />
        )}
        <LedLight
          state={led.state}
          tone={tone}
          rate={led.rate}
          size={ledSize ?? "xs"}
          shape="round"
          skin={skin}
          lensClassName={resolvedLensClass}
          animationEngine={animationEngine}
          motion={motion}
          data-led-position="inside"
          className="pointer-events-none"
        />
      </>
    );
  }

  return (
    <LedLight
      state={led.state}
      tone={tone}
      rate={led.rate}
      size={ledSize ?? "xs"}
      shape={position === "top" ? "bar" : "round"}
      skin={skin}
      lensClassName={position === "top" ? undefined : resolvedLensClass}
      animationEngine={animationEngine}
      motion={motion}
      data-led-position={position}
      className="pointer-events-none"
    />
  );
}
