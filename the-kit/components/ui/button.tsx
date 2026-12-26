import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { AppIcon } from "@/the-kit/components/theme/icon-library";
import { Slot } from "@/the-kit/components/ui/slot";

import { useComposedRefs } from "@/the-kit/lib/compose-refs";
import {
  useEnginePlayer,
  useEnginePose,
  useMotion,
  withMotionStyle,
  type AnimationEngine,
} from "@/the-kit/lib/animation";
import { useControlSkin, type ControlSkin } from "@/the-kit/lib/control-skin";
import { useThemeKit } from "@/the-kit/lib/theme-kit";
import {
  canLightKey,
  LIT_KEY_STYLES,
  type KeyCapMaterial,
  type KeyLabelWeight,
  type KeyLedSize,
  type KeyLens,
  type KeyLight,
  type KeyPressStyle,
  type KeyRadius,
  type KeyStyle,
  type KeyTravel,
} from "@/the-kit/lib/hardware";
import {
  hardwareKeycapFaceClasses,
  hardwareKeyRootClasses,
  type HardwareAppearance,
} from "@/the-kit/lib/hardware-key";
import {
  HARDWARE_KEY_POSE,
  KeyLegends,
  legendMode,
  litKeyVars,
  useKeyMotion,
  type KeyLightTone,
} from "@/the-kit/lib/key-motion";
import { HardwareKeyLed, type HardwareLedConfig, type HardwareLedPosition } from "@/the-kit/lib/led-light";
import { cn } from "@/the-kit/lib/custom-ui-utils";
import { useLatest } from "@/the-kit/hooks/use-latest";
import type { MotionPreference } from "@/the-kit/lib/animation/motion";

/**
 * Instrument button: a machined surface lit from above. Pressing sinks it in
 * `--motion-press-duration` (60 ms); releasing springs back on the shared `--motion-spring`.
 * The press is CSS feedback, so it works the same under every animation engine.
 *
 * `feedback` adds one designed response on top of the press: `ripple` (the press lands where you
 * touch), `sheen` (light crosses the face on hover or keyboard focus), `depth` (the key sinks into
 * a plinth), or `glow` (the edge lights and decays after the action runs). Ripple, sheen and glow
 * run through the selected animation engine; depth is press feedback, so it is CSS everywhere.
 *
 * `status` reports the work the button started: `pending` (a spinner, the press locked), `success`
 * (a check and a ring that flashes and decays) or `error` (an alert and an edge that stays lit, with
 * no shake). The labels swap in one stacked cell, so the button keeps its width; the change runs
 * through the selected engine and is announced in a polite (or, for errors, assertive) live region.
 */
// Surface style finish: a layer over the face and under the label (`--layer-below` in the button stacking
// context) that paints the theme gradient and an inset bevel per rest, hover and press. It leaves
// the variant shadows, press physics and focus outline alone. Ghost and link take no finish.
// Filled and outlined buttons also carry the theme's edge (width and style; the color is the base
// `--border`), so an installed button matches the stage. Ghost and link stay edgeless.
const finishLayerClass = "border border-hardware-edge isolate";

const buttonBaseClasses = [
  "relative isolate inline-flex shrink-0 touch-manipulation items-center justify-center-safe gap-2 rounded-(--key-radius) align-middle text-sm whitespace-nowrap [font-variant-numeric:tabular-nums] outline-none select-none",
  // Feedback colors. Variants override them; only the `feedback` layers read them.
  "[--button-glow:var(--signal)] [--button-ink:var(--signal-glow)] [--button-plinth:var(--well)]",
  // Status tone: the ring, the edge and, on quiet surfaces, the status icon.
  "[--button-status-tone:var(--signal)] [--button-status-ink:var(--button-status-text,var(--button-status-tone))] data-[status=success]:[--button-status-tone:var(--success)] data-[status=error]:[--button-status-tone:var(--destructive)]",
  // `aria-disabled` keeps focus and looks like `disabled`: dim, no hover, no press. Pending work
  // sets it too (to tell assistive tech) and keeps its full face with a progress cursor.
  "aria-disabled:cursor-not-allowed aria-disabled:hover:brightness-100 aria-disabled:active:translate-y-0 aria-disabled:active:scale-100 aria-disabled:not-data-[status=pending]:opacity-(--disabled-opacity) aria-disabled:not-data-[status=pending]:shadow-none data-[status=pending]:cursor-progress",
  // Opacity would dim the focus ring too (2.66:1 in light): with the keyboard on it, the key
  // keeps its full opacity, so the ring holds its contrast, and dims its label instead. The label
  // keeps the variant's ink at 60%, so it still reads on a filled or coloured face (C1: the muted
  // ink read 1.6:1 there).
  "aria-disabled:not-data-[status=pending]:focus-visible:opacity-100 aria-disabled:not-data-[status=pending]:focus-visible:[&>:not([data-slot=key-face],[data-slot=key-wall],[data-slot=key-light])]:opacity-60",
  // Subtle brightness lift on hover (never dims on press; travel and darken handle active feedback).
  "transition-[background-color,border-color,color,filter] duration-(--motion-spring-duration) ease-(--motion-spring) hover:brightness-[1.06]",
  "focus-visible:outline-(length:--focus-ring-width) focus-visible:outline-offset-(--focus-ring-offset) focus-visible:outline-solid focus-visible:outline-focus-ring",
  "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-(--disabled-opacity) disabled:shadow-none",
  "aria-invalid:outline-2 aria-invalid:outline-offset-2 aria-invalid:outline-destructive",
  "motion-reduce:transform-none motion-reduce:translate-none motion-reduce:scale-none motion-reduce:transition-none",
  // Icons sit on whole pixels: a 16 px glyph in a centred flex row needs no optical nudge.
  "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
].join(" ");

const legacyPressClasses =
  "origin-(--interaction-transform-origin) transition-[translate,scale,background-color,border-color,color,filter] motion-safe:active:translate-y-(--interaction-press-translate) motion-safe:active:scale-(--interaction-press-scale) active:duration-(--motion-press-duration) active:ease-(--motion-ease-out) motion-safe:not-data-effect:not-aria-disabled:hover:not-active:translate-y-(--interaction-hover-translate) motion-safe:not-data-effect:not-aria-disabled:hover:not-active:scale-(--interaction-hover-scale)";

const buttonVariants = cva(buttonBaseClasses, {
  variants: {
    variant: {
      default: `${finishLayerClass} text-[color:var(--key-ink,var(--primary-foreground))] [--button-glow-color:var(--primary)] [--button-ink:color-mix(in_oklab,var(--highlight-color)_55%,transparent)] [--button-plinth:color-mix(in_oklab,var(--primary),var(--shadow-color)_50%)] [--button-status-ink:currentColor] [--surface-face:var(--primary)]`,
      destructive: `${finishLayerClass} text-[color:var(--key-ink,var(--destructive-foreground))] [--button-glow-color:var(--destructive)] [--button-glow:var(--destructive)] [--button-ink:color-mix(in_oklab,var(--highlight-color)_45%,transparent)] [--button-plinth:color-mix(in_oklab,var(--destructive),var(--shadow-color)_50%)] [--button-status-ink:currentColor] [--surface-face:var(--destructive)]`,
      outline: `${finishLayerClass} border-foreground/18 bg-transparent text-foreground [--button-glow-color:var(--signal)] [--surface-face:transparent] [--surface-flat-edge:color-mix(in_oklab,var(--foreground)_18%,transparent)] aria-disabled:hover:border-foreground/18 aria-disabled:hover:bg-transparent`,
      secondary: `${finishLayerClass} text-[color:var(--key-ink,var(--foreground))] [--button-glow-color:var(--signal)] [--surface-face:var(--control-bottom)]`,
      ghost:
        "text-foreground [--button-glow-color:var(--signal)] [--surface-face:transparent] aria-disabled:hover:bg-transparent aria-disabled:active:bg-transparent data-[status=error]:text-destructive-text",
      // The underline marks hover, so a link keeps its rest ink: the lift brightens the text and, on a
      // light look, takes it under 4.5:1 (hover and pressed). The press darken wash
      // dims the page under the text too, so a link takes none unless `pressDarken` asks for it.
      link: "text-primary-text underline-offset-4 [--surface-face:transparent] hover:underline hover:brightness-100 active:translate-y-0 active:scale-100 active:underline active:decoration-2 aria-disabled:hover:no-underline data-[status=error]:text-destructive-text",
    },
    // Heights are px like the --control-height tokens, so larger text (130%) grows every size by
    // its padding and keeps xs < sm < default < lg. Inline padding steps the space scale (8, 12,
    // 16, 24); with an icon both sides step one down (xs stays 8). C1 spacing rule.
    size: {
      default:
        "min-h-(--control-height) px-4 py-2 text-sm has-[>[data-slot=key-content]>svg]:px-3 has-[>svg]:px-3",
      xs: "min-h-[32px] gap-1 px-2 py-1 text-xs [&_svg:not([class*='size-'])]:size-3",
      sm: "min-h-(--control-height-sm) gap-2 px-3 py-1 text-xs has-[>[data-slot=key-content]>svg]:px-2 has-[>svg]:px-2",
      lg: "min-h-(--control-height-lg) px-6 py-2 text-base has-[>[data-slot=key-content]>svg]:px-4 has-[>svg]:px-4",
      icon: "size-(--control-height)",
      "icon-xs": "size-[32px] [&_svg:not([class*='size-'])]:size-3",
      "icon-sm": "size-(--control-height-sm)",
      "icon-lg": "size-(--control-height-lg)",
    },
    feedback: {
      none: "",
      ripple: "isolate",
      sheen: "isolate",
      glow: "isolate",
      depth: "isolate",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "default",
    feedback: "none",
  },
});

export interface ButtonGroupContextValue {
  variant?: VariantProps<typeof buttonVariants>["variant"];
  size?: VariantProps<typeof buttonVariants>["size"];
  keyStyle?: KeyStyle;
  travel?: KeyTravel;
  light?: KeyLight;
  lens?: KeyLens;
  tone?: KeyLightTone;
  animationEngine?: AnimationEngine;
  motion?: MotionPreference;
}

export const ButtonGroupContext = React.createContext<ButtonGroupContextValue | null>(null);

export type ButtonFeedback = NonNullable<VariantProps<typeof buttonVariants>["feedback"]>;
export type ButtonStatus = "idle" | "pending" | "success" | "error";
export type ButtonAppearance = HardwareAppearance;
export type ButtonLedPosition = HardwareLedPosition;
export type ButtonLedConfig = HardwareLedConfig;
export type ButtonSurface =
  | "theme"
  | "solid"
  | "machined"
  | "glass"
  | "gradient"
  | "skeuomorph"
  | "flat";
export type ButtonGlow = "theme" | "none" | "subtle" | "ambient" | "hover" | "press" | "always";
export type ButtonGlowColor =
  | "auto"
  | "primary"
  | "signal"
  | "success"
  | "warning"
  | "info"
  | "destructive";

const BUTTON_GLOW_TONES: Record<Exclude<ButtonGlowColor, "auto">, string> = {
  primary: "var(--primary)",
  signal: "var(--signal)",
  success: "var(--success)",
  warning: "var(--warning)",
  info: "var(--info)",
  destructive: "var(--destructive)",
};

const RIPPLE_MS = 300;
/** The disc fades on release, like an exit. */
const RIPPLE_FADE_MS = 200;
const SHEEN_MS = 280;
const GLOW_MS = 260;

/**
 * Decorative feedback layers. They listen on the parent button, so the button keeps its own
 * handlers and DOM. Reduced motion and `motion={false}` leave them at rest, which is invisible.
 */
function ButtonFeedbackLayers({
  feedback,
  animationEngine,
  motion,
}: {
  feedback: "ripple" | "sheen" | "glow";
  animationEngine?: AnimationEngine;
  /** This instance's motion: a preset name, a partial config, or `false` for none. */
  motion?: MotionPreference;
}) {
  const clipRef = React.useRef<HTMLSpanElement>(null);
  const partRef = React.useRef<HTMLSpanElement>(null);
  const inkRef = React.useRef<HTMLSpanElement>(null);
  const glowRef = React.useRef<HTMLSpanElement>(null);
  const { play, stop, engine, reduceMotion } = useEnginePlayer(animationEngine, motion);

  React.useEffect(() => {
    const clip = clipRef.current;
    const part = partRef.current;
    const ink = inkRef.current;
    const glow = glowRef.current;
    const button = clip?.closest<HTMLElement>("[data-slot=button]") ?? clip?.parentElement;
    if (!clip || !button || reduceMotion) return;

    // The outer disc expands; the inner ink holds while pressed and fades on release, so a quick
    // click still shows the full spread.
    const ripple = (x: number, y: number, held: boolean) => {
      if (!part || !ink) return;
      const { width, height } = clip.getBoundingClientRect();
      const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
      Object.assign(part.style, {
        left: `${x - radius}px`,
        top: `${y - radius}px`,
        width: `${radius * 2}px`,
        height: `${radius * 2}px`,
      });
      play(part, { scale: 0.08 }, { scale: 1 }, { duration: RIPPLE_MS });
      if (held) play(ink, { opacity: 1 }, { opacity: 0.7 }, { duration: RIPPLE_MS });
      else play(ink, { opacity: 1 }, { opacity: 0 }, { duration: RIPPLE_MS });
    };
    let pressed = false;
    const releaseRipple = () => {
      if (!pressed || !ink) return;
      pressed = false;
      // From the held level, so every engine fades the same distance.
      play(ink, { opacity: 0.7 }, { opacity: 0 }, { duration: RIPPLE_FADE_MS });
    };
    const sheen = () => {
      if (!part) return;
      const width = clip.clientWidth;
      part.style.width = `${Math.round(width * 0.6)}px`;
      play(part, { x: -width * 0.6, opacity: 1 }, { x: width, opacity: 1 }, { duration: SHEEN_MS });
    };

    // A locked press (`aria-disabled`, pending work included) leaves the feedback at rest too.
    const busy = () => button.getAttribute("aria-disabled") === "true";
    const onPointerDown = (event: PointerEvent) => {
      if (feedback !== "ripple" || event.button !== 0 || busy()) return;
      const rect = clip.getBoundingClientRect();
      pressed = true;
      ripple(event.clientX - rect.left, event.clientY - rect.top, true);
    };
    const onClick = (event: MouseEvent) => {
      if (busy()) return;
      // Keyboard activation (detail 0) ripples from the center.
      if (feedback === "ripple" && event.detail === 0) {
        ripple(clip.clientWidth / 2, clip.clientHeight / 2, false);
      }
      if (feedback === "glow" && glow) {
        play(glow, { opacity: 1, scale: 0.97 }, { opacity: 0, scale: 1.05 }, { duration: GLOW_MS });
      }
    };
    const onPointerEnter = (event: PointerEvent) => {
      if (feedback === "sheen" && event.pointerType === "mouse" && !busy()) sheen();
    };
    const onFocus = () => {
      if (feedback === "sheen" && button.matches(":focus-visible") && !busy()) sheen();
    };

    button.addEventListener("pointerdown", onPointerDown);
    button.addEventListener("click", onClick);
    button.addEventListener("pointerenter", onPointerEnter);
    button.addEventListener("focus", onFocus);
    button.addEventListener("pointerup", releaseRipple);
    button.addEventListener("pointerleave", releaseRipple);
    button.addEventListener("pointercancel", releaseRipple);
    return () => {
      button.removeEventListener("pointerup", releaseRipple);
      button.removeEventListener("pointerleave", releaseRipple);
      button.removeEventListener("pointercancel", releaseRipple);
      button.removeEventListener("pointerdown", onPointerDown);
      button.removeEventListener("click", onClick);
      button.removeEventListener("pointerenter", onPointerEnter);
      button.removeEventListener("focus", onFocus);
      stop(part, ink, glow);
    };
  }, [feedback, play, reduceMotion, stop]);

  return (
    <>
      <span
        ref={clipRef}
        aria-hidden="true"
        data-slot="button-feedback"
        data-animation-engine={engine}
        className="pointer-events-none absolute inset-0 z-(--layer-below) overflow-hidden rounded-[inherit]"
      >
        {feedback === "ripple" ? (
          <span ref={partRef} data-slot="button-ripple" className="absolute">
            <span
              ref={inkRef}
              data-slot="button-ripple-ink"
              className="absolute inset-0 rounded-full bg-(--button-ink) opacity-0"
            />
          </span>
        ) : null}
        {feedback === "sheen" ? (
          <span
            ref={partRef}
            data-slot="button-sheen"
            className="absolute inset-y-0 left-0 bg-[linear-gradient(105deg,transparent_20%,color-mix(in_oklab,var(--highlight-color)_30%,transparent)_50%,transparent_80%)] opacity-0"
          />
        ) : null}
      </span>
      {feedback === "glow" ? (
        <span
          ref={glowRef}
          aria-hidden="true"
          data-slot="button-glow"
          className="pointer-events-none absolute inset-0 z-(--layer-below) rounded-[inherit] opacity-0 shadow-[0_0_0_1.5px_var(--button-glow),0_0_18px_2px_var(--button-glow)]"
        />
      ) : null}
    </>
  );
}

const isHardwareAppearance = (appearance: ButtonAppearance) => appearance !== "default";

/** The variants a theme kit's key appearance reaches. */
const KIT_KEY_VARIANTS = new Set<string>(["default", "secondary", "destructive"]);

const STATUS_OUT_MS = 150;
/** The success ring flashes and decays, like the glow feedback. */
const STATUS_RING_MS = 260;
const STATUS_EDGE_IN_MS = 180;
const SPIN_MS = 640;
const SPIN_CYCLE_MS = 700;
const STATUS_WORDS: Record<Exclude<ButtonStatus, "idle">, string> = {
  pending: "in progress",
  success: "done",
  error: "failed",
};

/**
 * One polite and one assertive live region in the body, shared by every button. A button's own
 * content is presentational to assistive tech, so a live region inside it would not be announced.
 */
const announcers: Partial<Record<"polite" | "assertive", HTMLElement>> = {};
function announcer(politeness: "polite" | "assertive") {
  let region = announcers[politeness];
  // An app mounts both at boot (`mountAnnouncers` in src/lib/announce.ts): some screen readers
  // miss a message written into a region created a moment before (N7). Without that, the first
  // status creates them.
  if (!region?.isConnected) {
    region =
      document.querySelector<HTMLElement>(
        `[data-slot="button-announcer"][aria-live="${politeness}"]`,
      ) ?? undefined;
  }
  if (!region) {
    region = document.createElement("div");
    region.setAttribute("role", politeness === "assertive" ? "alert" : "status");
    region.setAttribute("aria-live", politeness);
    region.setAttribute("aria-atomic", "true");
    region.dataset.slot = "button-announcer";
    Object.assign(region.style, {
      position: "absolute",
      width: "1px",
      height: "1px",
      overflow: "hidden",
      clipPath: "inset(50%)",
      whiteSpace: "nowrap",
    });
    document.body.append(region);
  }
  announcers[politeness] = region;
  return region;
}

function announce(text: string, politeness: "polite" | "assertive") {
  if (typeof document === "undefined" || !text) return;
  const region = announcer(politeness);
  // Clear first, so the same message twice in a row is announced twice.
  region.textContent = "";
  const target = region;
  window.setTimeout(() => {
    target.textContent = text;
  }, 40);
}

type EnginePlayer = ReturnType<typeof useEnginePlayer>;

/** A ratcheting arc: each turn runs on the motion ease, through the selected engine. */
function ButtonSpinner({
  spinning,
  cycleMs,
  play,
  stop,
}: {
  spinning: boolean;
  cycleMs: number;
  play: EnginePlayer["play"];
  stop: EnginePlayer["stop"];
}) {
  const ref = React.useRef<SVGSVGElement>(null);
  React.useEffect(() => {
    const element = ref.current;
    if (!element || !spinning) return;
    const turn = () => play(element, { rotateZ: 0 }, { rotateZ: 360 }, { duration: SPIN_MS });
    turn();
    const interval = window.setInterval(turn, cycleMs);
    return () => {
      window.clearInterval(interval);
      stop(element);
      element.style.removeProperty("transform");
      element.style.removeProperty("transition");
    };
  }, [cycleMs, play, spinning, stop]);
  return (
    <svg
      ref={ref}
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      data-slot="button-spinner"
      className="size-4 text-(--button-status-ink)"
    >
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.75" />
      <path d="M8 2a6 6 0 0 1 6 6" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

type ButtonStatusContentProps = {
  status: ButtonStatus;
  labelId: string;
  /** The button's own name, for icon-only keys whose label has no text. */
  ariaLabel?: string;
  pendingLabel?: React.ReactNode;
  successLabel?: React.ReactNode;
  errorLabel?: React.ReactNode;
  animationEngine?: AnimationEngine;
  motion?: MotionPreference;
  ringRef?: React.RefObject<HTMLSpanElement | null>;
  children?: React.ReactNode;
};

/**
 * The stacked label cell of a button with `status`. Every layer sits in the same grid cell, so the
 * widest label sets the width and nothing jumps. The leaving layer fades up and out; the entering
 * one rises in on the spring. Reduced motion swaps them in place.
 */
function ButtonStatusContent({
  status,
  labelId,
  ariaLabel,
  pendingLabel,
  successLabel,
  errorLabel,
  animationEngine,
  motion,
  ringRef: externalRingRef,
  children,
}: ButtonStatusContentProps) {
  const layers = React.useRef<Partial<Record<ButtonStatus, HTMLSpanElement | null>>>({});
  const internalRingRef = React.useRef<HTMLSpanElement>(null);
  const ringRef = externalRingRef ?? internalRingRef;
  const checkRef = React.useRef<HTMLSpanElement>(null);
  const previous = React.useRef(status);
  const exits = React.useRef(new Map<HTMLSpanElement, number>());
  const {
    play,
    set,
    stop,
    engine,
    reduceMotion,
    motion: timing,
  } = useEnginePlayer(animationEngine, motion);
  const labelsRef = useLatest({ pending: pendingLabel, success: successLabel, error: errorLabel });

  React.useLayoutEffect(() => {
    const from = previous.current;
    previous.current = status;
    if (from === status) return;
    const leaving = layers.current[from];
    const entering = layers.current[status];
    const ring = ringRef.current;

    // A layer that is not on show is `invisible` (out of find, copy and the visible text); the
    // leaving one stays visible until its fade ends.
    for (const node of [leaving, entering]) {
      if (!node) continue;
      window.clearTimeout(exits.current.get(node));
      exits.current.delete(node);
      node.style.removeProperty("visibility");
    }
    if (leaving && !reduceMotion) {
      leaving.style.visibility = "visible";
      exits.current.set(
        leaving,
        window.setTimeout(
          () => {
            exits.current.delete(leaving);
            leaving.style.removeProperty("visibility");
          },
          timing.scaleDuration(STATUS_OUT_MS) + 20,
        ),
      );
    }

    if (status !== "idle") {
      const own = (labelsRef.current[status] !== null && labelsRef.current[status] !== undefined) ? entering?.textContent?.trim() : "";
      const idle = layers.current.idle?.textContent?.trim() || ariaLabel;
      announce(
        own || [idle, STATUS_WORDS[status]].filter(Boolean).join(", "),
        status === "error" ? "assertive" : "polite",
      );
    }

    if (reduceMotion) {
      if (leaving) set(leaving, { opacity: 0, y: 0, scale: 1 });
      if (entering) set(entering, { opacity: 1, y: 0, scale: 1 });
      if (ring) set(ring, { opacity: status === "error" ? 1 : 0, scale: 1 });
      return;
    }
    if (leaving) {
      play(
        leaving,
        { opacity: 1, y: 0, scale: 1 },
        { opacity: 0, y: -4, scale: 1 },
        { duration: STATUS_OUT_MS },
      );
    }
    if (entering) {
      play(
        entering,
        { opacity: 0, y: 5, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1 },
        { ease: "spring" },
      );
    }
    if (status === "success" && checkRef.current) {
      play(
        checkRef.current,
        { opacity: 0, scale: 0.5 },
        { opacity: 1, scale: 1 },
        { ease: "spring", delay: 40 },
      );
    }
    if (!ring) return;
    if (status === "success") {
      play(
        ring,
        { opacity: 1, scale: 0.97 },
        { opacity: 0, scale: 1.06 },
        { duration: STATUS_RING_MS },
      );
    } else if (status === "error") {
      play(
        ring,
        { opacity: 0, scale: 1 },
        { opacity: 1, scale: 1 },
        { duration: STATUS_EDGE_IN_MS },
      );
    } else if (from === "error") {
      play(ring, { opacity: 1, scale: 1 }, { opacity: 0, scale: 1 }, { duration: STATUS_OUT_MS });
    }
  }, [ariaLabel, labelsRef, play, reduceMotion, set, status, timing]);

  React.useEffect(() => {
    const current = layers.current;
    const timers = exits.current;
    const ring = ringRef.current;
    const check = checkRef.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
      stop(ring, check, ...Object.values(current));
    };
  }, [stop]);

  // Only the layer on show is in the accessibility tree: it names the button from its content.
  // A status with no label of its own is named by the idle label (`aria-labelledby` on the button).
  const layer = (key: ButtonStatus, content: React.ReactNode) => (
    <span
      ref={(node) => {
        layers.current[key] = node;
      }}
      id={key === "idle" ? labelId : undefined}
      aria-hidden={status === key ? undefined : "true"}
      data-slot={key === "idle" ? "button-label" : "button-status-label"}
      data-status={key === "idle" ? undefined : key}
      data-active={status === key || undefined}
      className={cn(
        "col-start-1 row-start-1 inline-flex items-center justify-center gap-[inherit] opacity-0 data-active:opacity-100",
        status !== key && "invisible",
      )}
    >
      {content}
    </span>
  );

  return (
    <>
      {externalRingRef ? null : (
        <span
          ref={ringRef}
          aria-hidden="true"
          data-slot="button-status-ring"
          data-animation-engine={engine}
          className="pointer-events-none absolute inset-0 z-(--layer-below) rounded-[inherit] opacity-0 shadow-[0_0_0_2px_var(--button-status-tone),0_0_16px_1px_color-mix(in_oklab,var(--button-status-tone)_calc(var(--glow)*140%),transparent)] in-data-[status=error]:opacity-100"
        />
      )}
      <span
        data-slot="button-status"
        className="inline-grid place-items-center gap-[inherit] [&_[data-slot=button-status-icon]]:text-(--button-status-ink)"
      >
        {layer("idle", children)}
        {layer(
          "pending",
          <>
            <ButtonSpinner
              spinning={status === "pending" && !reduceMotion}
              cycleMs={timing.scaleDuration(SPIN_CYCLE_MS)}
              play={play}
              stop={stop}
            />
            {pendingLabel}
          </>,
        )}
        {layer(
          "success",
          <>
            <span ref={checkRef} data-slot="button-status-icon" className="inline-flex">
              <AppIcon name="check" className="size-4" />
            </span>
            {successLabel}
          </>,
        )}
        {layer(
          "error",
          <>
            <span data-slot="button-status-icon" className="inline-flex">
              <AppIcon name="alert-circle" className="size-4" />
            </span>
            {errorLabel}
          </>,
        )}
      </span>
    </>
  );
}

type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    /** Physical switch or button geometry (`default`, `tact`, `arcade`, `rubber`, `keycap`). */
    appearance?: ButtonAppearance;
    /** Surface finish override (`theme`, `solid`, `machined`, `glass`, `gradient`, `skeuomorph`, `flat`). */
    surface?: ButtonSurface;
    /**
     * Key design: `"sculpted"` (face on a wall) or `"flat"` (matte face), or an alternative design:
     * `"backlit"` (lit silicone pad), `"latch"` (push switch with a lamp window), `"touch"` (flush
     * capacitive glass key) or `"membrane"` (printed panel with an embossed dome). Defaults to the
     * theme's `keyStyle`.
     */
    keyStyle?: KeyStyle;
    /** Wall height and press travel depth (`"none"`, `"short"`, `"deep"`). */
    travel?: KeyTravel;
    /** Top specular highlight intensity multiplier (`0`–`2`). */
    highlight?: number;
    /** Flat key press style (`"darken"` in place or `"travel"` sink). */
    pressStyle?: KeyPressStyle;
    /** Active press darken intensity multiplier (`0`–`2`). */
    pressDarken?: number;
    /**
     * Light strength (`0`–`2`, default `1`) of the alternative designs: the backlit glow, the latch
     * lamp, the touch ring. Sets `--key-light`.
     */
    lightStrength?: number;
    /**
     * Lit keys (`keyStyle` `edge` or `ring`): where the light shows. `edge` (the light pipe or the
     * ring, default), `legend` (the text), `both`, `bar` (a bar under a corner legend, hot cue) or
     * `dot` (an LED in the center; the legend stays for assistive tech only).
     */
    light?: KeyLight;
    /** Lit keys: `tinted` glowing light pipe (default) or `matte` flat line on a flat face. */
    lens?: KeyLens;
    /** Lit keys: light color as an LED tone. Default: `signal`. */
    tone?: KeyLightTone;
    /** Lit keys: any CSS color for the light; wins over `tone`. */
    color?: string;
    /** Lit keys: keep the light on without a press (a cue that is set, a deck that plays). */
    lit?: boolean;
    /** Lit keys: how much of the light shows while off (`0`–`1`, default `--lit-idle`). */
    idleLight?: number;
    /** Lit keys: a second legend on the diagonal; the first is lit while off, this one while `lit`. */
    legend2?: React.ReactNode;
    /** `keyStyle="ring"`: the cap inside the ring, `rubber` (default) or spun `metal`. */
    capMaterial?: KeyCapMaterial;
    /** Label font weight override (`"normal"`, `"medium"`, `"semibold"`). */
    labelWeight?: KeyLabelWeight;
    /** Optional LED lens size (`"sm"`, `"md"`, `"lg"`). */
    ledSize?: KeyLedSize;
    /** Corner inset in px for corner-mounted LEDs. */
    ledInset?: number;
    /** Key corner radius override (`"sm"`, `"md"`, `"lg"`, `"full"`). */
    radius?: KeyRadius;
    /** Outer/rim glow behavior (`theme`, `none`, `subtle`, `ambient`, `hover`, `press`, `always`). */
    glow?: ButtonGlow;
    /** Glow color tone. `"auto"` follows the button variant. */
    glowColor?: ButtonGlowColor;
    /** Per-instance glow strength multiplier (0 to 1). */
    glowIntensity?: number;
    /** Optional hardware LED mounted on the button (`top`, `inside`, or `left`). */
    led?: ButtonLedConfig;
    /** Material look shared across controls (`ControlSkinProvider`). Default: `"instrument"`. */
    skin?: ControlSkin;
    /** Extra classes for the travelling keycap top face when `appearance="keycap"`. */
    faceClassName?: string;
    /** Engine for the `ripple`, `sheen` and `glow` feedback. Defaults to the app selection. */
    animationEngine?: AnimationEngine;
    /** This instance's motion: a preset name, a partial config, or `false` for none. */
    motion?: MotionPreference;
    /**
     * The work this button started. Leave it unset for a plain button; set `"idle"` up front so the
     * first change animates. `pending` locks the press (aria-disabled, aria-busy) but keeps focus.
     */
    status?: ButtonStatus;
    /** Shown beside the spinner while pending, and announced. Without it only the spinner shows. */
    pendingLabel?: React.ReactNode;
    /** Shown beside the check after success, and announced. */
    successLabel?: React.ReactNode;
    /** Shown beside the alert after an error, and announced assertively. */
    errorLabel?: React.ReactNode;
  };

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant,
    size,
    feedback = "none",
    appearance: appearanceProp,
    surface = "theme",
    keyStyle,
    travel,
    highlight,
    pressStyle,
    pressDarken,
    lightStrength,
    light,
    lens,
    tone,
    color,
    lit = false,
    idleLight,
    legend2,
    capMaterial,
    labelWeight,
    ledSize,
    ledInset,
    radius,
    glow = "theme",
    glowColor = "auto",
    glowIntensity,
    led,
    skin: skinProp,
    faceClassName,
    asChild = false,
    animationEngine,
    motion,
    status,
    pendingLabel,
    successLabel,
    errorLabel,
    children,
    onPointerDown,
    onPointerUp,
    onPointerCancel,
    onPointerEnter,
    onPointerLeave,
    onKeyDown,
    onKeyUp,
    onFocus,
    onBlur,
    ...props
  },
  ref,
) {
  const groupCtx = React.useContext(ButtonGroupContext);
  const { motionStyle } = useMotion(motion ?? groupCtx?.motion);
  const labelId = React.useId();
  const statusRingRef = React.useRef<HTMLSpanElement>(null);
  const skin = useControlSkin(skinProp);
  const resolvedVariant = variant ?? groupCtx?.variant ?? "default";
  const resolvedSize = size ?? groupCtx?.size ?? "default";
  const kit = useThemeKit();
  // The theme kit's key look applies to filled text keys only: an outline, ghost or link button,
  // an icon key or a slotted child keeps its own look. A lit key style set on the key or its group
  // also wins over the kit.
  const explicitKeyStyle = keyStyle ?? groupCtx?.keyStyle;
  const appearance: ButtonAppearance =
    appearanceProp ??
    (!asChild &&
    !(explicitKeyStyle && LIT_KEY_STYLES.has(explicitKeyStyle)) &&
    KIT_KEY_VARIANTS.has(resolvedVariant) &&
    !resolvedSize.startsWith("icon")
      ? kit.key?.appearance
      : undefined) ??
    "default";
  // The flat and minimal skins draw flat keys unless a key style is set (B in the C1 review).
  const resolvedKeyStyle =
    keyStyle ??
    groupCtx?.keyStyle ??
    (!isHardwareAppearance(appearance) && (skin === "flat" || skin === "minimal")
      ? "flat"
      : undefined);
  const resolvedTravel = travel ?? groupCtx?.travel ?? (feedback === "depth" ? "deep" : undefined);
  const resolvedEngine = animationEngine ?? groupCtx?.animationEngine;
  const resolvedMotion = motion ?? groupCtx?.motion;
  const resolvedLight = light ?? groupCtx?.light;
  const resolvedTone = tone ?? groupCtx?.tone;
  // Lit keys draw a flat line on the flat and minimal skins unless the lens is set.
  const resolvedLens =
    lens ?? groupCtx?.lens ?? (skin === "flat" || skin === "minimal" ? "matte" : undefined);
  const isLitKey = resolvedKeyStyle !== undefined && LIT_KEY_STYLES.has(resolvedKeyStyle);
  const isHardware = appearance !== "default";
  const ledPosition = led?.position ?? "left";
  const hasWall =
    !isHardware &&
    !asChild &&
    resolvedVariant !== "outline" &&
    resolvedVariant !== "ghost" &&
    resolvedVariant !== "link" &&
    surface !== "flat";
  const baseTravelPx =
    resolvedSize === "xs" ||
    resolvedSize === "sm" ||
    resolvedSize === "icon-xs" ||
    resolvedSize === "icon-sm"
      ? 3
      : 4;
  const isInteractiveDisabled = Boolean(
    props.disabled || props["aria-disabled"] || status === "pending",
  );

  const keyMotion = useKeyMotion({
    keyStyle: resolvedKeyStyle,
    // A matte lit key is a flat panel key: it darkens in place.
    travel: isLitKey && resolvedLens === "matte" && travel === undefined ? "none" : resolvedTravel,
    pressStyle,
    baseTravelPx,
    pressDarken: pressDarken ?? (resolvedVariant === "link" ? 0 : undefined),
    disabled: isInteractiveDisabled,
    hasWall,
    lit,
    // The lit legend copies the label, so it needs a plain label (no status layers).
    legend: isHardware ? "none" : legendMode(resolvedLight, (legend2 !== null && legend2 !== undefined)),
    animationEngine: resolvedEngine,
    motion: resolvedMotion,
  });
  useEnginePose(keyMotion.rootRef, {
    ...HARDWARE_KEY_POSE,
    enabled: isHardware && !asChild,
    animationEngine: resolvedEngine,
    motion: resolvedMotion,
  });
  const composedRef = useComposedRefs(ref, keyMotion.rootRef);

  const rootClassName = isHardware
    ? cn(
        buttonBaseClasses,
        legacyPressClasses,
        hardwareKeyRootClasses({
          appearance,
          size: resolvedSize,
          variant: resolvedVariant,
          skin,
          role: "button",
        }),
        (appearance === "tact" || appearance === "arcade") &&
          (resolvedVariant === "destructive"
            ? "bg-destructive"
            : resolvedVariant === "default"
              ? "bg-primary"
              : "bg-(--control-bottom)"),
        // The minimal and neon skins ink for their own clear or dark face. On the tact and arcade
        // fills the label takes the fill's ink, and the fill stays under hover and press: the
        // minimal hover tint used to clear it under that light ink (1.1–2.7:1). The minimal press
        // shows on the whole key instead, as a 2 px ring in the key's ink.
        (appearance === "tact" || appearance === "arcade") &&
          (skin === "minimal" || skin === "neon") &&
          (resolvedVariant === "destructive"
            ? "text-destructive-foreground hover:bg-destructive active:bg-destructive"
            : resolvedVariant === "default"
              ? "text-primary-foreground hover:bg-primary active:bg-primary"
              : "hover:bg-(--control-bottom) active:bg-(--control-bottom)"),
        (appearance === "tact" || appearance === "arcade") &&
          skin === "minimal" &&
          "active:inset-ring-2 active:inset-ring-current",
        appearance === "tact" &&
          "motion-safe:active:translate-y-(--interaction-press-translate) motion-safe:data-pressed:translate-y-(--interaction-press-translate)",
        feedback !== "none" && "isolate",
        led && "[&>[data-slot=hardware-led-backlit]]:z-(--layer-below)",
        // The dome highlight is a gloss crescent above the label and sits under it: the label keeps
        // its contrast against the plain fill.
        appearance === "arcade" &&
          resolvedVariant === "destructive" &&
          "bg-destructive bg-[linear-gradient(color-mix(in_oklab,var(--destructive),var(--shadow-color)_10%),color-mix(in_oklab,var(--destructive),var(--shadow-color)_22%))]",
        appearance === "arcade" &&
          "after:z-(--layer-below) after:bg-[radial-gradient(ellipse_52%_26%_at_50%_14%,color-mix(in_oklab,var(--highlight-color)_34%,transparent),transparent)] [&>[data-slot=hardware-led-backlit]]:opacity-50",
        appearance !== "keycap" && ledPosition === "top" && "flex-col gap-1",
        ledPosition === "inside" && "isolate",
        className,
      )
    : cn(
        buttonVariants({ variant: resolvedVariant, size: resolvedSize, feedback }),
        asChild && legacyPressClasses,
        ledPosition === "top" && led && "flex-col gap-1 py-1",
        ledPosition === "inside" && led && "isolate",
        led && "[&>[data-slot=hardware-led-backlit]]:z-(--layer-below)",
        className,
      );

  const keyStyleVars: React.CSSProperties = {
    ...(glowColor && glowColor !== "auto"
      ? { "--button-glow-color": BUTTON_GLOW_TONES[glowColor] }
      : null),
    ...(glowIntensity !== undefined
      ? { "--button-glow-strength": String(Math.min(1, Math.max(0, glowIntensity))) }
      : null),
    ...(highlight !== undefined ? { "--key-highlight": String(Math.max(0, highlight)) } : null),
    ...(pressDarken !== undefined
      ? { "--key-press-darken": String(Math.max(0, pressDarken)) }
      : null),
    ...(lightStrength !== undefined
      ? { "--key-light": String(Math.min(2, Math.max(0, lightStrength))) }
      : null),
    ...(ledInset !== undefined
      ? { "--key-led-inset": `${Math.min(16, Math.max(4, Math.round(ledInset / 4) * 4))}px` }
      : null),
    ...litKeyVars({ tone: resolvedTone, color, idleLight }),
  } as React.CSSProperties;
  const hasCustomVars = Object.keys(keyStyleVars).length > 0;

  const shared = {
    ref: composedRef,
    "data-slot": "button",
    "data-ui-key": "button",
    "data-variant": resolvedVariant,
    "data-size": resolvedSize,
    "data-appearance": appearance,
    "data-surface": surface === "theme" ? undefined : surface,
    "data-key-style": resolvedKeyStyle,
    "data-lit-key": canLightKey(resolvedVariant, !isHardware) ? "" : undefined,
    // The lit-key settings are written whenever they are set, so a theme-scoped `edge` or `ring`
    // style (no keyStyle prop) still reads them; styles/lit-keys.css applies its defaults.
    "data-light": resolvedLight,
    "data-lens": resolvedLens,
    "data-cap-material": capMaterial,
    "data-lit": isLitKey && lit ? "" : undefined,
    "data-legend2": (legend2 !== null && legend2 !== undefined) ? "" : undefined,
    "data-travel": resolvedTravel,
    "data-press-style": pressStyle,
    "data-label-weight": labelWeight,
    "data-radius": radius,
    "data-glow": glow === "theme" ? undefined : glow,
    "data-skin": skin,
    "data-feedback": feedback === "none" ? undefined : feedback,
    "data-animation-engine": asChild ? undefined : keyMotion.engine,
    className: rootClassName,
    onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => {
      if (!isHardware && !asChild) keyMotion.handlers.onPointerDown(event);
      onPointerDown?.(event);
    },
    onPointerUp: (event: React.PointerEvent<HTMLButtonElement>) => {
      if (!isHardware && !asChild) keyMotion.handlers.onPointerUp();
      onPointerUp?.(event);
    },
    onPointerCancel: (event: React.PointerEvent<HTMLButtonElement>) => {
      if (!isHardware && !asChild) keyMotion.handlers.onPointerCancel();
      onPointerCancel?.(event);
    },
    onPointerEnter: (event: React.PointerEvent<HTMLButtonElement>) => {
      if (!isHardware && !asChild) keyMotion.handlers.onPointerEnter();
      onPointerEnter?.(event);
    },
    onPointerLeave: (event: React.PointerEvent<HTMLButtonElement>) => {
      if (!isHardware && !asChild) keyMotion.handlers.onPointerLeave();
      onPointerLeave?.(event);
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (!isHardware && !asChild) keyMotion.handlers.onKeyDown(event);
      onKeyDown?.(event);
    },
    onKeyUp: (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (!isHardware && !asChild) keyMotion.handlers.onKeyUp(event);
      onKeyUp?.(event);
    },
    onFocus: (event: React.FocusEvent<HTMLButtonElement>) => {
      if (!isHardware && !asChild) keyMotion.handlers.onFocus();
      onFocus?.(event);
    },
    onBlur: (event: React.FocusEvent<HTMLButtonElement>) => {
      if (!isHardware && !asChild) keyMotion.handlers.onBlur();
      onBlur?.(event);
    },
    ...props,
    style: withMotionStyle(
      motionStyle,
      hasCustomVars ? { ...keyStyleVars, ...props.style } : props.style,
    ),
  };

  // A Slot child receives the styles only; it has no room for feedback or status layers.
  if (asChild) return <Slot {...shared}>{children}</Slot>;

  const pending = status === "pending";
  const named = (props["aria-label"] !== null && props["aria-label"] !== undefined) || (props["aria-labelledby"] !== null && props["aria-labelledby"] !== undefined);
  // The name is the label on show (2.5.3): the layer on show names the button from its content;
  // a status shown without a label (a spinner, an icon) keeps the idle label as the name.
  const shownLabel = {
    idle: children,
    pending: pendingLabel,
    success: successLabel,
    error: errorLabel,
  }[status ?? "idle"];
  const unlabelled = (shownLabel === null || shownLabel === undefined) || shownLabel === false || shownLabel === "";
  const statusProps =
    status === undefined
      ? null
      : {
          "data-status": status,
          "aria-labelledby": named
            ? props["aria-labelledby"]
            : status !== "idle" && unlabelled
              ? labelId
              : undefined,
          "aria-busy": pending || undefined,
          "aria-disabled": pending || props["aria-disabled"] || undefined,
          className: cn(shared.className, "isolate"),
          onClick: pending
            ? (event: React.MouseEvent<HTMLButtonElement>) => event.preventDefault()
            : props.onClick,
        };

  // The lit legend sits in the idle label, so a status layer on show hides it with the label.
  const legendNode = !isHardware ? (
    <KeyLegends
      mode={legendMode(resolvedLight, (legend2 !== null && legend2 !== undefined))}
      legend2={legend2}
      legendRef={keyMotion.legendRef}
      legend2Ref={keyMotion.legend2Ref}
    >
      {children}
    </KeyLegends>
  ) : (
    children
  );
  const labelContent =
    status === undefined ? (
      legendNode
    ) : (
      <ButtonStatusContent
        status={status}
        labelId={labelId}
        ariaLabel={props["aria-label"]}
        pendingLabel={pendingLabel}
        successLabel={successLabel}
        errorLabel={errorLabel}
        animationEngine={resolvedEngine}
        motion={resolvedMotion}
        ringRef={!isHardware ? statusRingRef : undefined}
      >
        {legendNode}
      </ButtonStatusContent>
    );

  const ledNode = led ? (
    <HardwareKeyLed
      led={led}
      skin={skin}
      ledSize={ledSize}
      animationEngine={resolvedEngine}
      motion={resolvedMotion}
    />
  ) : null;

  return (
    <button {...shared} {...statusProps}>
      {!isHardware ? (
        <>
          {hasWall ? (
            <span
              ref={keyMotion.wallRef}
              aria-hidden="true"
              data-slot="key-wall"
              className="pointer-events-none absolute inset-x-0 top-(--key-depth) bottom-[calc(var(--key-fit-gap,0px)-var(--key-depth))] z-(--layer-below) rounded-[inherit]"
            />
          ) : null}
          <span
            ref={keyMotion.faceRef}
            aria-hidden="true"
            data-slot="key-face"
            className="pointer-events-none absolute inset-x-0 top-0 bottom-[var(--key-fit-gap,0px)] z-(--layer-below) overflow-hidden rounded-[inherit] border"
          >
            <span
              ref={keyMotion.hoverLipRef}
              data-slot="key-hover-lip"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[color:var(--key-hover-lip-color,color-mix(in_oklab,var(--highlight-color)_calc(48%*var(--key-highlight,1)),transparent))] opacity-0"
            />
            <span
              ref={keyMotion.darkenRef}
              data-slot="key-darken"
              className="pointer-events-none absolute inset-0 rounded-[inherit] bg-(--shadow-color) opacity-0"
            />
          </span>
          {/* The alternative designs' light (glow, lamp, ring, dome); styles/key-styles.css paints it. */}
          <span
            ref={keyMotion.lightRef}
            aria-hidden="true"
            data-slot="key-light"
            className="pointer-events-none absolute inset-0 z-(--layer-below) rounded-[inherit] opacity-0"
          />
          {status !== undefined ? (
            <span
              ref={statusRingRef}
              aria-hidden="true"
              data-slot="button-status-ring"
              data-animation-engine={keyMotion.engine}
              className="pointer-events-none absolute inset-0 z-(--layer-below) rounded-[inherit] opacity-0 shadow-[0_0_0_2px_var(--button-status-tone),0_0_16px_1px_color-mix(in_oklab,var(--button-status-tone)_calc(var(--glow)*140%),transparent)] in-data-[status=error]:opacity-100"
            />
          ) : null}
        </>
      ) : null}
      {feedback === "ripple" || feedback === "sheen" || feedback === "glow" ? (
        <ButtonFeedbackLayers
          feedback={feedback}
          animationEngine={resolvedEngine}
          motion={resolvedMotion}
        />
      ) : null}
      {appearance === "keycap" ? (
        <span
          data-slot="button-keycap-face"
          className={cn(
            hardwareKeycapFaceClasses({
              variant: resolvedVariant,
              skin,
              role: "button",
              size: resolvedSize,
              ledPosition: led ? ledPosition : undefined,
            }),
            faceClassName,
          )}
        >
          {ledNode}
          {labelContent}
        </span>
      ) : isHardware ? (
        <>
          {ledNode}
          {labelContent}
        </>
      ) : (
        <span
          ref={keyMotion.contentRef}
          data-slot="key-content"
          className={cn(
            "relative inline-flex max-w-full min-w-0 items-center justify-center-safe gap-[inherit] text-center",
            ledPosition === "top" && led && "flex-col gap-1",
          )}
        >
          {ledNode}
          {labelContent}
        </span>
      )}
    </button>
  );
});

Button.displayName = "Button";

export { Button, buttonVariants };
export type { ButtonProps, KeyLabelWeight, KeyPressStyle, KeyRadius, KeyStyle, KeyTravel };
