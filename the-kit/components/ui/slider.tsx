import * as React from "react";
import { flushSync } from "react-dom";
import { cva, type VariantProps } from "class-variance-authority";
import * as SliderPrimitive from "@ui-sdk/react/slider";
import { SkeletonBoundary } from "@/the-kit/components/ui/skeleton";
import {
  animateFromTo,
  dispatchAnimation,
  killEngineTweens,
  onNextFrame,
  readFrame,
  setFrame,
  useAnimationEngine,
  useEngineRuntimes,
  type AnimationEngine,
} from "@/the-kit/lib/animation";
import { clearDetentPulses, pulseLimit, rubberOffset } from "@/the-kit/lib/animation/detent-pulse";
import {
  DEFAULT_DRAG_TRAVEL,
  type ValueControlProps,
  applyDetent,
  clampValue,
  normalizeDetents,
  normalizeQuantize,
  formatSteppedValue,
  nativeQuantizeStep,
  quantizeValue,
  snapValue,
  resolveModulationTone,
  resolveReturnTarget,
  stepQuantized,
  useValueControl,
  useWheelRun,
  valueToRatio,
  type NormalizedDetent,
  type ValueDetent,
  type ValueModulation,
  type ValuePickup,
  type ValueReturnTarget,
} from "@/the-kit/lib/control-value";
import { useComposedRefs } from "@/the-kit/lib/compose-refs";
import { CONTROL_CAP } from "@/the-kit/lib/control-material";
import {
  DEFAULT_CAP_STYLE,
  capMaterialStyle,
  useFaderCapMotion,
  type FaderCapColor,
  type FaderCapStyle,
  type FaderMaterial,
} from "@/the-kit/lib/fader-cap";
import { useControlSkin, type ControlSkin } from "@/the-kit/lib/control-skin";
import { useRafCallback } from "@/the-kit/hooks/use-raf-callback";
import { cn } from "@/the-kit/lib/custom-ui-utils";
import { useInlineDirectionChange, useInlineRtl } from "@/the-kit/hooks/use-inline-direction-change";
import type { MotionPreference } from "@/the-kit/lib/animation/motion";
import { withMotionStyle } from "@/the-kit/lib/animation/motion-style";

export type { FaderCapColor, FaderCapStyle, FaderMaterial };

const trackVariants = cva(
  "relative grow overflow-visible rounded-full bg-(--track) shadow-(--well-shadow) transition-[background-color] duration-(--motion-duration) ease-(--motion-ease-out) motion-reduce:transition-none",
  {
    variants: {
      trackSize: {
        theme:
          "data-[orientation=horizontal]:h-[var(--slider-track-size,0.75rem)] data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-[var(--slider-track-size,0.75rem)]",
        sm: "data-[orientation=horizontal]:h-2 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-2",
        md: "data-[orientation=horizontal]:h-3 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-3",
        lg: "data-[orientation=horizontal]:h-4 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-4",
      },
    },
    defaultVariants: {
      trackSize: "theme",
    },
  },
);

const thumbVariants = cva(
  `group relative block shrink-0 cursor-grab border border-hardware-edge ${CONTROL_CAP} text-signal transition-[border-color,background-color] duration-(--motion-duration-fast) ease-(--motion-ease-out) outline-none disabled:pointer-events-none disabled:opacity-(--disabled-opacity) has-[:focus-visible]:outline-(length:--focus-ring-width) has-[:focus-visible]:outline-offset-(--focus-ring-offset) has-[:focus-visible]:outline-focus-ring has-[:focus-visible]:outline-solid data-dragging:cursor-grabbing data-dragging:shadow-(--control-shadow-press) motion-reduce:transition-none`,
  {
    variants: {
      thumbVariant: {
        theme: "",
        square: "size-5 rounded-sm border",
        pill: "h-8 w-5 rounded-full border",
        circular: "size-6 rounded-full border-[length:calc(var(--border-size)*1.5)]",
        rectangular: "h-6 w-9 rounded-md border",
        diamond: "size-5 rotate-45 rounded-sm border",
        notch: "h-7 w-3 rounded-full border",
        capsule: "h-5 w-10 rounded-full border",
        solid:
          "size-6 rounded-full border border-primary bg-primary bg-none text-primary-foreground",
        ring: "size-6 rounded-full border-[3px] border-signal bg-transparent bg-none shadow-none data-dragging:shadow-none",
        glass: "h-6 w-9 rounded-md border border-hardware-edge bg-background/85 bg-none",
      },
    },
    defaultVariants: {
      thumbVariant: "theme",
    },
  },
);

type SliderThumbVariant =
  | "square"
  | "pill"
  | "circular"
  | "rectangular"
  | "solid"
  | "ring"
  | "glass"
  | "diamond"
  | "notch"
  | "capsule";

type ResolvedSliderThumbVariant = "theme" | SliderThumbVariant;

function normalizeThumbVariant(thumbVariant?: SliderThumbVariant): ResolvedSliderThumbVariant {
  switch (thumbVariant) {
    case undefined:
      return "theme";
    default:
      return thumbVariant;
  }
}

function renderThumbAdornment(thumbVariant: ResolvedSliderThumbVariant) {
  if (thumbVariant === "ring") return null;
  if (thumbVariant === "solid")
    return <span className="size-1.5 rounded-full bg-primary-foreground" />;
  // The grip's grooves are texture, not edges: they keep 1 px at every Border width.
  if (thumbVariant === "glass") return <span className="h-2.5 w-3 border-x-1 border-current/60" />;
  if (thumbVariant === "theme") {
    return (
      <span
        data-slot="slider-thumb-adornment"
        data-thumb-variant="theme"
        className="pointer-events-none block"
        style={{
          width: "var(--slider-thumb-adornment-width, 0.625rem)",
          height: "var(--slider-thumb-adornment-height, 0.625rem)",
          borderRadius: "var(--slider-thumb-adornment-radius, 9999px)",
          background: "var(--slider-thumb-adornment-bg, var(--signal))",
          boxShadow: "var(--slider-thumb-adornment-shadow, var(--led-glow-signal))",
        }}
      />
    );
  }

  if (thumbVariant === "pill") {
    return <span className="pointer-events-none block h-3.5 w-1 rounded-full bg-signal" />;
  }

  if (thumbVariant === "rectangular") {
    return (
      <span className="pointer-events-none block h-2.5 w-4 rounded-full bg-signal shadow-(--led-glow-signal)" />
    );
  }

  if (thumbVariant === "diamond") {
    return (
      <span className="pointer-events-none block size-2 rotate-45 rounded-[1px] bg-signal shadow-(--led-glow-signal)" />
    );
  }

  if (thumbVariant === "notch") {
    return <span className="pointer-events-none block h-3.5 w-0.75 rounded-full bg-signal" />;
  }

  if (thumbVariant === "capsule") {
    return (
      <span className="pointer-events-none block h-1.5 w-6 rounded-full bg-signal shadow-(--led-glow-signal)" />
    );
  }

  if (thumbVariant === "square") {
    return (
      <span className="pointer-events-none block size-2.5 rounded-[1px] bg-signal shadow-(--led-glow-signal)" />
    );
  }

  return <span className="pointer-events-none block size-1.5 rounded-full border border-signal" />;
}

type SliderTrackVariant = "solid" | "gradient" | "segmented" | "rail";
type SliderTrackOptions = { trackVariant?: SliderTrackVariant; segmentCount?: number };

function rangeClipStyle(
  variant: SliderTrackVariant,
  segments: number,
  vertical: boolean,
  rtl: boolean,
): React.CSSProperties {
  if (variant !== "segmented") return {};
  const count = Number.isFinite(segments) ? Math.max(2, Math.min(80, Math.round(segments))) : 12;
  return {
    maskImage: `repeating-linear-gradient(${vertical ? "to top" : rtl ? "to left" : "to right"}, var(--foreground) 0 calc(100% / ${count} - var(--slider-segment-gap, 2px)), transparent calc(100% / ${count} - var(--slider-segment-gap, 2px)) calc(100% / ${count}))`,
  };
}

function rangeTreatment(
  variant: SliderTrackVariant,
  vertical: boolean,
  skin: ControlSkin,
  rtl: boolean,
): React.CSSProperties {
  const fillGlow =
    "0 0 var(--slider-fill-glow-size, 12px) calc(2px * var(--slider-fill-glow, 1)) color-mix(in oklab, var(--signal) calc(var(--glow, 1) * var(--slider-fill-glow, 1) * 100%), transparent)";
  if (variant === "solid") {
    if (skin === "flat" || skin === "minimal" || skin === "hardware") {
      return {};
    }
    if (skin === "neon") {
      return {
        boxShadow: fillGlow,
      };
    }
    return {
      backgroundImage: `linear-gradient(${vertical ? "to top" : rtl ? "to left" : "to right"}, color-mix(in oklab, var(--signal) 32%, transparent), var(--signal))`,
      boxShadow: fillGlow,
    };
  }
  if (variant === "gradient")
    return {
      // The second stop is the theme's border accent, a neutral by default: one accent per page.
      backgroundImage: `linear-gradient(${vertical ? "to top" : rtl ? "to left" : "to right"}, var(--signal), var(--border-accent, var(--muted-foreground)))`,
      ...(skin === "neon" ? { boxShadow: fillGlow } : {}),
    };
  if (variant === "rail")
    return {
      ...(vertical
        ? { width: "2px", left: "calc(50% - 1px)" }
        : { height: "2px", top: "calc(50% - 1px)" }),
      ...(skin === "neon" ? { boxShadow: fillGlow } : {}),
    };
  return {};
}

/** Furthest the thumb shows past its stop while a drag overshoots, in pixels. */
const SLIDER_OVERSHOOT_PX = 8;

/** One value bubble for every engine: a mono readout on the popover surface. */
const SLIDER_VALUE_BUBBLE =
  "z-(--layer-raised) rounded-md border border-hardware-edge bg-popover px-2 py-0.5 font-mono text-2xs font-medium whitespace-nowrap text-popover-foreground tabular-nums shadow-(--control-shadow)";

/** The theme thumb takes its size, radius and border from the theme tokens, on instrument only. */
function sliderThemeThumbStyle(
  variant: ResolvedSliderThumbVariant,
  skin: ControlSkin,
): React.CSSProperties | undefined {
  if (variant !== "theme" || skin !== "instrument") return undefined;
  return {
    width: "var(--slider-thumb-width, 1.5rem)",
    height: "var(--slider-thumb-height, 1.5rem)",
    borderRadius: "var(--slider-thumb-radius, 9999px)",
    borderWidth: "var(--slider-thumb-border-width, 1.5px)",
  };
}

function sliderHardwareGrip(vertical: boolean): React.CSSProperties {
  return {
    background: `repeating-linear-gradient(${vertical ? "to bottom" : "to right"}, color-mix(in oklab, var(--shadow-color) 45%, transparent) 0 1px, color-mix(in oklab, var(--highlight-color) 30%, transparent) 1px 2px, transparent 2px 4px)`,
  };
}

function skinTrackClasses(skin: ControlSkin, vertical = false): string {
  switch (skin) {
    case "flat":
      return "bg-muted shadow-none";
    case "minimal":
      return cn(
        "bg-transparent shadow-none before:pointer-events-none before:absolute before:rounded-full before:bg-(--track)",
        vertical
          ? "before:inset-y-0 before:left-1/2 before:w-0.5 before:-translate-x-1/2"
          : "before:inset-x-0 before:top-1/2 before:h-0.5 before:-translate-y-1/2",
      );
    case "hardware":
      return "bg-well shadow-(--well-shadow) inset-ring-1 inset-ring-hardware-edge";
    case "neon":
      return "bg-signal/15 shadow-none inset-ring-1 inset-ring-signal/40";
    default:
      return "";
  }
}

function skinThumbClasses(skin: ControlSkin, isDefaultThumb: boolean): string {
  if (!isDefaultThumb) {
    return skin === "flat" ? "shadow-none hover:shadow-none data-dragging:shadow-none" : "";
  }
  switch (skin) {
    case "flat":
      return "size-5 rounded-full border border-control-edge bg-muted bg-none shadow-none hover:shadow-none data-dragging:shadow-none";
    case "minimal":
      return "size-4 rounded-full border-0 bg-foreground bg-none shadow-none hover:scale-110 hover:shadow-none data-dragging:scale-110 data-dragging:shadow-none motion-reduce:hover:scale-100 motion-reduce:data-dragging:scale-100";
    case "hardware":
      return "h-7 w-4 rounded-sm border border-hardware-edge data-dragging:shadow-(--control-shadow-press)";
    case "neon":
      return "size-5 rounded-full border-2 border-signal bg-background/20 bg-none shadow-[var(--led-glow-signal),inset_0_0_6px_var(--signal-glow)]";
    default:
      return "";
  }
}

function renderSkinDefaultThumbAdornment(skin: ControlSkin, vertical = false) {
  switch (skin) {
    case "flat":
      return <span className="pointer-events-none block size-2 rounded-full bg-foreground" />;
    case "minimal":
      return null;
    case "hardware":
      return (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-1"
            style={sliderHardwareGrip(vertical)}
          />
          <span className="pointer-events-none relative block h-3 w-0.5 rounded-full bg-(--highlight-color)" />
        </>
      );
    case "neon":
      return (
        <span className="pointer-events-none block size-1.5 rounded-full bg-signal shadow-(--glow-core)" />
      );
    default:
      return renderThumbAdornment("theme");
  }
}

function resolveSliderSkinDefaults(
  skin: ControlSkin,
  options: {
    trackVariant?: SliderTrackVariant;
    trackSize?: VariantProps<typeof trackVariants>["trackSize"];
  },
) {
  return {
    trackVariant: options.trackVariant ?? (skin === "minimal" ? "rail" : "solid"),
    trackSize:
      options.trackSize ??
      (skin === "minimal" || skin === "neon" || skin === "hardware" ? "sm" : "theme"),
  };
}

type SdkSliderRootProps = Omit<
  React.ComponentProps<typeof SliderPrimitive.Slider>,
  "thumbAlignment" | "locale"
> & {
  thumbAlignment?: "center" | "edge" | "edge-client-only";
  locale?: Intl.LocalesArgument;
  thumbCollisionBehavior?: "push" | "swap" | "none";
};

type SdkSliderProps = Omit<SdkSliderRootProps, "style"> &
  SliderTrackOptions &
  VariantProps<typeof trackVariants> & {
    /** Visual material shared across drag controls; sets defaults that explicit props override. */
    skin?: ControlSkin;
    thumbVariant?: SliderThumbVariant;
    capStyle?: FaderCapStyle;
    material?: FaderMaterial;
    capColor?: FaderCapColor;
    highlight?: number;
    capWidth?: number;
    capLength?: number;
    fillThickness?: number;
    style?: React.CSSProperties;
    /** Applies a stable accessible name to the rendered thumb inputs. */
    ariaLabel?: string;
    /** Uses the active global engine when omitted. */
    animationEngine?: AnimationEngine;
    /** This instance's motion: a preset name, a partial config, or `false` for none. */
    motion?: MotionPreference;
    trackClassName?: string;
    sliderThumbClassName?: string;
    showValue?: boolean;
    valueFormat?: (value: number) => string;
    slotProps?: MotionSliderSlotProps;
    renderThumb?: MotionSliderProps["renderThumb"];
    marks?: readonly SliderMark[];
    detents?: SliderDetents;
    detentPull?: number;
    quantize?: readonly number[];
    origin?: number;
    returnTo?: ValueReturnTarget;
    modulation?: ValueModulation;
    locked?: boolean;
    pickup?: ValuePickup;
    resetValue?: number;
    wheel?: boolean;
    onLimitHit?: (edge: "min" | "max") => void;
    limitFeedback?: boolean;
    onDetentHit?: (detent: NormalizedDetent) => void;
  };

export type SliderMark = { value: number; label?: React.ReactNode };

/**
 * Values the thumb is pulled to while dragging. A number places a detent every N units from
 * `min`; an array lists the values (or `{ value, strength?, label? }` objects). Each detent draws
 * a tick that lights when reached.
 */
export type SliderDetents = number | readonly ValueDetent[];

function resolveDetents(
  detents: SliderDetents | undefined,
  min: number,
  max: number,
): NormalizedDetent[] {
  if (detents === undefined) return [];
  if (typeof detents === "number") {
    if (!Number.isFinite(detents) || detents <= 0) return [];
    const count = Math.floor((max - min) / detents + 1e-9);
    return Array.from({ length: count + 1 }, (_, index) => ({
      value: min + index * detents,
      strength: 8,
    }));
  }
  return normalizeDetents(detents, min, max);
}

function detentSpacing(values: readonly number[], min: number, max: number) {
  let spacing = max - min;
  for (let index = 1; index < values.length; index += 1) {
    spacing = Math.min(spacing, values[index]! - values[index - 1]!);
  }
  return spacing;
}

function SliderDetentTicks({
  detents,
  min,
  max,
  vertical,
  engine,
  register,
}: {
  detents: readonly NormalizedDetent[];
  min: number;
  max: number;
  vertical: boolean;
  engine: AnimationEngine;
  register: (value: number, element: HTMLSpanElement | null) => void;
}) {
  const span = Math.max(Number.EPSILON, max - min);
  return detents.map((detent) => {
    const position = ((detent.value - min) / span) * 100;
    return (
      <span
        key={detent.value}
        aria-hidden="true"
        data-slot="slider-detent"
        data-value={detent.value}
        className={cn(
          "pointer-events-none absolute bg-foreground/22",
          vertical
            ? "start-full ms-[5px] h-px w-[5px] translate-y-1/2"
            : "top-full -ms-[0.5px] mt-[5px] h-[5px] w-px",
        )}
        style={vertical ? { bottom: `${position}%` } : { insetInlineStart: `${position}%` }}
      >
        <span
          ref={(element) => register(detent.value, element)}
          data-slot="slider-detent-light"
          data-animation-engine={engine}
          className="absolute -inset-px rounded-[1px] bg-signal opacity-0 shadow-(--glow-core)"
        />
      </span>
    );
  });
}

function SliderOriginTick({
  origin,
  min,
  max,
  vertical,
}: {
  origin: number;
  min: number;
  max: number;
  vertical: boolean;
}) {
  const span = Math.max(Number.EPSILON, max - min);
  const position = ((clampValue(origin, min, max) - min) / span) * 100;
  return (
    <span
      aria-hidden="true"
      data-slot="slider-origin"
      className={cn(
        "pointer-events-none absolute bg-foreground/55",
        vertical ? "inset-x-0 h-0.5 translate-y-1/2" : "inset-y-0 -ms-[0.0625rem] w-0.5",
      )}
      style={vertical ? { bottom: `${position}%` } : { insetInlineStart: `${position}%` }}
    />
  );
}

function SliderModulation({
  modulation,
  min,
  max,
  vertical,
}: {
  modulation: ValueModulation;
  min: number;
  max: number;
  vertical: boolean;
}) {
  const span = Math.max(Number.EPSILON, max - min);
  const lo = clampValue(Math.min(modulation.min, modulation.max), min, max);
  const hi = clampValue(Math.max(modulation.min, modulation.max), min, max);
  const loPct = ((lo - min) / span) * 100;
  const hiPct = ((hi - min) / span) * 100;
  const modColor = resolveModulationTone(modulation.tone);
  const valPct =
    modulation.value !== undefined
      ? ((clampValue(modulation.value, min, max) - min) / span) * 100
      : undefined;

  return (
    <>
      {hiPct > loPct && (
        <span
          aria-hidden="true"
          data-slot="slider-modulation"
          className={cn(
            "pointer-events-none absolute rounded-full opacity-45",
            vertical ? "left-[calc(50%+3px)] w-1" : "top-[calc(50%+3px)] h-1",
          )}
          style={{
            backgroundColor: modColor,
            ...(vertical
              ? { bottom: `${loPct}%`, height: `${hiPct - loPct}%` }
              : { insetInlineStart: `${loPct}%`, width: `${hiPct - loPct}%` }),
          }}
        />
      )}
      {valPct !== undefined && (
        <span
          aria-hidden="true"
          data-slot="slider-modulation-value"
          className={cn(
            "pointer-events-none absolute rounded-full",
            vertical
              ? "left-[calc(50%+2px)] h-0.5 w-2 translate-y-1/2"
              : "top-[calc(50%+2px)] -ms-[0.0625rem] h-2 w-0.5",
          )}
          style={{
            backgroundColor: modColor,
            ...(vertical ? { bottom: `${valPct}%` } : { insetInlineStart: `${valPct}%` }),
          }}
        />
      )}
    </>
  );
}

function SliderLockCue() {
  return (
    <span
      data-slot="slider-lock"
      aria-hidden="true"
      className="pointer-events-none absolute -top-1 right-0 z-(--layer-raised) flex size-4 items-center justify-center rounded-full bg-well text-muted-foreground opacity-0 shadow-(--well-shadow) transition-opacity duration-(--motion-duration-fast) ease-(--motion-ease-out) group-focus-within/lock:opacity-100 group-hover/lock:opacity-100 motion-reduce:transition-none"
    >
      <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth={2}>
        <rect x="4" y="11" width="16" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      </svg>
    </span>
  );
}

function SliderMarks({
  marks,
  min,
  max,
  vertical = false,
  skin = "instrument",
}: {
  marks: readonly SliderMark[];
  min: number;
  max: number;
  vertical?: boolean;
  skin?: ControlSkin;
}) {
  return marks.reduce<React.ReactNode[]>((items, mark) => {
    if (!Number.isFinite(mark.value) || mark.value < min || mark.value > max) return items;
    const position = ((mark.value - min) / (max - min)) * 100;
    const atStart = position <= 2;
    const atEnd = position >= 98;
    items.push(
      <span
        key={mark.value}
        aria-hidden="true"
        data-slot="slider-mark"
        className={cn(
          "pointer-events-none absolute text-2xs whitespace-nowrap tabular-nums",
          skin === "neon"
            ? "text-signal-text"
            : skin === "hardware"
              ? "font-mono text-muted-foreground"
              : "text-muted-foreground",
          vertical
            ? cn(
                "start-full ms-3",
                atStart ? "translate-y-0" : atEnd ? "translate-y-full" : "translate-y-1/2",
              )
            : cn("top-full mt-3", !atStart && !atEnd && "flex w-0 justify-center"),
        )}
        style={
          vertical
            ? { bottom: `${position}%` }
            : atEnd
              ? { insetInlineEnd: `${100 - position}%` }
              : { insetInlineStart: `${position}%` }
        }
      >
        <span
          className={cn(
            "absolute",
            skin === "neon"
              ? "bg-signal/50"
              : skin === "hardware"
                ? "bg-foreground/40"
                : skin === "minimal"
                  ? "bg-foreground/20"
                  : "bg-border",
            vertical
              ? cn("end-full me-2 h-px w-1.5", atStart ? "bottom-0" : atEnd ? "top-0" : "top-1/2")
              : cn(
                  "bottom-full mb-1 h-1.5 w-px",
                  atStart ? "start-0" : atEnd ? "end-0" : "start-1/2",
                ),
          )}
        />
        {mark.label ?? mark.value}
      </span>,
    );
    return items;
  }, []);
}

const subscribeHydration = () => () => {};

function SdkThumbContent({
  thumbProps,
  dragging,
  disabled,
  engine,
  runtimes,
  reduceMotion,
  showCast,
  showSheen,
  adornment,
  valueBubble,
}: {
  thumbProps: React.ComponentProps<"div">;
  dragging: boolean;
  disabled: boolean;
  engine: AnimationEngine;
  runtimes: ReturnType<typeof useEngineRuntimes>;
  reduceMotion: boolean;
  showCast: boolean;
  showSheen: boolean;
  adornment: React.ReactNode;
  valueBubble: React.ReactNode;
}) {
  const [hovered, setHovered] = React.useState(false);
  const sheenRef = React.useRef<HTMLSpanElement>(null);
  const castRef = React.useRef<HTMLSpanElement>(null);

  useFaderCapMotion({
    sheenRef,
    castRef,
    hovered,
    dragging,
    disabled,
    engine,
    runtimes,
    reduceMotion,
  });

  return (
    <div
      {...thumbProps}
      style={thumbProps.style}
      onPointerEnter={(event) => {
        setHovered(true);
        thumbProps.onPointerEnter?.(event);
      }}
      onPointerLeave={(event) => {
        setHovered(false);
        thumbProps.onPointerLeave?.(event);
      }}
    >
      {thumbProps.children}
      {showCast && <span ref={castRef} aria-hidden="true" data-slot="slider-thumb-cast" />}
      <span
        aria-hidden="true"
        className="pointer-events-none relative z-(--layer-raised) flex h-full w-full items-center justify-center"
      >
        {adornment}
      </span>
      {showSheen && <span ref={sheenRef} aria-hidden="true" data-slot="slider-thumb-sheen" />}
      {valueBubble}
    </div>
  );
}

const SdkSlider = React.memo(function SdkSlider({
  defaultValue,
  value,
  min = 0,
  max = 100,
  step = 1,
  trackSize,
  trackVariant: trackVariantProp,
  segmentCount = 12,
  skin: skinProp,
  thumbVariant,
  capStyle = DEFAULT_CAP_STYLE,
  material,
  capColor,
  highlight,
  capWidth,
  capLength,
  fillThickness,
  className,
  style,
  ariaLabel,
  animationEngine,
  motion,
  trackClassName,
  sliderThumbClassName,
  showValue = false,
  valueFormat,
  slotProps,
  renderThumb,
  marks = [],
  detents,
  detentPull,
  quantize,
  origin,
  returnTo,
  modulation,
  locked = false,
  pickup,
  resetValue,
  wheel = false,
  onLimitHit,
  limitFeedback = true,
  onDetentHit,
  readOnly = false,
  onKeyDownCapture,
  orientation = "horizontal",
  onValueChange,
  onValueCommit,
  thumbAlignment = "edge-client-only",
  minStepsBetweenThumbs,
  thumbCollisionBehavior = "push",
  format,
  locale,
  controller: externalController,
  "aria-label": nativeAriaLabel,
  "aria-labelledby": nativeAriaLabelledBy,
  "aria-valuetext": nativeAriaValueText,
  "aria-describedby": nativeAriaDescribedBy,
  "aria-invalid": nativeAriaInvalid,
  ...props
}: SdkSliderProps) {
  const hydrated = React.useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false,
  );
  const deferEdge = thumbAlignment === "edge-client-only" && !hydrated;
  const lightRefs = React.useRef(new Map<number, HTMLSpanElement>());
  const lightFrameRefs = React.useRef(new Map<number, number>());
  const thumbRefs = React.useRef(new Map<number, HTMLDivElement>());
  const trackElRef = React.useRef<HTMLDivElement>(null);
  const {
    effectiveAnimationEngine,
    reduceMotion,
    motion: timing,
    motionStyle,
  } = useAnimationEngine(animationEngine, { motion });
  const runtimes = useEngineRuntimes(effectiveAnimationEngine, timing);
  const quantizedValues = React.useMemo(
    () => normalizeQuantize(quantize, min, max),
    [quantize, min, max],
  );
  const normalizedDetents = React.useMemo(
    () => resolveDetents(detents, min, max),
    [detents, min, max],
  );
  const detentValues = React.useMemo(
    () => normalizedDetents.map((detent) => detent.value),
    [normalizedDetents],
  );
  const detentSet = React.useMemo(() => new Set(detentValues), [detentValues]);
  const spacing = detentSpacing(detentValues, min, max);
  const pull = detentPull ?? spacing * 0.16;
  const resolvedOrigin = origin !== undefined ? clampValue(origin, min, max) : undefined;
  const returnTarget = resolveReturnTarget(returnTo, min, max, resolvedOrigin, quantizedValues);
  const isReadOnly = Boolean(readOnly || locked);

  const snapScalar = React.useCallback(
    (candidate: number) =>
      quantizedValues.length > 0
        ? quantizeValue(clampValue(candidate, min, max), quantizedValues, min, max)
        : candidate,
    [max, min, quantizedValues],
  );

  const initialUncontrolled = React.useMemo(() => {
    if (defaultValue === undefined) return quantizedValues.at(0);
    return Array.isArray(defaultValue) ? defaultValue.map(snapScalar) : snapScalar(defaultValue);
  }, [defaultValue, quantizedValues, snapScalar]);

  const [uncontrolledValue, setUncontrolledValue] = React.useState(initialUncontrolled);
  const ownsValue =
    (normalizedDetents.length > 0 ||
      quantizedValues.length > 0 ||
      resolvedOrigin !== undefined ||
      returnTarget !== null ||
      pickup === "relative" ||
      pickup === "catch") &&
    value === undefined;
  const previousRef = React.useRef<readonly number[]>([]);
  const initialValuesRef = React.useRef<number | number[]>(0);
  const registerLight = React.useCallback((detent: number, element: HTMLSpanElement | null) => {
    if (element) lightRefs.current.set(detent, element);
    else lightRefs.current.delete(detent);
  }, []);
  const values = React.useMemo(() => {
    const raw = value ?? uncontrolledValue ?? quantizedValues[0] ?? min;
    return (Array.isArray(raw) ? raw : [raw]).map(snapScalar);
  }, [min, quantizedValues, snapScalar, uncontrolledValue, value]);

  if (initialValuesRef.current === 0 && values.length > 0) {
    initialValuesRef.current = values.length === 1 ? values[0]! : [...values];
  }
  const [localController] = React.useState(() => SliderPrimitive.createSliderController());
  const controller = externalController ?? localController;
  const drag = React.useRef<{
    pointer: number;
    index: number;
    offset: number;
    changed: boolean;
    track: HTMLElement;
    reason: "track-press" | "drag";
    rect: DOMRect;
    rtl: boolean;
    inset: number;
    length: number;
  } | null>(null);
  const pickupDragRef = React.useRef<{
    pointerId: number;
    index: number;
    startValue: number;
    lastValue: number;
    ratio: number;
    x: number;
    y: number;
    caught: boolean;
    pointerRatio: number;
    catchTargetRatio: number;
    catchSide: number;
    track: HTMLElement;
    rtl: boolean;
    length: number;
  } | null>(null);
  const pointerThumb = React.useRef<number | null>(null);
  const pointerStart = React.useRef<SliderValue>(min);
  const [dragIndex, setDragIndex] = React.useState<number | null>(null);
  const gap = (minStepsBetweenThumbs ?? 0) * step;
  // The SDK writes this grid onto the native range. It must contain every allowed value.
  const nativeStep = React.useMemo(
    () => nativeQuantizeStep(step, min, quantizedValues),
    [min, quantizedValues, step],
  );
  const maxStep = min + Math.floor((max - min) / nativeStep + 1e-9) * nativeStep;

  function boundedValue(target: number, lower: number, upper: number): number | undefined {
    if (lower > upper) return undefined;
    if (!quantizedValues.length) {
      return clampValue(snapValue(target, min, maxStep, step), lower, upper);
    }
    const allowed = quantizedValues.filter((entry) => entry >= lower && entry <= upper);
    return allowed.length ? quantizeValue(target, allowed) : undefined;
  }

  function thumbValue(current: number[], index: number, candidate: number) {
    const lower = index === 0 ? min : current[index - 1]! + gap;
    const upper = index === current.length - 1 ? maxStep : current[index + 1]! - gap;
    return boundedValue(candidate, lower, upper);
  }

  const trackTravelPx = React.useCallback(
    (trackEl?: HTMLElement | null) => {
      const target = trackEl ?? trackElRef.current;
      if (!target) return DEFAULT_DRAG_TRAVEL;
      const rect = target.getBoundingClientRect();
      const length = orientation === "vertical" ? rect.height : rect.width;
      return length >= 1 ? length : DEFAULT_DRAG_TRAVEL;
    },
    [orientation],
  );

  const resolveDragScalar = React.useCallback(
    (candidate: number, reason: string, travel?: number) => {
      if (reason === "drag" && normalizedDetents.length > 0) {
        if (detentPull !== undefined) {
          const nearest = detentValues.reduce((best, detent) =>
            Math.abs(detent - candidate) < Math.abs(best - candidate) ? detent : best,
          );
          const pulled = Math.abs(nearest - candidate) <= pull ? nearest : candidate;
          return quantizedValues.length > 0
            ? quantizeValue(pulled, quantizedValues, min, max)
            : pulled;
        }
        const match = applyDetent(valueToRatio(candidate, min, max), normalizedDetents, {
          min,
          max,
          step,
          travel: travel ?? trackTravelPx(),
          quantize: quantizedValues,
        });
        return match.value;
      }
      return snapScalar(candidate);
    },
    [
      detentPull,
      detentValues,
      max,
      min,
      normalizedDetents,
      pull,
      quantizedValues,
      snapScalar,
      step,
      trackTravelPx,
    ],
  );

  const springThumbToReturn = React.useCallback(
    (releaseVal: number, targetVal: number, index = 0) => {
      if (reduceMotion) return;
      const thumb = thumbRefs.current.get(index);
      if (!thumb) return;
      const releaseRatio = valueToRatio(releaseVal, min, max);
      const returnRatio = valueToRatio(targetVal, min, max);
      if (releaseRatio === returnRatio) return;
      const length = trackTravelPx();
      const vertical = orientation === "vertical";
      const rtl =
        !vertical && trackElRef.current && getComputedStyle(trackElRef.current).direction === "rtl";
      const deltaPx = (releaseRatio - returnRatio) * length;
      const from = vertical ? { y: -deltaPx } : { x: rtl ? -deltaPx : deltaPx };
      const to = vertical ? { y: 0 } : { x: 0 };
      animateFromTo(effectiveAnimationEngine, runtimes, thumb, from, to, { ease: "spring" });
    },
    [effectiveAnimationEngine, max, min, orientation, reduceMotion, runtimes, trackTravelPx],
  );

  // SDK owns values, forms and keys; only pointer collisions need custom handling.
  function applyMoveRange(
    clientX: number,
    clientY: number,
    nativeEvent: PointerEvent,
    reason: "track-press" | "drag" = "drag",
  ) {
    const active = drag.current;
    if (!active) return;
    const current = controller.getValue();
    if (!Array.isArray(current)) return;
    const { rect, rtl, inset, length } = active;
    if (length <= 0) return;
    const vertical = orientation === "vertical";
    const coordinate = vertical
      ? rect.bottom - clientY
      : rtl
        ? rect.right - clientX
        : clientX - rect.left;
    const raw = min + ((coordinate - inset - active.offset) / length) * (max - min);
    const target = resolveDragScalar(
      quantizedValues.length ? raw : snapValue(raw, min, maxStep, step),
      reason,
      length,
    );
    const { next, index } = rangeDragValues(current, active.index, target);
    if (next.every((v, i) => v === current[i])) return;
    if (controller.setValue(next, { reason, event: nativeEvent })) {
      active.reason = reason;
      active.changed = true;
      if (index !== active.index) {
        active.index = index;
        setDragIndex(index);
        controller.focus(index);
      }
    }
  }

  const rafMoveRange = useRafCallback(
    (clientX: number, clientY: number, nativeEvent: PointerEvent) => {
      applyMoveRange(clientX, clientY, nativeEvent, "drag");
    },
  );

  function rangeDragValues(current: number[], activeIndex: number, target: number) {
    const next = [...current];
    let index = activeIndex;
    if (thumbCollisionBehavior === "swap") {
      while (index < next.length - 1 && target > next[index + 1]!) {
        next[index] = next[index + 1]!;
        index += 1;
      }
      while (index > 0 && target < next[index - 1]!) {
        next[index] = next[index - 1]!;
        index -= 1;
      }
      const destination = thumbValue(next, index, target);
      if (destination === undefined) {
        const blocked = [...current];
        blocked[activeIndex] = thumbValue(current, activeIndex, target) ?? current[activeIndex]!;
        return { next: blocked, index: activeIndex };
      }
      next[index] = destination;
    } else if (thumbCollisionBehavior === "push") {
      // Reserve a legal position for each neighbour, including uneven quantize lists.
      let lower = min;
      let upper = maxStep;
      for (let i = 0; i < index; i++) {
        lower = (boundedValue(lower, lower, maxStep) ?? Infinity) + gap;
      }
      for (let i = next.length - 1; i > index; i--) {
        upper = (boundedValue(upper, min, upper) ?? -Infinity) - gap;
      }
      const bounded = boundedValue(target, lower, upper);
      if (bounded === undefined) return { next: current, index: activeIndex };
      next[index] = bounded;
      for (let i = index + 1; i < next.length; i++) {
        next[i] = boundedValue(next[i]!, next[i - 1]! + gap, maxStep) ?? current[i]!;
      }
      for (let i = index - 1; i >= 0; i--) {
        next[i] = boundedValue(next[i]!, min, next[i + 1]! - gap) ?? current[i]!;
      }
    } else {
      next[index] = thumbValue(current, index, target) ?? current[index]!;
    }
    return { next, index };
  }

  function startRange(event: React.PointerEvent<HTMLDivElement>) {
    if (
      event.defaultPrevented ||
      drag.current ||
      values.length < 2 ||
      thumbCollisionBehavior === "none" ||
      props.disabled ||
      isReadOnly ||
      event.button !== 0 ||
      event.currentTarget.closest("[data-disabled]")
    )
      return;
    const track = event.currentTarget.querySelector<HTMLElement>('[data-slot="slider-track"]');
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const vertical = orientation === "vertical";
    const rtl = !vertical && getComputedStyle(track).direction === "rtl";
    const position = vertical ? event.clientY : event.clientX;
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-slot="slider-thumb"]');
    const centers = [...thumbRefs.current.entries()].map(([index, element]) => {
      const box = element.getBoundingClientRect();
      return { index, center: vertical ? box.top + box.height / 2 : box.left + box.width / 2 };
    });
    const nearest = centers.reduce<{ index: number; center: number } | undefined>(
      (best, candidate) =>
        !best || Math.abs(candidate.center - position) < Math.abs(best.center - position)
          ? candidate
          : best,
      undefined,
    );
    const selected = target
      ? centers.find((item) => item.index === Number(target.dataset.index))
      : nearest;
    if (!selected || (vertical ? rect.height : rect.width) <= 0) return;
    event.preventDefault();
    const offset = target
      ? vertical || rtl
        ? selected.center - position
        : position - selected.center
      : 0;
    const selectedThumb = thumbRefs.current.get(selected.index);
    const inset =
      thumbAlignment === "center"
        ? 0
        : (vertical ? (selectedThumb?.offsetHeight ?? 0) : (selectedThumb?.offsetWidth ?? 0)) / 2;
    const length = (vertical ? rect.height : rect.width) - 2 * inset;
    drag.current = {
      pointer: event.pointerId,
      index: selected.index,
      offset,
      changed: false,
      track,
      reason: target ? "drag" : "track-press",
      rect,
      rtl,
      inset,
      length,
    };
    rafMoveRange.cancel();
    setDragIndex(selected.index);
    controller.focus(selected.index);
    event.currentTarget.setPointerCapture(event.pointerId);
    if (!target) applyMoveRange(event.clientX, event.clientY, event.nativeEvent, "track-press");
  }

  function endRange(event: React.PointerEvent<HTMLDivElement>) {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    rafMoveRange.flush();
    drag.current = null;
    setDragIndex(null);
    if (returnTarget !== null) return;
    if (active.changed)
      onValueCommit?.(controller.getValue(), {
        reason: active.reason,
        event: event.nativeEvent,
        thumb: active.index,
        source:
          event.pointerType === "touch" ? "touch" : event.pointerType === "pen" ? "pen" : "mouse",
      });
  }

  const skin = useControlSkin(skinProp);
  const skinDefaults = resolveSliderSkinDefaults(skin, {
    trackVariant: trackVariantProp,
    trackSize: trackSize ?? undefined,
  });
  const trackVariant = skinDefaults.trackVariant;
  const normalizedThumbVariant = normalizeThumbVariant(thumbVariant);
  const resolvedTrackSize = skinDefaults.trackSize ?? "theme";
  const resolvedAriaLabel = ariaLabel ?? nativeAriaLabel ?? "Slider";
  // A visible label (`aria-labelledby`) names the one handle, the element with role="slider". A
  // range keeps "<label> handle <n>" so each handle has its own name.
  const handleLabelledBy =
    nativeAriaLabelledBy && (ariaLabel === null || ariaLabel === undefined) && (nativeAriaLabel === null || nativeAriaLabel === undefined)
      ? nativeAriaLabelledBy
      : undefined;
  const thumbVariantClass =
    normalizedThumbVariant === "theme"
      ? thumbVariants({ thumbVariant: "theme" })
      : thumbVariants({ thumbVariant: normalizedThumbVariant });
  const thumbStyle = sliderThemeThumbStyle(normalizedThumbVariant, skin);
  const {
    className: trackSlotClassName,
    ref: trackSlotRef,
    ...trackSlotProps
  } = slotProps?.track ?? {};
  const trackRefs = useComposedRefs(trackElRef, trackSlotRef);
  const {
    className: rangeSlotClassName,
    style: rangeSlotStyle,
    ...rangeSlotProps
  } = slotProps?.range ?? {};
  const {
    className: thumbSlotClassName,
    style: thumbSlotStyle,
    ref: thumbSlotRef,
    ...thumbSlotProps
  } = slotProps?.thumb ?? {};
  const { className: valueSlotClassName, ...valueSlotProps } = slotProps?.value ?? {};

  const lightDetent = React.useCallback(
    (detent: number) => {
      const light = lightRefs.current.get(detent);
      if (!light || reduceMotion) return;
      const pendingFrame = lightFrameRefs.current.get(detent);
      if (pendingFrame !== undefined) cancelAnimationFrame(pendingFrame);
      killEngineTweens(runtimes, light);
      dispatchAnimation(
        "css",
        runtimes,
        [{ element: light, props: { opacity: 1, scale: 1.4, transition: "none" } }],
        { duration: 0 },
      );
      const frame = onNextFrame(() => {
        lightFrameRefs.current.delete(detent);
        if (effectiveAnimationEngine !== "css") light.style.transition = "none";
        dispatchAnimation(
          effectiveAnimationEngine,
          runtimes,
          [{ element: light, props: { opacity: 0, scale: 1 } }],
          {
            duration: 260,
            ease: "snappy",
          },
        );
      });
      lightFrameRefs.current.set(detent, frame);
    },
    [effectiveAnimationEngine, reduceMotion, runtimes],
  );

  const hitDetent = (detentValue: number) => {
    lightDetent(detentValue);
    const detent = normalizedDetents.find((entry) => entry.value === detentValue);
    if (detent) onDetentHit?.(detent);
  };

  // The limit pulse plays once per arrival at an end, on the thumb that got there.
  // When keyboard/wheel travel animates `thumb`, wait until travel settles so `pulseLimit`
  // never kills the travel tween mid-flight.
  const limitTimerRef = React.useRef<number | null>(null);
  const edgeRef = React.useRef<Array<"min" | "max" | null>>([]);
  const pulseEdges = (landed: readonly number[]) => {
    if (!limitFeedback) return;
    const pointerActive =
      pointerThumb.current !== null || drag.current !== null || pickupDragRef.current !== null;
    landed.forEach((current, index) => {
      const edge = current <= min ? "min" : current >= maxStep ? "max" : null;
      if (edge && edgeRef.current[index] !== edge) {
        const trigger = () => {
          const thumb = thumbRefs.current.get(index) ?? null;
          if (!thumb) return;
          if (effectiveAnimationEngine === "gsap") {
            const axis = orientation === "vertical" ? "y" : "x";
            if (Math.abs(readFrame(thumb)[axis]) < 0.5) thumb.style.transform = "";
          }
          pulseLimit({
            engine: effectiveAnimationEngine,
            runtimes,
            element: thumb,
            reduceMotion,
            edge,
            axis: orientation === "vertical" ? "y" : "x",
          });
        };
        if (pointerActive || reduceMotion) {
          trigger();
        } else {
          if (limitTimerRef.current !== null) window.clearTimeout(limitTimerRef.current);
          limitTimerRef.current = window.setTimeout(
            () => {
              limitTimerRef.current = null;
              trigger();
            },
            timing.scaleDuration(220) + 24,
          );
        }
        onLimitHit?.(edge);
      }
      edgeRef.current[index] = edge;
    });
  };

  // A single thumb dragged past an end follows the pointer a short way, then springs back.
  const bandRef = React.useRef<{ thumb: HTMLElement; shown: boolean } | null>(null);
  const bandThumb = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!limitFeedback || reduceMotion || values.length !== 1 || pointerThumb.current === null)
      return;
    const track = trackElRef.current;
    const thumb = thumbRefs.current.get(0);
    if (!track || !thumb) return;
    const rect = track.getBoundingClientRect();
    const vertical = orientation === "vertical";
    const rtl = !vertical && getComputedStyle(track).direction === "rtl";
    const inset =
      thumbAlignment === "center" ? 0 : (vertical ? thumb.offsetHeight : thumb.offsetWidth) / 2;
    const length = (vertical ? rect.height : rect.width) - 2 * inset;
    if (length < 1) return;
    const ratio = vertical
      ? (rect.bottom - event.clientY - inset) / length
      : rtl
        ? (rect.right - event.clientX - inset) / length
        : (event.clientX - rect.left - inset) / length;
    const excess = ratio < 0 ? ratio : ratio > 1 ? ratio - 1 : 0;
    if (excess === 0) {
      if (bandRef.current?.shown) releaseBand();
      return;
    }
    const px = rubberOffset(excess, length, SLIDER_OVERSHOOT_PX);
    bandRef.current = { thumb, shown: true };
    setFrame(
      effectiveAnimationEngine,
      runtimes,
      thumb,
      vertical ? { y: -px } : { x: rtl ? -px : px },
    );
  };
  const releaseBand = () => {
    const band = bandRef.current;
    bandRef.current = null;
    if (!band?.shown) return;
    const vertical = orientation === "vertical";
    const shown = readFrame(band.thumb);
    animateFromTo(
      effectiveAnimationEngine,
      runtimes,
      band.thumb,
      vertical ? { y: shown.y } : { x: shown.x },
      vertical ? { y: 0 } : { x: 0 },
      { ease: "spring" },
    );
  };

  const resetToDefault = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || isReadOnly || props.disabled) return;
    if ((event.target as Element).closest('[data-slot="slider-value"]')) return;
    const current = controller.getValue();
    const base = resetValue ?? defaultValue ?? initialValuesRef.current;
    const rangeBase = Array.isArray(base) ? base : [base];
    const next = Array.isArray(current)
      ? current.map((entry, index) => snapScalar(clampValue(rangeBase[index] ?? entry, min, max)))
      : snapScalar(clampValue(rangeBase[0]!, min, max));
    const same = Array.isArray(next)
      ? next.every((entry, index) => entry === (current as number[])[index])
      : next === current;
    if (same) return;
    if (!controller.setValue(next, { reason: "reset", event: event.nativeEvent })) return;
    onValueCommit?.(next, {
      reason: "reset",
      event: event.nativeEvent,
      thumb: 0,
      source: "mouse",
    } as never);
  };

  const wheelRef = React.useRef<HTMLDivElement>(null);
  const wheelRun = useWheelRun<readonly number[]>(
    values,
    (next, event) =>
      onValueCommit?.(Array.isArray(controller.getValue()) ? [...next] : next[0]!, {
        reason: "imperative",
        event,
        thumb: 0,
        source: "mouse",
      } as never),
    (a, b) => a.length === b.length && a.every((entry, index) => entry === b[index]),
  );
  React.useEffect(() => {
    const element = wheelRef.current;
    if (!wheel || !element || isReadOnly || props.disabled) return;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return;
      const delta = event.deltaY !== 0 ? event.deltaY : event.deltaX;
      if (delta === 0) return;
      event.preventDefault();
      const current = controller.getValue();
      const index = Math.max(0, Math.min(values.length - 1, pointerThumb.current ?? 0));
      const scalar = Array.isArray(current) ? current[index]! : current;
      const amount = event.shiftKey ? (props.largeStep ?? step * 10) : step;
      const target =
        quantizedValues.length > 0
          ? stepQuantized(scalar, delta < 0 ? 1 : -1, quantizedValues, { min, max })
          : scalar + (delta < 0 ? amount : -amount);
      const bounded = Array.isArray(current)
        ? (thumbValue(current, index, target) ?? scalar)
        : snapScalar(clampValue(snapValue(target, min, maxStep, step), min, maxStep));
      if (bounded === scalar) return;
      const next = Array.isArray(current)
        ? current.map((entry, i) => (i === index ? bounded : entry))
        : bounded;
      if (!controller.setValue(next, { reason: "imperative", event })) return;
      wheelRun.notch(Array.isArray(next) ? next : [next], event);
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  });

  React.useEffect(() => {
    const lights = lightRefs.current;
    const frames = lightFrameRefs.current;
    const thumbs = thumbRefs.current;
    return () => {
      if (limitTimerRef.current !== null) {
        window.clearTimeout(limitTimerRef.current);
        limitTimerRef.current = null;
      }
      clearDetentPulses(runtimes, frames, ...lights.values());
      killEngineTweens(runtimes, ...thumbs.values());
    };
  }, [runtimes]);

  React.useEffect(() => {
    const inputs = [...thumbRefs.current.values()].flatMap((thumb) => [
      ...thumb.querySelectorAll("input"),
    ]);
    for (const input of inputs) {
      if (nativeAriaInvalid !== undefined)
        input.setAttribute("aria-invalid", String(nativeAriaInvalid));
      if (isReadOnly) input.setAttribute("aria-readonly", "true");
      else input.removeAttribute("aria-readonly");
    }
    return () => {
      if (nativeAriaInvalid === undefined) return;
      for (const input of inputs) {
        if (input.getAttribute("aria-invalid") === String(nativeAriaInvalid))
          input.removeAttribute("aria-invalid");
      }
    };
  }, [isReadOnly, nativeAriaInvalid, values.length]);

  // The SDK writes the new position at once. Keys, the wheel, a reset and outside value changes
  // are replayed from the old one: the thumb and the fill travel through the selected engine
  // (220 ms, power2.out). A pointer drag, a release spring and a resize stay as the SDK draws them.
  const skipTravelRef = React.useRef(false);
  const travelStateRef = React.useRef<{
    values: readonly number[];
    thumbs: number[];
    fills: Array<[number, number]>;
  } | null>(null);
  React.useLayoutEffect(() => {
    const track = trackElRef.current;
    if (!track) return;
    const vertical = orientation === "vertical";
    const start = (element: HTMLElement) => (vertical ? element.offsetTop : element.offsetLeft);
    const size = (element: HTMLElement) => (vertical ? element.offsetHeight : element.offsetWidth);
    const thumbs = [...thumbRefs.current.entries()]
      .sort(([a], [b]) => a - b)
      .map(([, element]) => element);
    const fills = [...track.querySelectorAll<HTMLElement>('[data-slot="slider-range-clip"] > *')];
    const now = {
      values,
      thumbs: thumbs.map(start),
      fills: fills.map((element): [number, number] => [start(element), size(element)]),
    };
    const before = travelStateRef.current;
    travelStateRef.current = now;
    const skip = skipTravelRef.current;
    skipTravelRef.current = false;
    const pointerBusy =
      pointerThumb.current !== null || drag.current !== null || pickupDragRef.current !== null;
    const changed =
      !!before &&
      (before.values.length !== values.length ||
        before.values.some((entry, i) => entry !== values[i]));
    if (!before || !changed || skip || pointerBusy || reduceMotion || deferEdge) return;
    const axis = vertical ? "y" : "x";
    const scale = vertical ? "scaleY" : "scaleX";
    const options = { ease: "power2.out", duration: 220 };
    if (
      limitTimerRef.current !== null &&
      !values.some((entry) => entry <= min || entry >= maxStep)
    ) {
      window.clearTimeout(limitTimerRef.current);
      limitTimerRef.current = null;
    }
    thumbs.forEach((thumb, index) => {
      const was = before.thumbs[index];
      if (was === undefined || was === now.thumbs[index]) return;
      const shown = readFrame(thumb);
      killEngineTweens(runtimes, thumb);
      const fromFrame: Record<string, number> = { [axis]: shown[axis] + was - now.thumbs[index]! };
      const toFrame: Record<string, number> = { [axis]: 0 };
      if (Math.abs(shown.scaleX - 1) > 0.005 || Math.abs(shown.scaleY - 1) > 0.005) {
        fromFrame.scale = shown.scaleX;
        toFrame.scale = 1;
      }
      animateFromTo(effectiveAnimationEngine, runtimes, thumb, fromFrame, toFrame, options);
    });
    fills.forEach((fill, index) => {
      const was = before.fills[index];
      const to = now.fills[index]!;
      if (!was || (was[0] === to[0] && was[1] === to[1]) || to[1] < 1) return;
      fill.style.transformOrigin = vertical ? "50% 0" : "0 50%";
      const shown = readFrame(fill);
      killEngineTweens(runtimes, fill);
      animateFromTo(
        effectiveAnimationEngine,
        runtimes,
        fill,
        { [axis]: shown[axis] + was[0] - to[0], [scale]: (was[1] || 1) / to[1] },
        { [axis]: 0, [scale]: 1 },
        options,
      );
    });
    if (effectiveAnimationEngine === "gsap") {
      const clearTimer = window.setTimeout(
        () => {
          for (const thumb of thumbs) {
            if (Math.abs(readFrame(thumb)[axis]) < 0.5) thumb.style.transform = "";
          }
          for (const fill of fills) {
            if (Math.abs(readFrame(fill)[axis]) < 0.5) fill.style.transform = "";
          }
        },
        timing.scaleDuration(options.duration) + 24,
      );
      return () => window.clearTimeout(clearTimer);
    }
  });

  const resolvedLocale = React.useMemo(
    () => ((locale === null || locale === undefined) ? undefined : new Intl.NumberFormat(locale).resolvedOptions().locale),
    [locale],
  );

  function returnThumb(index: number, event: PointerEvent, source: "mouse" | "touch" | "pen") {
    if (returnTarget === null) return;
    skipTravelRef.current = true;
    const current = controller.getValue();
    const release = Array.isArray(current) ? current[index]! : current;
    const target = Array.isArray(current)
      ? (thumbValue(current, index, returnTarget) ?? release)
      : (boundedValue(returnTarget, min, maxStep) ?? release);
    const next = Array.isArray(current)
      ? current.map((v, i) => (i === index ? target : v))
      : target;
    if (target !== release && !controller.setValue(next, { reason: "drag", event })) return;
    onValueCommit?.(next, { reason: "drag", event, thumb: index, source });
    springThumbToReturn(release, target, index);
  }

  // The SDK owns document listeners and may flush one last move after our pointerup.
  // Keep this guard through release, without suppressing keys or the configured return.
  const interrupted = React.useRef(false);
  const pointerOwner = React.useRef<number | null>(null);
  const handleControlPointerDownCapture = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || props.disabled || isReadOnly) return;
    if (pointerOwner.current !== null && pointerOwner.current !== event.pointerId) {
      event.preventDefault();
      return;
    }
    pointerOwner.current = event.pointerId;
    interrupted.current = false;
    wheelRun.finish();
    const isRelativeOrCatch = pickup === "relative" || pickup === "catch";
    const targetThumb = (event.target as Element).closest<HTMLElement>(
      '[data-slot="slider-thumb"]',
    );
    pointerThumb.current = Number(targetThumb?.dataset.index ?? 0);
    pointerStart.current = controller.getValue();
    if (!isRelativeOrCatch || targetThumb) return;

    const track = trackElRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const vertical = orientation === "vertical";
    const rtl = !vertical && getComputedStyle(track).direction === "rtl";
    const length = vertical ? rect.height : rect.width;
    if (length < 1) return;

    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);

    const pointerRatio = clampValue(
      vertical
        ? (rect.bottom - event.clientY) / length
        : rtl
          ? (rect.right - event.clientX) / length
          : (event.clientX - rect.left) / length,
      0,
      1,
    );
    const currentArr = controller.getValue();
    const list = Array.isArray(currentArr) ? currentArr : [currentArr];
    let index = 0;
    if (list.length > 1) {
      let bestDist = Infinity;
      list.forEach((v, i) => {
        const d = Math.abs(valueToRatio(v, min, max) - pointerRatio);
        if (d < bestDist) {
          bestDist = d;
          index = i;
        }
      });
    }
    const startVal = list[index] ?? min;
    const currentRatio = valueToRatio(startVal, min, max);
    const diff = pointerRatio - currentRatio;
    controller.focus(index);
    setDragIndex(index);
    pickupDragRef.current = {
      pointerId: event.pointerId,
      index,
      startValue: startVal,
      lastValue: startVal,
      ratio: currentRatio,
      x: event.clientX,
      y: event.clientY,
      caught: pickup !== "catch" || Math.abs(diff) <= 0.005,
      pointerRatio,
      catchTargetRatio: currentRatio,
      catchSide: Math.sign(diff),
      track,
      rtl,
      length: Math.max(1, length),
    };
    rafEmitPickup.cancel();
  };

  const rafEmitPickup = useRafCallback((nextScalar: number, nativeEvent: PointerEvent) => {
    const pDrag = pickupDragRef.current;
    if (!pDrag) return;
    const cur = controller.getValue();
    const moved = Array.isArray(cur) ? rangeDragValues(cur, pDrag.index, nextScalar) : null;
    if (
      !controller.setValue(moved?.next ?? nextScalar, {
        reason: "drag",
        event: nativeEvent,
      })
    )
      return;
    if (moved && moved.index !== pDrag.index) {
      pDrag.index = moved.index;
      setDragIndex(moved.index);
      controller.focus(moved.index);
    }
    pDrag.lastValue = moved ? moved.next[moved.index]! : nextScalar;
    if (detentSet.has(nextScalar)) hitDetent(nextScalar);
  });

  const interruptDrag = () => {
    interrupted.current = true;
    rafEmitPickup.cancel();
    rafMoveRange.cancel();
    bandRef.current = null;
  };
  const trackRtl = useInlineRtl(trackElRef, orientation === "horizontal", () => {
    if (pointerOwner.current !== null) interruptDrag();
    // Logical layout already moved the base boxes. Discard physical replay offsets,
    // including a running release spring. The next render records the new boxes.
    travelStateRef.current = null;
    for (const thumb of thumbRefs.current.values()) {
      setFrame(effectiveAnimationEngine, runtimes, thumb, { x: 0, scale: 1 });
    }
    const fills = trackElRef.current?.querySelectorAll<HTMLElement>(
      '[data-slot="slider-range-clip"] > *',
    );
    fills?.forEach((fill) =>
      setFrame(effectiveAnimationEngine, runtimes, fill, { x: 0, scaleX: 1 }),
    );
  });

  const handleControlPointerMoveCapture = (event: React.PointerEvent<HTMLDivElement>) => {
    if (pointerOwner.current !== event.pointerId || interrupted.current) return;
    const pDrag = pickupDragRef.current;
    if (pDrag && pDrag.pointerId === event.pointerId) {
      const vertical = orientation === "vertical";
      const delta = vertical
        ? pDrag.y - event.clientY
        : pDrag.rtl
          ? pDrag.x - event.clientX
          : event.clientX - pDrag.x;
      const deltaRatio = (delta / pDrag.length) * (event.shiftKey ? 0.1 : 1);
      pDrag.x = event.clientX;
      pDrag.y = event.clientY;
      if (!pDrag.caught) {
        pDrag.pointerRatio += deltaRatio;
        const crossed =
          (pDrag.catchSide <= 0 && pDrag.pointerRatio >= pDrag.catchTargetRatio) ||
          (pDrag.catchSide >= 0 && pDrag.pointerRatio <= pDrag.catchTargetRatio);
        if (!crossed) return;
        pDrag.caught = true;
        pDrag.ratio = clampValue(pDrag.pointerRatio, 0, 1);
      } else {
        pDrag.ratio = clampValue(pDrag.ratio + deltaRatio, 0, 1);
      }
      const rawCandidate = min + pDrag.ratio * (max - min);
      const nextScalar = resolveDragScalar(rawCandidate, "drag", pDrag.length);
      if (nextScalar === pDrag.lastValue) return;
      rafEmitPickup(nextScalar, event.nativeEvent);
      return;
    }
    if (drag.current?.pointer === event.pointerId) {
      rafMoveRange(event.clientX, event.clientY, event.nativeEvent);
    }
    bandThumb(event);
  };

  const finishPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    if (pointerOwner.current !== event.pointerId) return false;
    pointerOwner.current = null;
    // Up or cancel can arrive before the observer sees the new direction.
    const track = trackElRef.current;
    if (
      orientation === "horizontal" &&
      track &&
      trackRtl !== (getComputedStyle(track).direction === "rtl")
    )
      interruptDrag();
    releaseBand();
    return true;
  };

  const handleControlPointerUpCapture = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!finishPointer(event)) return;
    const source =
      event.pointerType === "touch" ? "touch" : event.pointerType === "pen" ? "pen" : "mouse";
    const pDrag = pickupDragRef.current;
    if (pDrag && pDrag.pointerId === event.pointerId) {
      rafEmitPickup.flush();
      pickupDragRef.current = null;
      setDragIndex(null);
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      pointerThumb.current = null;
      if (returnTarget !== null) {
        returnThumb(pDrag.index, event.nativeEvent, source);
        return;
      }
      if (pDrag.lastValue !== pDrag.startValue) {
        const cur = controller.getValue();
        onValueCommit?.(cur, {
          reason: "drag",
          event: event.nativeEvent,
          thumb: pDrag.index,
          source,
        });
      }
      return;
    }

    const activeIndex = drag.current?.index ?? pointerThumb.current;
    endRange(event);
    pointerThumb.current = null;
    if (activeIndex !== null && !isReadOnly && !props.disabled) {
      returnThumb(activeIndex, event.nativeEvent, source);
    }
  };

  const handleControlPointerCancel = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!finishPointer(event)) return;
    pointerThumb.current = null;
    if (
      pickupDragRef.current?.pointerId === event.pointerId ||
      drag.current?.pointer === event.pointerId
    ) {
      rafEmitPickup.cancel();
      rafMoveRange.cancel();
      pickupDragRef.current = null;
      drag.current = null;
      setDragIndex(null);
      if (!interrupted.current)
        controller.setValue(pointerStart.current, { reason: "restore", event: event.nativeEvent });
    }
    // A stolen capture does not detach the SDK's document listeners.
    interrupted.current = true;
  };

  const originPct =
    resolvedOrigin !== undefined && values.length === 1
      ? ((resolvedOrigin - min) / Math.max(Number.EPSILON, max - min)) * 100
      : null;
  const valPct =
    values.length === 1
      ? ((clampValue(values[0]!, min, max) - min) / Math.max(Number.EPSILON, max - min)) * 100
      : null;

  return (
    <SliderPrimitive.Slider
      data-slot="slider"
      data-engine="ui-sdk"
      data-skin={skin}
      data-cap-style={capStyle}
      data-material={material && material !== "theme" ? material : undefined}
      data-cap-color={capColor && capColor !== "default" ? capColor : undefined}
      data-locked={locked || undefined}
      data-animation-engine={effectiveAnimationEngine}
      defaultValue={ownsValue ? undefined : initialUncontrolled}
      value={
        ownsValue || (value !== undefined && quantizedValues.length)
          ? Array.isArray(value ?? uncontrolledValue)
            ? values
            : values[0]
          : value
      }
      min={min}
      max={max}
      step={nativeStep}
      largeStep={detentValues.length > 1 ? spacing : undefined}
      readOnly={isReadOnly}
      orientation={orientation}
      thumbAlignment={thumbAlignment === "center" ? "center" : "edge"}
      minStepsBetweenThumbs={gap / nativeStep}
      controller={controller}
      format={
        nativeAriaValueText !== undefined ? () => nativeAriaValueText : (valueFormat ?? format)
      }
      locale={resolvedLocale}
      onKeyDownCapture={(event) => {
        onKeyDownCapture?.(event);
        wheelRun.finish();
        if (event.defaultPrevented || props.disabled || isReadOnly || quantizedValues.length === 0)
          return;
        const thumbEl = (event.target as Element).closest<HTMLElement>(
          '[data-slot="slider-thumb"]',
        );
        const thumbIndex = thumbEl?.dataset.index ? Number(thumbEl.dataset.index) : 0;
        const currentArr = controller.getValue();
        const list = Array.isArray(currentArr) ? currentArr : [currentArr];
        const curVal = list[thumbIndex] ?? quantizedValues[0]!;
        const quantLarge = Math.max(
          1,
          Math.round((props.largeStep ?? step * 10) / Math.max(step, Number.EPSILON)),
        );
        let nextScalar: number | null = null;
        const horizontalRtl =
          orientation === "horizontal" &&
          getComputedStyle(trackElRef.current ?? event.currentTarget).direction === "rtl";
        const key =
          horizontalRtl && event.key === "ArrowRight"
            ? "ArrowLeft"
            : horizontalRtl && event.key === "ArrowLeft"
              ? "ArrowRight"
              : event.key;
        switch (key) {
          case "ArrowUp":
          case "ArrowRight":
            nextScalar = stepQuantized(curVal, event.shiftKey ? quantLarge : 1, quantizedValues, {
              min,
              max,
            });
            break;
          case "ArrowDown":
          case "ArrowLeft":
            nextScalar = stepQuantized(
              curVal,
              -(event.shiftKey ? quantLarge : 1),
              quantizedValues,
              {
                min,
                max,
              },
            );
            break;
          case "PageUp":
            nextScalar = stepQuantized(curVal, quantLarge, quantizedValues, { min, max });
            break;
          case "PageDown":
            nextScalar = stepQuantized(curVal, -quantLarge, quantizedValues, { min, max });
            break;
          case "Home":
            nextScalar = quantizedValues[0]!;
            break;
          case "End":
            nextScalar = quantizedValues[quantizedValues.length - 1]!;
            break;
          default:
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        if (Array.isArray(currentArr))
          nextScalar = thumbValue(currentArr, thumbIndex, nextScalar) ?? curVal;
        if (nextScalar === curVal) return;
        const nextVal = Array.isArray(currentArr)
          ? currentArr.map((v, i) => (i === thumbIndex ? nextScalar! : v))
          : nextScalar;
        if (!controller.setValue(nextVal, { reason: "step-key", event: event.nativeEvent })) return;
        onValueCommit?.(nextVal, {
          reason: "step-key",
          event: event.nativeEvent,
          thumb: thumbIndex,
          source: "keyboard",
        });
      }}
      onValueCommit={(next, details) => {
        if (
          returnTarget !== null &&
          (details.reason === "drag" || details.reason === "track-press")
        )
          return;
        if (!drag.current && !pickupDragRef.current) onValueCommit?.(next, details);
      }}
      className={cn(
        "group/lock relative flex touch-none items-center select-none data-disabled:opacity-(--disabled-opacity)",
        orientation === "vertical" ? "h-44 min-h-24 w-auto flex-col px-3" : "w-full py-3",
        marks.length > 0 && (orientation === "vertical" ? "me-8" : "mb-6"),
        marks.length === 0 &&
          detentValues.length > 0 &&
          (orientation === "vertical" ? "me-3" : "mb-2"),
        showValue && (orientation === "vertical" ? "ms-10" : "mt-8"),
        className,
      )}
      aria-labelledby={nativeAriaLabelledBy}
      aria-label={values.length > 1 && !nativeAriaLabelledBy ? resolvedAriaLabel : undefined}
      {...props}
      style={{
        ...motionStyle,
        ...capMaterialStyle({
          capStyle,
          material,
          highlight,
          capWidth,
          capLength,
          target: "slider",
        }),
        ...(fillThickness !== undefined
          ? ({ "--slider-track-size": `${fillThickness}px` } as React.CSSProperties)
          : {}),
        ...style,
      }}
      onValueChange={(nextValue, eventDetails) => {
        if (interrupted.current && eventDetails.reason === "drag" && (eventDetails.thumb !== null && eventDetails.thumb !== undefined)) {
          eventDetails.cancel();
          return;
        }
        if (pointerThumb.current !== null && (eventDetails.thumb !== null && eventDetails.thumb !== undefined))
          pointerThumb.current = eventDetails.thumb;
        let settled = nextValue;
        if (detentValues.length > 0 || quantizedValues.length > 0) {
          const toSettled = (candidate: number, index: number) => {
            if (eventDetails.thumb !== index) return snapScalar(candidate);
            const target = resolveDragScalar(candidate, eventDetails.reason);
            return Array.isArray(nextValue)
              ? (thumbValue(nextValue, index, target) ?? values[index]!)
              : target;
          };
          settled = Array.isArray(nextValue)
            ? nextValue.map(toSettled)
            : toSettled(nextValue as number, 0);
          const landed = Array.isArray(settled) ? settled : [settled];
          if (landed.length === values.length && landed.every((entry, i) => entry === values[i])) {
            eventDetails.cancel();
            return;
          }
          landed.forEach((current, index) => {
            if (current !== previousRef.current[index] && detentSet.has(current)) {
              hitDetent(current);
            }
          });
          previousRef.current = landed;
        }
        pulseEdges(Array.isArray(settled) ? settled : [settled]);
        if (value === undefined) setUncontrolledValue(settled);
        onValueChange?.(settled, eventDetails);
      }}
    >
      <SliderPrimitive.SliderControl
        ref={wheelRef}
        dir={trackSlotProps.dir}
        onDoubleClick={resetToDefault}
        onPointerDown={startRange}
        onPointerDownCapture={handleControlPointerDownCapture}
        onPointerMoveCapture={handleControlPointerMoveCapture}
        onPointerUpCapture={handleControlPointerUpCapture}
        onPointerCancelCapture={handleControlPointerCancel}
        onLostPointerCapture={handleControlPointerCancel}
        className={cn(
          "relative flex grow items-center data-[orientation=vertical]:h-full",
          !isReadOnly && !props.disabled && "cursor-pointer",
        )}
      >
        <SliderPrimitive.SliderTrack
          {...trackSlotProps}
          ref={trackRefs}
          data-slot="slider-track"
          data-track-size={resolvedTrackSize}
          data-track-variant={trackVariant}
          className={cn(
            trackVariants({ trackSize: resolvedTrackSize }),
            skinTrackClasses(skin, orientation === "vertical"),
            trackClassName,
            trackSlotClassName,
          )}
        >
          <span
            aria-hidden="true"
            data-slot="slider-range-clip"
            className="pointer-events-none absolute inset-0 rounded-[inherit]"
            style={rangeClipStyle(trackVariant, segmentCount, orientation === "vertical", trackRtl)}
          >
            <SliderPrimitive.SliderIndicator
              {...rangeSlotProps}
              data-name="slider-range"
              style={{
                position: "absolute",
                ...(orientation === "vertical" ? { width: "100%" } : { height: "100%" }),
                ...rangeTreatment(trackVariant, orientation === "vertical", skin, trackRtl),
                ...rangeSlotStyle,
              }}
              className={cn(
                "absolute rounded-[inherit] bg-signal data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full",
                rangeSlotClassName,
                (deferEdge || originPct !== null) && "invisible",
              )}
            />
            {originPct !== null && valPct !== null && (
              <span
                aria-hidden="true"
                data-slot="slider-origin-range"
                className={cn(
                  "absolute rounded-[inherit] bg-signal",
                  orientation === "vertical" ? "w-full" : "h-full",
                  rangeSlotClassName,
                  deferEdge && "invisible",
                )}
                style={{
                  ...(orientation === "vertical"
                    ? {
                        bottom: `${Math.min(originPct, valPct)}%`,
                        height: `${Math.abs(valPct - originPct)}%`,
                      }
                    : {
                        insetInlineStart: `${Math.min(originPct, valPct)}%`,
                        width: `${Math.abs(valPct - originPct)}%`,
                      }),
                  ...rangeTreatment(trackVariant, orientation === "vertical", skin, trackRtl),
                  ...rangeSlotStyle,
                }}
              />
            )}
          </span>
          {resolvedOrigin !== undefined && (
            <SliderOriginTick
              origin={resolvedOrigin}
              min={min}
              max={max}
              vertical={orientation === "vertical"}
            />
          )}
          {modulation && (
            <SliderModulation
              modulation={modulation}
              min={min}
              max={max}
              vertical={orientation === "vertical"}
            />
          )}
          <SliderMarks
            marks={marks}
            min={min}
            max={max}
            vertical={orientation === "vertical"}
            skin={skin}
          />
          <SliderDetentTicks
            detents={normalizedDetents}
            min={min}
            max={max}
            vertical={orientation === "vertical"}
            engine={effectiveAnimationEngine}
            register={registerLight}
          />

          {Array.from({ length: values.length }, (_, index) => (
            <SliderPrimitive.SliderThumb
              data-slot="slider-thumb"
              data-thumb-variant={normalizedThumbVariant}
              key={index}
              index={index}
              {...thumbSlotProps}
              ref={(thumb) => {
                if (thumb) thumbRefs.current.set(index, thumb);
                else thumbRefs.current.delete(index);
                if (typeof thumbSlotRef === "function") {
                  const cleanup = thumbSlotRef(thumb);
                  if (typeof cleanup === "function")
                    return () => {
                      thumbRefs.current.delete(index);
                      cleanup();
                    };
                } else if (thumbSlotRef) thumbSlotRef.current = thumb;
              }}
              aria-labelledby={values.length === 1 ? handleLabelledBy : undefined}
              aria-label={
                values.length > 1
                  ? `${resolvedAriaLabel} handle ${index + 1}`
                  : handleLabelledBy
                    ? undefined
                    : resolvedAriaLabel
              }
              aria-describedby={nativeAriaDescribedBy}
              aria-invalid={nativeAriaInvalid}
              className={cn(
                thumbVariantClass,
                skinThumbClasses(skin, normalizedThumbVariant === "theme"),
                sliderThumbClassName,
                thumbSlotClassName,
                dragIndex === index && "cursor-grabbing shadow-(--control-shadow-press)",
                deferEdge && "invisible",
              )}
              style={{ ...thumbStyle, ...thumbSlotStyle }}
              render={(thumbProps, state) => {
                const current = state.thumbValue;
                const formattedValue = valueFormat?.(current) ?? String(current);
                const isThemeThumb = normalizedThumbVariant === "theme";
                const showCapLayers =
                  skin === "instrument" || skin === "hardware" || skin === "flat";
                return (
                  <SdkThumbContent
                    thumbProps={thumbProps}
                    dragging={state.dragging || dragIndex === index}
                    disabled={Boolean(props.disabled || isReadOnly)}
                    engine={effectiveAnimationEngine}
                    runtimes={runtimes}
                    reduceMotion={reduceMotion}
                    showCast={isThemeThumb && (skin === "instrument" || skin === "hardware")}
                    showSheen={showCapLayers && (isThemeThumb || skin === "instrument")}
                    adornment={
                      renderThumb
                        ? renderThumb({
                            value: current,
                            isDragging: state.dragging || dragIndex === index,
                            variant: normalizedThumbVariant,
                            formattedValue,
                          })
                        : isThemeThumb
                          ? renderSkinDefaultThumbAdornment(skin, orientation === "vertical")
                          : renderThumbAdornment(normalizedThumbVariant)
                    }
                    valueBubble={
                      showValue && (
                        <span
                          {...valueSlotProps}
                          aria-hidden="true"
                          data-slot="slider-value"
                          className={cn(
                            "pointer-events-none absolute",
                            SLIDER_VALUE_BUBBLE,
                            orientation === "vertical"
                              ? "end-full top-1/2 me-3 -translate-y-1/2"
                              : "bottom-full left-1/2 mb-2 -translate-x-1/2",
                            valueSlotClassName,
                          )}
                        >
                          {formattedValue}
                        </span>
                      )
                    }
                  />
                );
              }}
            />
          ))}
          {locked && <SliderLockCue />}
        </SliderPrimitive.SliderTrack>
      </SliderPrimitive.SliderControl>
    </SliderPrimitive.Slider>
  );
});
SdkSlider.displayName = "SdkSlider";

// ─── MotionSlider ────────────────────────────────────────────────────────────

type MotionSliderSlotProps = {
  track?: React.ComponentProps<"div">;
  range?: React.ComponentProps<"div">;
  thumb?: React.ComponentProps<"div">;
  value?: React.ComponentProps<"span">;
};

export type MotionSliderCommitReason = "drag" | "keyboard" | "wheel" | "reset";

export type MotionSliderValue = number | number[];

export interface MotionSliderProps
  extends
    SliderTrackOptions,
    Omit<React.ComponentProps<"div">, "defaultValue" | "onChange" | "value">,
    Pick<
      ValueControlProps,
      "largeStep" | "resetValue" | "wheel" | "onDetentHit" | "onLimitHit" | "limitFeedback"
    > {
  /** A number is one thumb; an array of two is a range with one thumb per entry. */
  value?: MotionSliderValue;
  defaultValue?: MotionSliderValue;
  min?: number;
  max?: number;
  step?: number;
  /** Receives a number for one thumb, an array for a range. */
  onChange?: (val: never) => void;
  /** Runs once when a drag, key press, wheel or reset settles on a new value. */
  onValueCommit?: (
    val: never,
    details: { reason: MotionSliderCommitReason; event: Event | undefined; thumb: number },
  ) => void;
  disabled?: boolean;
  readOnly?: boolean;
  locked?: boolean;
  detents?: SliderDetents;
  detentPull?: number;
  quantize?: readonly number[];
  origin?: number;
  returnTo?: ValueReturnTarget;
  modulation?: ValueModulation;
  pickup?: ValuePickup;
  trackClassName?: string;
  trackSize?: VariantProps<typeof trackVariants>["trackSize"];
  thumbClassName?: string;
  width?: number | string;
  elastic?: boolean;
  fillThickness?: number;
  /** Range: least distance between the two thumbs, in steps. */
  minStepsBetweenThumbs?: number;
  /** `vertical` runs bottom to top and gives the slider a default height of 11 rem. */
  orientation?: "horizontal" | "vertical";
  /**
   * Range: what happens when one thumb meets the other. `push` (default) moves it along, `swap`
   * lets the thumb cross and keeps the values in order, `none` stops at the neighbour.
   */
  thumbCollisionBehavior?: "push" | "swap" | "none";
  /** `center` puts the thumb's centre on the track ends; the default keeps the whole thumb inside. */
  thumbAlignment?: "center" | "edge" | "edge-client-only";
  /** Number format of the value text when `valueFormat` is not set. */
  format?: Intl.NumberFormatOptions;
  locale?: Intl.LocalesArgument;
  /** Marks the slider elements `aria-required`. */
  required?: boolean;
  /** Submitted with the form as a hidden input per thumb. */
  name?: string;
  form?: string;
  /** Visual material shared across drag controls; sets defaults that explicit props override. */
  skin?: ControlSkin;
  thumbVariant?: SliderThumbVariant | "default";
  capStyle?: FaderCapStyle;
  material?: FaderMaterial;
  capColor?: FaderCapColor;
  highlight?: number;
  capWidth?: number;
  capLength?: number;
  showValue?: boolean;
  valueFormat?: (value: number) => string;
  ariaLabel?: string;
  /** Uses the active global engine when omitted. */
  animationEngine?: AnimationEngine;
  /** This instance's motion: a preset name, a partial config, or `false` for none. */
  motion?: MotionPreference;
  /** Configures the internal track, thumb, and value slots. */
  slotProps?: MotionSliderSlotProps;
  marks?: readonly SliderMark[];
  /** Replaces the default thumb adornment. */
  renderThumb?: (context: {
    value: number;
    isDragging: boolean;
    variant: string;
    formattedValue: string;
  }) => React.ReactNode;
}

function MotionThumbFace({
  faceRef,
  own,
  active,
  disabled,
  resolvedThumbVariant,
  engine,
  runtimes,
  reduceMotion,
  showCast,
  showSheen,
  className,
  style,
  children,
}: {
  faceRef: React.Ref<HTMLDivElement>;
  own: Record<string, unknown> | null;
  active: boolean;
  disabled: boolean;
  resolvedThumbVariant: ResolvedSliderThumbVariant;
  engine: AnimationEngine;
  runtimes: ReturnType<typeof useEngineRuntimes>;
  reduceMotion: boolean;
  showCast: boolean;
  showSheen: boolean;
  className: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  const [hovered, setHovered] = React.useState(false);
  const sheenRef = React.useRef<HTMLSpanElement>(null);
  const castRef = React.useRef<HTMLSpanElement>(null);

  useFaderCapMotion({
    sheenRef,
    castRef,
    hovered,
    dragging: active,
    disabled,
    engine,
    runtimes,
    reduceMotion,
  });

  return (
    <div
      ref={faceRef}
      {...(own ?? {})}
      data-dragging={active || undefined}
      data-thumb-variant={resolvedThumbVariant}
      className={className}
      style={style}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
      {showCast && <span ref={castRef} aria-hidden="true" data-slot="slider-thumb-cast" />}
      {children}
      {showSheen && <span ref={sheenRef} aria-hidden="true" data-slot="slider-thumb-sheen" />}
    </div>
  );
}

// A drag can flush and return before React renders the first request. Compare
// those requests in order, then let each render and discrete edit use the host value.
function useSliderRequests(values: number[]) {
  const requested = React.useRef(values);
  React.useLayoutEffect(() => {
    requested.current = values;
  });
  return (next: number[], dragging: boolean) => {
    const previous = dragging ? requested.current : values;
    if (next.every((entry, index) => entry === previous[index])) return false;
    if (dragging) requested.current = next;
    return true;
  };
}

type RangePointer = {
  index: 0 | 1;
  element: HTMLElement;
  event: PointerEvent;
};

type RangePanel = {
  start: () => void;
  move: (clientX: number) => void;
  end: () => void;
};

const MotionSliderRoot = React.memo(function MotionSlider({
  rangePanel,
  value,
  defaultValue,
  min = 0,
  max = 100,
  step = 1,
  largeStep,
  resetValue,
  wheel = false,
  onChange,
  onValueCommit,
  onDetentHit,
  onLimitHit,
  limitFeedback,
  disabled = false,
  readOnly = false,
  locked = false,
  detents,
  detentPull,
  quantize,
  origin,
  returnTo,
  modulation,
  pickup,
  className,
  style,
  trackClassName,
  trackSize,
  trackVariant: trackVariantProp,
  segmentCount = 12,
  thumbClassName,
  width,
  elastic,
  fillThickness,
  minStepsBetweenThumbs,
  orientation = "horizontal",
  thumbCollisionBehavior = "push",
  thumbAlignment = "edge-client-only",
  format,
  locale,
  required,
  name,
  form,
  skin: skinProp,
  thumbVariant,
  capStyle = DEFAULT_CAP_STYLE,
  material,
  capColor,
  highlight,
  capWidth,
  capLength,
  showValue = false,
  valueFormat,
  ariaLabel,
  "aria-label": rootAriaLabel,
  "aria-labelledby": rootAriaLabelledBy,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
  animationEngine,
  motion,
  slotProps,
  marks = [],
  renderThumb,
  ...rootProps
}: MotionSliderProps & { rangePanel?: RangePanel }) {
  const trackRef = React.useRef<HTMLDivElement>(null);
  const thumbRefs = [
    React.useRef<HTMLDivElement>(null),
    React.useRef<HTMLDivElement>(null),
  ] as const;
  const faceRefs = [
    React.useRef<HTMLDivElement>(null),
    React.useRef<HTMLDivElement>(null),
  ] as const;
  const valueRefs = [
    React.useRef<HTMLSpanElement>(null),
    React.useRef<HTMLSpanElement>(null),
  ] as const;
  const fillRef = React.useRef<HTMLDivElement>(null);
  const lightRefs = React.useRef(new Map<number, HTMLSpanElement>());
  const lightFrameRefs = React.useRef(new Map<number, number>());
  const placedDirection = React.useRef<number | null>(null);
  const travelRef = React.useRef(0);
  const thumbSizeRef = React.useRef(0);
  const centred = thumbAlignment === "center";
  const ratioRefs = React.useRef([0, 0]);
  const placeRef = React.useRef<(instant: boolean) => void>(() => {});
  const reasonRef = React.useRef<MotionSliderCommitReason>("drag");
  const eventRef = React.useRef<Event | undefined>(undefined);
  const rangePointers = React.useRef<RangePointer[]>([]);
  const [trackWidth, setTrackWidth] = React.useState(0);
  const {
    effectiveAnimationEngine,
    reduceMotion,
    motion: timing,
    motionStyle,
  } = useAnimationEngine(animationEngine, { motion });
  const runtimes = useEngineRuntimes(effectiveAnimationEngine, timing);
  const isReadOnly = Boolean(readOnly || locked);
  const interactionBlocked = disabled || isReadOnly;
  const isElastic = elastic ?? true;
  const vertical = orientation === "vertical";
  // Right-to-left text mirrors a horizontal slider: the low end sits on the right.
  const [rtl, setRtl] = React.useState(false);
  const reverse = rtl && !vertical;
  const axis = vertical ? "y" : "x";
  const scaleKey = vertical ? "scaleY" : "scaleX";
  /** +1 grows to the right or up the screen's coordinates; the vertical axis and RTL run backwards. */
  const direction = vertical || reverse ? -1 : 1;

  // An array value or default value makes a range with one thumb per entry (two at most).
  const isRange = Array.isArray(value ?? defaultValue);
  const gap = (minStepsBetweenThumbs ?? 0) * Math.max(step, Number.EPSILON);
  const [innerRange, setInnerRange] = React.useState<number[]>(() => {
    const start = Array.isArray(defaultValue) ? defaultValue : [min, max];
    return [start[0] ?? min, start[1] ?? max].map((entry) => clampValue(entry, min, max));
  });
  const swappedRef = React.useRef(false);
  const rangeValues: [number, number] = React.useMemo(() => {
    const source = Array.isArray(value) ? value : innerRange;
    const low = clampValue(source[0] ?? min, min, max);
    const high = clampValue(source[1] ?? max, min, max);
    return [Math.min(low, high), Math.max(low, high)];
  }, [innerRange, max, min, value]);
  // The values each thumb shows. After a swap the first thumb stands on the higher value.
  const thumbValues: [number, number] = swappedRef.current
    ? [rangeValues[1], rangeValues[0]]
    : rangeValues;
  const initialRangeRef = React.useRef(rangeValues);
  /** The pair a commit reports: what the last move left, after the neighbour stopped or followed. */
  const heldRangeRef = React.useRef(rangeValues);
  React.useLayoutEffect(() => {
    heldRangeRef.current = rangeValues;
  }, [rangeValues]);
  const requestRange = useSliderRequests(rangeValues);

  const setThumb = (index: 0 | 1, nextValue: number): void => {
    const [first, second] = thumbValues;
    let nextFirst = first;
    let nextSecond = second;
    const target = clampValue(nextValue, min, max);
    if (thumbCollisionBehavior === "swap") {
      if (index === 0) nextFirst = target;
      else nextSecond = target;
      if (Math.abs(nextFirst - nextSecond) < gap) return;
    } else if (thumbCollisionBehavior === "none") {
      // Stops at the neighbour.
      if (index === 0) nextFirst = Math.min(target, second - gap);
      else nextSecond = Math.max(target, first + gap);
    } else if (index === 0) {
      nextFirst = Math.min(target, max - gap);
      nextSecond = Math.max(second, nextFirst + gap);
    } else {
      nextSecond = Math.max(target, min + gap);
      nextFirst = Math.min(first, nextSecond - gap);
    }
    const low = Math.min(nextFirst, nextSecond);
    const high = Math.max(nextFirst, nextSecond);
    swappedRef.current = thumbCollisionBehavior === "swap" && nextFirst > nextSecond;
    heldRangeRef.current = [low, high];
    if (!requestRange([low, high], controls[index].dragging)) return;
    if (!Array.isArray(value)) setInnerRange([low, high]);
    onChange?.([low, high] as never);
  };

  // A pull given in value units becomes the hook's pixel strength on the measured track.
  const resolvedDetents = React.useMemo(() => {
    const list = resolveDetents(detents, min, max);
    if (detentPull === undefined || list.length === 0) return list;
    const px =
      (detentPull / Math.max(Number.EPSILON, max - min)) * (trackWidth || DEFAULT_DRAG_TRAVEL);
    return list.map((detent) => ({ ...detent, strength: px }));
  }, [detentPull, detents, max, min, trackWidth]);

  const registerLight = React.useCallback((detent: number, element: HTMLSpanElement | null) => {
    if (element) lightRefs.current.set(detent, element);
    else lightRefs.current.delete(detent);
  }, []);

  const lightDetent = React.useCallback(
    (detent: number) => {
      const light = lightRefs.current.get(detent);
      if (!light || reduceMotion) return;
      const pendingFrame = lightFrameRefs.current.get(detent);
      if (pendingFrame !== undefined) cancelAnimationFrame(pendingFrame);
      killEngineTweens(runtimes, light);
      dispatchAnimation(
        "css",
        runtimes,
        [{ element: light, props: { opacity: 1, scale: 1.4, transition: "none" } }],
        { duration: 0 },
      );
      const frame = onNextFrame(() => {
        lightFrameRefs.current.delete(detent);
        if (effectiveAnimationEngine !== "css") light.style.transition = "none";
        dispatchAnimation(
          effectiveAnimationEngine,
          runtimes,
          [{ element: light, props: { opacity: 0, scale: 1 } }],
          { duration: 260, ease: "snappy" },
        );
      });
      lightFrameRefs.current.set(detent, frame);
    },
    [effectiveAnimationEngine, reduceMotion, runtimes],
  );

  /** Travel of the thumb's leading edge: the track less one thumb, so thumbs never leave the track. */
  const lengthOf = (rect: DOMRect) => (vertical ? rect.height : rect.width);
  /** Distance from a track end to the thumb's centre at that end. */
  const insetOf = () => (centred ? 0 : thumbSizeRef.current / 2);
  const travelOf = () => {
    const length = trackRef.current ? lengthOf(trackRef.current.getBoundingClientRect()) : 0;
    return Math.max(0, length - 2 * insetOf());
  };
  const pointerRatioOf = (event: React.PointerEvent<HTMLElement>, clamp: boolean) => {
    const bounds =
      trackRef.current?.getBoundingClientRect() ?? event.currentTarget.getBoundingClientRect();
    const length = lengthOf(bounds) - 2 * insetOf();
    if (length < 1) return null;
    const half = insetOf();
    const ratio = vertical
      ? (bounds.bottom - event.clientY - half) / length
      : reverse
        ? (bounds.right - event.clientX - half) / length
        : (event.clientX - bounds.left - half) / length;
    return clamp ? clampValue(ratio, 0, 1) : ratio;
  };

  const sharedControl = {
    min,
    max,
    step,
    largeStep,
    wheel,
    detents: resolvedDetents,
    limitFeedback,
    quantize,
    origin,
    returnTo,
    modulation,
    locked,
    pickup,
    readOnly,
    orientation,
    reverse,
    caller: "MotionSlider",
    dragTravel: () => {
      const length = travelOf();
      travelRef.current = length;
      return length >= 1 ? length : DEFAULT_DRAG_TRAVEL;
    },
    pointerRatio: (event: React.PointerEvent<HTMLElement>) =>
      (event.target as Element).closest('[data-slot="slider-thumb"]')
        ? null
        : pointerRatioOf(event, true),
    trackPositionRatio: (event: React.PointerEvent<HTMLElement>) => pointerRatioOf(event, false),
  };
  const feel = (index: 0 | 1) => ({
    onDetentHit: (detent: NormalizedDetent) => {
      lightDetent(detent.value);
      onDetentHit?.(detent);
    },
    onLimitHit: (edge: "min" | "max") => {
      pulseLimit({
        engine: effectiveAnimationEngine,
        runtimes,
        element: faceRefs[index].current,
        reduceMotion,
        edge,
        axis,
      });
      onLimitHit?.(edge);
    },
    onOvershoot: (excess: number) => {
      // The thumb is stretched past its stop by the drag; release springs it back through the
      // placement effect, which reads the shown frame when dragging ends.
      const thumb = thumbRefs[index].current;
      if (!thumb || reduceMotion || !isElastic) return;
      const travel = travelRef.current;
      const px = rubberOffset(excess, travel || DEFAULT_DRAG_TRAVEL, SLIDER_OVERSHOOT_PX);
      setFrame(effectiveAnimationEngine, runtimes, thumb, {
        [axis]:
          direction *
          (insetOf() - thumbSizeRef.current / 2 + travel * ratioRefs.current[index]! + px),
      });
    },
  });
  const commitWith = (index: 0 | 1) => (committed: number) => {
    const details = { reason: reasonRef.current, event: eventRef.current, thumb: index };
    onValueCommit?.((isRange ? [...heldRangeRef.current] : committed) as never, details);
  };

  const control = useValueControl({
    ...sharedControl,
    ...feel(0),
    value: isRange ? thumbValues[0] : (value as number | undefined),
    // An uncontrolled slider starts in the middle; a controlled one resets to its first value.
    defaultValue: isRange
      ? undefined
      : ((defaultValue as number | undefined) ?? (value === undefined ? 50 : undefined)),
    resetValue: isRange ? (resetValue ?? initialRangeRef.current[0]) : resetValue,
    onValueChange: isRange ? (next) => setThumb(0, next) : (onChange as (v: number) => void),
    onValueCommit: commitWith(0),
    disabled,
  });
  // The second thumb only exists for a range; for one value it stays inert.
  const control2 = useValueControl({
    ...sharedControl,
    ...feel(1),
    value: isRange ? thumbValues[1] : max,
    resetValue: resetValue ?? initialRangeRef.current[1],
    onValueChange: (next) => setThumb(1, next),
    onValueCommit: commitWith(1),
    disabled: disabled || !isRange,
  });
  const controls = [control, control2] as const;
  const thumbCount = isRange ? 2 : 1;
  const { ratio, originRatio, dragging } = control;
  const ratio2 = control2.ratio;
  const dragging2 = control2.dragging && isRange;
  const anyDragging = dragging || dragging2;
  useInlineDirectionChange(trackRef, !vertical, (next) => {
    // Drop queued samples in both controls before the next animation frame.
    if (anyDragging) flushSync(() => setRtl(next));
    else setRtl(next);
  });
  // One value takes the wheel on its track; a range takes it on each thumb.
  const trackRefs = useComposedRefs(
    trackRef,
    slotProps?.track?.ref,
    isRange ? undefined : control.wheelRef,
  );
  const face0Ref = useComposedRefs(faceRefs[0], isRange ? control.wheelRef : undefined);
  const face1Ref = useComposedRefs(faceRefs[1], isRange ? control2.wheelRef : undefined);
  React.useLayoutEffect(() => {
    ratioRefs.current = [ratio, ratio2];
  }, [ratio, ratio2]);

  // Thumbs and fill move with transforms through the selected engine: a drag follows the pointer
  // at once; keys, double-click reset, and outside value changes travel on the spring.
  React.useLayoutEffect(() => {
    const track = trackRef.current;
    const fill = fillRef.current;
    const first = thumbRefs[0].current;
    if (!track || !fill || !first) return;
    const place = (instant: boolean) => {
      const thumbSize = (thumbSizeRef.current = vertical
        ? (faceRefs[0].current?.offsetHeight ?? 0)
        : (faceRefs[0].current?.offsetWidth ?? 0));
      const length = lengthOf(track.getBoundingClientRect());
      const inset = centred ? 0 : thumbSize / 2;
      const travel = (travelRef.current = Math.max(0, length - 2 * inset));
      const centre = (r: number) => inset + r * travel;
      const lead = inset - thumbSize / 2;
      const lowRatio = Math.min(ratio, ratio2);
      const highRatio = Math.max(ratio, ratio2);
      const startPx = isRange
        ? centre(lowRatio)
        : origin !== undefined
          ? centre(Math.min(originRatio, ratio))
          : 0;
      const endPx = isRange
        ? centre(highRatio)
        : origin !== undefined
          ? centre(Math.max(originRatio, ratio))
          : centre(ratio);
      const targets = [
        { element: first, props: { [axis]: direction * (lead + travel * ratio) } },
        ...(isRange && thumbRefs[1].current
          ? [
              {
                element: thumbRefs[1].current,
                props: { [axis]: direction * (lead + travel * ratio2) },
              },
            ]
          : []),
        {
          element: fill,
          props: {
            [axis]: direction * startPx,
            [scaleKey]: length > 0 ? Math.max(0, endPx - startPx) / length : 0,
          },
        },
      ];
      for (const { element, props } of targets) {
        if (instant) {
          setFrame(effectiveAnimationEngine, runtimes, element, props);
          continue;
        }
        const current = readFrame(element);
        const from = Object.fromEntries(
          Object.keys(props).map((key) => [key, current[key as keyof typeof current] ?? 0]),
        );
        animateFromTo(effectiveAnimationEngine, runtimes, element, from, props, {
          ease: "power2.out",
          duration: 220,
        });
      }
    };
    placeRef.current = place;
    place(placedDirection.current !== direction || anyDragging || reduceMotion);
    placedDirection.current = direction;
  }, [
    ratio,
    ratio2,
    originRatio,
    anyDragging,
    isRange,
    origin,
    reduceMotion,
    effectiveAnimationEngine,
    runtimes,
    vertical,
    direction,
    centred,
  ]);

  React.useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const readDirection = () => setRtl(!vertical && getComputedStyle(track).direction === "rtl");
    readDirection();
    let length = lengthOf(track.getBoundingClientRect());
    setTrackWidth(length);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      readDirection();
      const next = lengthOf(track.getBoundingClientRect());
      const thumbSize = vertical
        ? (faceRefs[0].current?.offsetHeight ?? 0)
        : (faceRefs[0].current?.offsetWidth ?? 0);
      if (next === length && thumbSize === thumbSizeRef.current) return;
      length = next;
      setTrackWidth(next);
      placeRef.current(true);
    });
    observer.observe(track);
    if (faceRefs[0].current) observer.observe(faceRefs[0].current);
    return () => observer.disconnect();
  }, [vertical]);

  React.useEffect(() => {
    if (!showValue) return;
    valueRefs.forEach((ref, index) => {
      const valueBubble = ref.current;
      if (!valueBubble) return;
      const active = index === 0 ? dragging : dragging2;
      const target = active ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 4, scale: 0.88 };
      if (reduceMotion) {
        killEngineTweens(runtimes, valueBubble);
        valueBubble.style.opacity = String(target.opacity);
        valueBubble.style.transform = `translate3d(0, ${target.y}px, 0) scale(${target.scale})`;
        return;
      }
      dispatchAnimation(
        effectiveAnimationEngine,
        runtimes,
        [{ element: valueBubble, props: target }],
        { duration: 180, ease: "power2.out" },
      );
    });
  }, [effectiveAnimationEngine, dragging, dragging2, reduceMotion, runtimes, showValue, isRange]);

  React.useEffect(() => {
    const lights = lightRefs.current;
    const frames = lightFrameRefs.current;
    const owned = [
      ...thumbRefs.map((ref) => ref.current),
      ...faceRefs.map((ref) => ref.current),
      ...valueRefs.map((ref) => ref.current),
      fillRef.current,
    ];
    return () => {
      clearDetentPulses(runtimes, frames, ...lights.values());
      killEngineTweens(runtimes, ...owned);
    };
  }, [runtimes]);

  const skin = useControlSkin(skinProp);
  const skinDefaults = resolveSliderSkinDefaults(skin, {
    trackVariant: trackVariantProp,
    trackSize: trackSize ?? undefined,
  });
  const trackVariant = skinDefaults.trackVariant;
  const resolvedThumbVariant: ResolvedSliderThumbVariant =
    thumbVariant === undefined || thumbVariant === "default" ? "theme" : thumbVariant;
  const resolvedAriaLabel = ariaLabel ?? rootAriaLabel ?? "Elastic slider";
  const detentValues = control.detents;
  const numberFormat = React.useMemo(
    () => (format || (locale !== null && locale !== undefined) ? new Intl.NumberFormat(locale, format) : null),
    [format, locale],
  );
  const textOf = (next: number) =>
    valueFormat ? valueFormat(next) : numberFormat ? numberFormat.format(next) : undefined;
  const formatOf = (next: number) => textOf(next) ?? String(next);

  const {
    className: trackSlotClassName,
    style: trackSlotStyle,
    onPointerDown: onTrackSlotPointerDown,
    onKeyDown: onTrackSlotKeyDown,
    onDoubleClick: onTrackSlotDoubleClick,
    ...trackSlotProps
  } = slotProps?.track ?? {};
  const {
    className: thumbSlotClassName,
    style: thumbSlotStyle,
    ...thumbSlotProps
  } = slotProps?.thumb ?? {};
  const {
    className: valueSlotClassName,
    style: valueSlotStyle,
    ...valueSlotProps
  } = slotProps?.value ?? {};
  const {
    className: rangeSlotClassName,
    style: rangeSlotStyle,
    ...rangeSlotProps
  } = slotProps?.range ?? {};

  // Each thumb can own one pointer. Keep the capture target even when focus moves.
  const startRangePointer = (index: 0 | 1, event: React.PointerEvent<HTMLElement>) => {
    const owners = rangePointers.current;
    if (interactionBlocked || event.button !== 0) return;
    if (owners.some((p) => p.index === index || p.event.pointerId === event.pointerId)) return;
    const element = event.currentTarget;
    owners.push({ index, element, event: event.nativeEvent });
    if (element === trackRef.current)
      faceRefs[index].current?.focus({ preventScroll: true, focusVisible: false });
    controls[index].sliderProps.onPointerDown(event);
    if (owners.length === 1) rangePanel?.start();
  };

  const finishRangePointer = (owner: RangePointer) => {
    rangePointers.current = rangePointers.current.filter((p) => p !== owner);
    if (rangePointers.current.length === 0) rangePanel?.end();
  };

  const routeRangePointer =
    (handler: "onPointerMove" | "onPointerUp" | "onPointerCancel" | "onLostPointerCapture") =>
    (event: React.PointerEvent<HTMLElement>) => {
      const owner = rangePointers.current.find((p) => p.event.pointerId === event.pointerId);
      if (!owner || owner.element !== event.currentTarget) return;
      if (handler === "onLostPointerCapture" && event.target !== owner.element) return;
      if (handler === "onPointerUp") {
        reasonRef.current = "drag";
        eventRef.current = owner.event;
      }
      controls[owner.index].sliderProps[handler](event);
      // The panel must stay active through the last queued change and spring return.
      if (handler === "onPointerMove") rangePanel?.move(event.clientX);
      else finishRangePointer(owner);
    };

  const rangeEvents = isRange
    ? {
        onPointerMove: routeRangePointer("onPointerMove"),
        onPointerUp: routeRangePointer("onPointerUp"),
        onPointerCancel: routeRangePointer("onPointerCancel"),
        onLostPointerCapture: routeRangePointer("onLostPointerCapture"),
      }
    : null;

  /** The handlers a slider element takes: one on the track, or one per thumb in a range. */
  const interactionProps = (index: 0 | 1) => {
    const { sliderProps } = controls[index];
    // A handle is named by its place, low or high, so a swap never renames the one you hold.
    const rank =
      thumbValues[index] <= thumbValues[1 - index]! &&
      !(index === 1 && thumbValues[1] === thumbValues[0])
        ? 1
        : 2;
    const labelFor = isRange ? `${resolvedAriaLabel} handle ${rank}` : resolvedAriaLabel;
    return {
      ...sliderProps,
      ...rangeEvents,
      onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
        if (isRange) return startRangePointer(index, event);
        reasonRef.current = "drag";
        eventRef.current = event.nativeEvent;
        sliderProps.onPointerDown(event);
      },
      onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
        if (isRange && event.key === "Escape") {
          const owner = rangePointers.current.find((p) => p.index === index);
          if (owner) {
            event.preventDefault();
            event.stopPropagation();
            controls[index].cancelGesture(owner.element, "restore");
            finishRangePointer(owner);
            return;
          }
        }
        reasonRef.current = "keyboard";
        eventRef.current = event.nativeEvent;
        sliderProps.onKeyDown(event);
      },
      onDoubleClick: (event: React.MouseEvent<HTMLElement>) => {
        reasonRef.current = "reset";
        eventRef.current = event.nativeEvent;
        sliderProps.onDoubleClick(event);
      },
      "aria-labelledby":
        (ariaLabel === null || ariaLabel === undefined) && (rootAriaLabel === null || rootAriaLabel === undefined) && !isRange ? rootAriaLabelledBy : undefined,
      "aria-label":
        (ariaLabel === null || ariaLabel === undefined) && (rootAriaLabel === null || rootAriaLabel === undefined) && rootAriaLabelledBy && !isRange
          ? undefined
          : labelFor,
      "aria-valuetext": textOf(controls[index].value),
      "aria-required": required || undefined,
      "aria-describedby": ariaDescribedBy,
      "aria-invalid": ariaInvalid,
    };
  };

  // A range reaches its thumbs through the track: a press there picks the nearest thumb.
  const routeTrack = isRange
    ? {
        onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
          onTrackSlotPointerDown?.(event);
          if (event.defaultPrevented || interactionBlocked) return;
          if ((event.target as Element).closest('[data-slot="slider-thumb"]')) return;
          const at = pointerRatioOf(event, true) ?? 0;
          const index: 0 | 1 =
            Math.abs(at - ratio) < Math.abs(at - ratio2) || (at < ratio2 && at <= ratio) ? 0 : 1;
          startRangePointer(index, event);
        },
        ...rangeEvents,
      }
    : null;
  const singleProps = isRange ? null : interactionProps(0);

  const renderThumbAt = (index: 0 | 1) => {
    const current = controls[index];
    const active = index === 0 ? dragging : dragging2;
    const formattedValue = formatOf(current.value);
    const own = isRange ? interactionProps(index) : null;
    const isThemeThumb = resolvedThumbVariant === "theme";
    const showCapLayers = skin === "instrument" || skin === "hardware" || skin === "flat";
    return (
      <div
        key={index}
        aria-hidden={isRange ? undefined : "true"}
        className={cn(
          "pointer-events-none absolute flex",
          vertical ? "inset-x-0 bottom-0 justify-center" : "inset-y-0 start-0 items-center",
        )}
      >
        <div
          {...thumbSlotProps}
          ref={thumbRefs[index]}
          data-slot="slider-thumb"
          data-index={index}
          data-thumb-variant={resolvedThumbVariant}
          data-dragging={active || undefined}
          data-animation-engine={effectiveAnimationEngine}
          style={thumbSlotStyle}
          className={cn(
            "pointer-events-auto relative flex touch-none items-center justify-center",
            !interactionBlocked && "cursor-grab data-dragging:cursor-grabbing",
            thumbSlotClassName,
          )}
        >
          {showValue && (
            <span
              {...valueSlotProps}
              ref={valueRefs[index]}
              aria-hidden="true"
              data-slot="slider-value"
              data-animation-engine={effectiveAnimationEngine}
              className={cn(
                "absolute",
                vertical
                  ? "end-full top-1/2 me-3 -translate-y-1/2"
                  : "bottom-full left-1/2 mb-2 -translate-x-1/2",
                SLIDER_VALUE_BUBBLE,
                valueSlotClassName,
              )}
              style={{
                opacity: 0,
                transform: "translate3d(0, 4px, 0) scale(0.88)",
                ...valueSlotStyle,
              }}
            >
              {formattedValue}
            </span>
          )}
          <MotionThumbFace
            faceRef={index === 0 ? face0Ref : face1Ref}
            own={own}
            active={active}
            disabled={interactionBlocked}
            resolvedThumbVariant={resolvedThumbVariant}
            engine={effectiveAnimationEngine}
            runtimes={runtimes}
            reduceMotion={reduceMotion}
            showCast={isThemeThumb && (skin === "instrument" || skin === "hardware")}
            showSheen={showCapLayers && (isThemeThumb || skin === "instrument")}
            className={cn(
              thumbVariants({ thumbVariant: resolvedThumbVariant }),
              skinThumbClasses(skin, isThemeThumb),
              "flex items-center justify-center",
              own &&
                "outline-none focus-visible:outline-(length:--focus-ring-width) focus-visible:outline-offset-(--focus-ring-offset) focus-visible:outline-focus-ring focus-visible:outline-solid",
              thumbClassName,
            )}
            style={sliderThemeThumbStyle(resolvedThumbVariant, skin)}
          >
            {renderThumb?.({
              value: current.value,
              isDragging: active,
              variant: isThemeThumb ? "default" : resolvedThumbVariant,
              formattedValue,
            }) ??
              (isThemeThumb
                ? renderSkinDefaultThumbAdornment(skin, vertical)
                : renderThumbAdornment(resolvedThumbVariant))}
          </MotionThumbFace>
        </div>
      </div>
    );
  };

  return (
    <div
      {...rootProps}
      data-slot="slider"
      data-engine="motion"
      data-skin={skin}
      data-cap-style={capStyle}
      data-material={material && material !== "theme" ? material : undefined}
      data-cap-color={capColor && capColor !== "default" ? capColor : undefined}
      data-locked={locked || undefined}
      data-animation-engine={effectiveAnimationEngine}
      className={cn(
        "group/lock group relative flex touch-none items-center select-none",
        vertical ? "h-44 min-h-24 w-auto flex-col px-3" : "py-3",
        marks.length > 0 && (vertical ? "me-8" : "mb-6"),
        marks.length === 0 && detentValues.length > 0 && (vertical ? "me-3" : "mb-2"),
        showValue && vertical && "ms-10",
        disabled && "pointer-events-none opacity-(--disabled-opacity)",
        className,
      )}
      style={{
        ...motionStyle,
        ...capMaterialStyle({
          capStyle,
          material,
          highlight,
          capWidth,
          capLength,
          target: "slider",
        }),
        width: width ?? (vertical ? undefined : "100%"),
        ...(fillThickness !== undefined
          ? ({ "--slider-track-size": `${fillThickness}px` } as React.CSSProperties)
          : {}),
        ...style,
      }}
    >
      {name !== undefined &&
        Array.from({ length: thumbCount }, (_, index) => (
          <input
            key={index}
            type="hidden"
            name={name}
            form={form}
            value={controls[index]!.value}
            disabled={disabled}
          />
        ))}
      <div
        {...trackSlotProps}
        {...(singleProps ?? {})}
        {...(routeTrack ?? {})}
        ref={trackRefs}
        data-slot="slider-track"
        data-orientation={orientation}
        data-track-size={skinDefaults.trackSize}
        data-track-variant={trackVariant}
        data-animation-engine={effectiveAnimationEngine}
        {...(singleProps
          ? {
              onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
                onTrackSlotPointerDown?.(event);
                if (!event.defaultPrevented) singleProps.onPointerDown(event);
              },
              onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => {
                onTrackSlotKeyDown?.(event);
                if (!event.defaultPrevented) singleProps.onKeyDown(event);
              },
              onDoubleClick: (event: React.MouseEvent<HTMLDivElement>) => {
                onTrackSlotDoubleClick?.(event);
                if (!event.defaultPrevented) singleProps.onDoubleClick(event);
              },
            }
          : {})}
        className={cn(
          trackVariants({ trackSize: skinDefaults.trackSize }),
          skinTrackClasses(skin, vertical),
          vertical ? "h-full" : "w-full",
          "outline-none",
          !isRange &&
            "focus-visible:outline-(length:--focus-ring-width) focus-visible:outline-offset-(--focus-ring-offset) focus-visible:outline-focus-ring focus-visible:outline-solid",
          !interactionBlocked && "cursor-pointer",
          trackClassName,
          trackSlotClassName,
        )}
        style={trackSlotStyle}
      >
        <div
          className="pointer-events-none absolute inset-0 rounded-[inherit]"
          data-slot="slider-range-clip"
          style={rangeClipStyle(trackVariant, segmentCount, vertical, reverse)}
        >
          <div
            {...rangeSlotProps}
            ref={fillRef}
            aria-hidden="true"
            data-slot="slider-range"
            data-animation-engine={effectiveAnimationEngine}
            className={cn(
              "absolute rounded-[inherit] bg-signal forced-colors:bg-[Highlight] forced-colors:forced-color-adjust-none",
              vertical
                ? "inset-x-0 bottom-0 h-full origin-bottom"
                : cn("inset-y-0 start-0 w-full", reverse ? "origin-right" : "origin-left"),
              rangeSlotClassName,
            )}
            style={{
              ...rangeTreatment(trackVariant, vertical, skin, reverse),
              transform: vertical ? "scaleY(0)" : "scaleX(0)",
              ...rangeSlotStyle,
            }}
          />
        </div>
        {origin !== undefined && !isRange && (
          <SliderOriginTick
            origin={control.origin}
            min={control.min}
            max={control.max}
            vertical={vertical}
          />
        )}
        {modulation && (
          <SliderModulation
            modulation={modulation}
            min={control.min}
            max={control.max}
            vertical={vertical}
          />
        )}
        <SliderMarks
          marks={marks}
          min={control.min}
          max={control.max}
          vertical={vertical}
          skin={skin}
        />
        <SliderDetentTicks
          detents={detentValues}
          min={control.min}
          max={control.max}
          vertical={vertical}
          engine={effectiveAnimationEngine}
          register={registerLight}
        />
        {locked && <SliderLockCue />}
        {renderThumbAt(0)}
        {isRange && renderThumbAt(1)}
      </div>
    </div>
  );
});
const MotionSlider: React.NamedExoticComponent<MotionSliderProps> = MotionSliderRoot;
MotionSlider.displayName = "MotionSlider";

/** Maps a motion commit to the shape UI SDK consumers receive. */
function toSdkCommit(
  handler: ((value: never, details: never) => void) | undefined,
): MotionSliderProps["onValueCommit"] {
  if (!handler) return undefined;
  return (value, details) =>
    handler(value, {
      reason: details.reason === "keyboard" ? "step-key" : "drag",
      event: details.event ?? new Event("change"),
      thumb: details.thumb,
      source: details.reason === "keyboard" ? "keyboard" : "mouse",
    } as never);
}

/** Keeps the root attributes and form fields of UI SDK props that a motion slider can carry. */
function motionPassThrough(props: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(props).filter(
      ([key]) =>
        key === "id" ||
        key === "title" ||
        key === "style" ||
        key === "dir" ||
        key === "lang" ||
        key === "name" ||
        key === "form" ||
        key === "minStepsBetweenThumbs" ||
        key === "orientation" ||
        key === "thumbCollisionBehavior" ||
        key === "thumbAlignment" ||
        key === "format" ||
        key === "locale" ||
        key === "required" ||
        key.startsWith("aria-") ||
        key.startsWith("data-"),
    ),
  ) as Omit<React.ComponentProps<"div">, "defaultValue" | "onChange" | "value"> &
    Pick<
      MotionSliderProps,
      | "name"
      | "form"
      | "minStepsBetweenThumbs"
      | "orientation"
      | "thumbCollisionBehavior"
      | "thumbAlignment"
      | "format"
      | "locale"
      | "required"
    >;
}

// ─── Panel appearance ────────────────────────────────────────────────────────

const PANEL_DEAD_ZONE = 32;
const PANEL_MAX_CURSOR_RANGE = 200;
const PANEL_MAX_STRETCH = 8;

const panelVariants = cva("relative isolate w-full min-w-0", {
  variants: {
    tone: {
      default: "",
      quiet: "[&_[data-slot=slider-range]]:saturate-75 [&_[data-slot=slider-track]]:opacity-80",
      contrast:
        "[&_[data-slot=slider-range]]:brightness-110 [&_[data-slot=slider-track]]:ring-foreground/[calc(25%*var(--border-strength))]",
    },
    size: {
      sm: "text-xs [--slider-panel-size-height:var(--control-height-sm)]",
      md: "text-sm [--slider-panel-size-height:var(--control-height)]",
      lg: "text-base [--slider-panel-size-height:var(--control-height-lg)]",
    },
  },
  defaultVariants: { tone: "default", size: "md" },
});

export type SliderAppearance = "default" | "panel";
export type SliderPanelTone = "default" | "quiet" | "contrast";
export type SliderPanelSize = "sm" | "md" | "lg";

type SliderSlotProps = MotionSliderSlotProps & {
  /** Panel label. */
  label?: Omit<React.ComponentProps<"span">, "children">;
  /** Panel error message. */
  message?: Omit<React.ComponentProps<"p">, "children">;
  /** Panel element that stretches at the edges. */
  visual?: Omit<React.ComponentProps<"div">, "children">;
};

type PanelSliderProps = Omit<
  SdkSliderProps,
  "value" | "defaultValue" | "onValueChange" | "showValue" | "slotProps" | "valueFormat"
> & {
  value?: SliderValue;
  defaultValue?: SliderValue;
  onValueChange?: (value: SliderValue) => void;
  label?: React.ReactNode;
  tone?: SliderPanelTone;
  size?: SliderPanelSize;
  ticks?: boolean | number;
  formatValue?: (value: number) => string;
  renderValue?: SliderProps<SliderValue>["renderValue"];
  showValue?: boolean;
  elastic?: boolean;
  readOnly?: boolean;
  loading?: boolean;
  error?: React.ReactNode;
  slotProps?: SliderSlotProps;
};

const PanelSlider = React.memo(function PanelSlider({
  label,
  value: valueProp,
  defaultValue,
  onValueChange,
  min = 0,
  max = 100,
  step = 1,
  formatValue,
  renderValue,
  showValue = true,
  ticks = true,
  elastic,
  disabled = false,
  readOnly = false,
  loading = false,
  error,
  animationEngine,
  motion,
  slotProps,
  tone,
  size,
  skin: skinProp,
  capStyle = DEFAULT_CAP_STYLE,
  material,
  capColor,
  highlight,
  capWidth,
  capLength,
  className,
  style,
  ariaLabel,
  "aria-label": nativeAriaLabel,
  "aria-describedby": describedByProp,
  dir,
  ...sliderProps
}: PanelSliderProps) {
  const skin = useControlSkin(skinProp);
  const resolvedStep = step > 0 && Number.isFinite(step) ? step : 1;
  const safeMax = max > min ? max : min + resolvedStep;
  const range = safeMax - min;
  const controlled = valueProp !== undefined;
  const quantizedValues = React.useMemo(
    () => normalizeQuantize(sliderProps.quantize, min, safeMax),
    [sliderProps.quantize, min, safeMax],
  );
  // An array value or default value makes a range with one thumb per entry.
  const isRange = Array.isArray(valueProp ?? defaultValue);
  const clamp = (next: number) => {
    const bounded = Math.min(Math.max(next, min), safeMax);
    return quantizedValues.length > 0
      ? quantizeValue(bounded, quantizedValues, min, safeMax)
      : bounded;
  };
  const [uncontrolledValues, setUncontrolledValues] = React.useState(() =>
    ([] as number[]).concat(defaultValue ?? min).map(clamp),
  );
  const values = (controlled ? ([] as number[]).concat(valueProp) : uncontrolledValues).map(clamp);
  const requestValues = useSliderRequests(values);
  const first = values[0] ?? min;
  const isElastic = elastic ?? true;
  const isReadOnly = Boolean(readOnly || sliderProps.locked);
  const inputDisabled = disabled || loading;
  const interactionBlocked = inputDisabled || isReadOnly;
  const {
    effectiveAnimationEngine,
    reduceMotion,
    motion: timing,
    motionStyle,
  } = useAnimationEngine(animationEngine, { motion });
  const runtimes = useEngineRuntimes(effectiveAnimationEngine, timing);
  const motionDisabled = reduceMotion || !isElastic;
  const shellRef = React.useRef<HTMLDivElement>(null);
  const shellBoundsRef = React.useRef<DOMRect | null>(null);
  const visualRef = React.useRef<HTMLDivElement>(null);
  const pointerActiveRef = React.useRef(false);
  const stretchRef = React.useRef(0);
  const [isHovered, setIsHovered] = React.useState(false);
  const [isInteracting, setIsInteracting] = React.useState(false);
  const [hasFocusWithin, setHasFocusWithin] = React.useState(false);
  const errorId = React.useId();

  const formatOne = (next: number) =>
    formatValue ? formatValue(next) : formatSteppedValue(next, resolvedStep, quantizedValues);
  const formattedValue = values.map(formatOne).join("–");
  const labelText = typeof label === "string" ? label : "Slider";
  const isActive = isHovered || isInteracting || hasFocusWithin;

  const { className: labelClassName, style: labelStyle, ...labelProps } = slotProps?.label ?? {};
  const { className: valueClassName, style: valueStyle, ...valueProps } = slotProps?.value ?? {};
  const {
    className: messageClassName,
    style: messageStyle,
    ...messageProps
  } = slotProps?.message ?? {};
  const {
    className: visualClassName,
    style: visualStyle,
    ...visualProps
  } = slotProps?.visual ?? {};

  React.useEffect(() => {
    if (!controlled) {
      setUncontrolledValues((current) =>
        current.map((next) => Math.min(Math.max(next, min), safeMax)),
      );
    }
  }, [controlled, min, safeMax]);

  const setVisualImmediately = React.useCallback(
    (stretch: number) => {
      const visual = visualRef.current;
      if (!visual) return;

      const scale = 1 + Math.min(Math.abs(stretch) / 420, 0.028);
      stretchRef.current = stretch;
      killEngineTweens(runtimes, visual);
      visual.style.transition = "none";
      visual.style.transform = `translate3d(${stretch}px, 0, 0) scale(${scale})`;
    },
    [runtimes],
  );

  const settleVisual = React.useCallback(() => {
    const visual = visualRef.current;
    if (!visual || stretchRef.current === 0) return;

    stretchRef.current = 0;
    if (motionDisabled) {
      setVisualImmediately(0);
      return;
    }

    visual.style.transition = "";
    dispatchAnimation(
      effectiveAnimationEngine,
      runtimes,
      [{ element: visual, props: { x: 0, scale: 1 } }],
      { duration: 220, ease: "power2.out" },
    );
  }, [effectiveAnimationEngine, motionDisabled, runtimes, setVisualImmediately]);

  React.useEffect(() => {
    if (motionDisabled) setVisualImmediately(0);
  }, [motionDisabled, setVisualImmediately]);

  React.useEffect(
    () => () => {
      killEngineTweens(runtimes, visualRef.current);
    },
    [runtimes],
  );

  const updateRubberBand = useRafCallback((clientX: number) => {
    if (!pointerActiveRef.current || motionDisabled || interactionBlocked) return;
    const bounds = shellBoundsRef.current ?? shellRef.current?.getBoundingClientRect();
    if (!bounds) return;

    const distancePast =
      clientX < bounds.left
        ? clientX - bounds.left
        : clientX > bounds.right
          ? clientX - bounds.right
          : 0;
    const overflow = Math.max(0, Math.abs(distancePast) - PANEL_DEAD_ZONE);
    const stretch =
      overflow === 0
        ? 0
        : Math.sign(distancePast) *
          PANEL_MAX_STRETCH *
          Math.sqrt(Math.min(overflow / PANEL_MAX_CURSOR_RANGE, 1));

    if (stretch !== stretchRef.current) setVisualImmediately(stretch);
  });

  const commitValue = (nextValue: number | readonly number[]) => {
    if (interactionBlocked) return;
    // The inner slider has put the value on its grid, which starts at `min`.
    const normalized = ([] as number[]).concat(nextValue).map(clamp);
    if (!controlled) setUncontrolledValues(normalized);
    if (requestValues(normalized, !useSdk && pointerActiveRef.current)) {
      onValueChange?.(isRange ? normalized : (normalized[0] ?? min));
    }
  };

  const startPointer = () => {
    if (interactionBlocked) return;
    shellBoundsRef.current = shellRef.current?.getBoundingClientRect() ?? null;
    pointerActiveRef.current = true;
    setIsInteracting(true);
  };

  const endPointer = () => {
    updateRubberBand.cancel();
    shellBoundsRef.current = null;
    pointerActiveRef.current = false;
    setIsInteracting(false);
    settleVisual();
  };

  const discreteSteps = range / resolvedStep;
  const autoTicks = discreteSteps <= 10 ? Math.floor(discreteSteps) - 1 : 9;
  const tickCount =
    ticks === false ? 0 : Math.max(0, Math.min(9, typeof ticks === "number" ? ticks : autoTicks));
  const rootStyle = {
    "--slider-panel-label": "var(--foreground)",
    "--slider-panel-value": "var(--foreground)",
    "--slider-panel-tick": "color-mix(in oklab, var(--muted-foreground) 30%, transparent)",
    "--slider-panel-fill": "color-mix(in oklab, var(--signal) 18%, var(--muted))",
    ...capMaterialStyle({
      capStyle,
      material,
      highlight,
      capWidth,
      capLength,
      target: "slider",
    }),
    ...style,
  } as React.CSSProperties;

  // The motion path serves every panel except two: a vertical panel (the rail, label, ticks and
  // stretch are drawn along the horizontal axis) and a panel driven by an SDK `controller` (the
  // controller is the SDK slider's own state object). Those render the UI SDK slider as before.
  const useSdk = sliderProps.orientation === "vertical" || (sliderProps.controller !== null && sliderProps.controller !== undefined);
  const rangePanel =
    isRange && !useSdk
      ? { start: startPointer, move: updateRubberBand, end: endPointer }
      : undefined;
  const panelClassName = cn(
    "relative flex h-[var(--slider-panel-height,var(--slider-panel-size-height))] w-full touch-none items-stretch py-0 select-none [&_[data-slot=slider-modulation-value]]:top-auto [&_[data-slot=slider-modulation-value]]:bottom-0.5 [&_[data-slot=slider-modulation]]:top-auto [&_[data-slot=slider-modulation]]:bottom-1 [&_[data-slot=slider-range-clip]]:overflow-hidden [&_[data-slot=slider-range]]:bg-(--slider-panel-fill) [&_[data-slot=slider-range]]:bg-none! [&_[data-slot=slider-track]]:h-full [&_[data-slot=slider-track]]:[border-radius:min(var(--radius-lg),12px)] [&_[data-slot=slider-value-feedback]]:[border-radius:min(var(--radius-lg),12px)]",
    skin === "flat" &&
      "[&_[data-slot=slider-range]]:shadow-none [&_[data-slot=slider-track]]:bg-muted [&_[data-slot=slider-track]]:shadow-none",
    skin === "minimal" &&
      "[&_[data-slot=slider-range]]:shadow-none [&_[data-slot=slider-track]]:bg-transparent [&_[data-slot=slider-track]]:shadow-none [&_[data-slot=slider-track]]:inset-ring-1 [&_[data-slot=slider-track]]:inset-ring-border [&_[data-slot=slider-track]]:before:hidden",
    skin === "hardware" &&
      "[&_[data-slot=slider-track]]:bg-well [&_[data-slot=slider-track]]:inset-ring-1 [&_[data-slot=slider-track]]:inset-ring-hardware-edge",
    skin === "neon" &&
      "[&_[data-slot=slider-range]]:shadow-(--glow-halo) [&_[data-slot=slider-track]]:bg-transparent [&_[data-slot=slider-track]]:shadow-none [&_[data-slot=slider-track]]:inset-ring-1 [&_[data-slot=slider-track]]:inset-ring-signal/50",
    inputDisabled && "pointer-events-none opacity-(--disabled-opacity)",
  );
  const innerClassName = useSdk
    ? panelClassName.split("slider-range").join("slider-indicator")
    : panelClassName;

  return (
    <SkeletonBoundary
      name="slider"
      loading={loading}
      label="Loading slider"
      animationEngine={effectiveAnimationEngine}
      motion={motion}
    >
      <div
        ref={shellRef}
        data-slot="slider-panel"
        dir={dir}
        data-skin={skin}
        data-cap-style={capStyle}
        data-material={material && material !== "theme" ? material : undefined}
        data-cap-color={capColor && capColor !== "default" ? capColor : undefined}
        data-animation-engine={effectiveAnimationEngine}
        data-tone={tone ?? "default"}
        data-size={size ?? "md"}
        data-state={error ? "error" : loading ? "loading" : "ready"}
        data-active={isActive || undefined}
        data-elastic={isElastic || undefined}
        data-reduced-motion={motionDisabled || undefined}
        data-disabled={inputDisabled || undefined}
        data-readonly={isReadOnly || undefined}
        data-locked={sliderProps.locked || undefined}
        className={cn(panelVariants({ tone, size }), className)}
        style={withMotionStyle(motionStyle, rootStyle)}
        onPointerDown={rangePanel ? undefined : startPointer}
        onPointerMove={rangePanel ? undefined : (event) => updateRubberBand(event.clientX)}
        onPointerUp={rangePanel ? undefined : endPointer}
        onPointerCancel={rangePanel ? undefined : endPointer}
        onPointerEnter={() => setIsHovered(true)}
        onPointerLeave={() => {
          setIsHovered(false);
          if (!pointerActiveRef.current) {
            updateRubberBand.cancel();
            settleVisual();
          }
        }}
        onFocusCapture={() => setHasFocusWithin(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setHasFocusWithin(false);
        }}
      >
        <div
          {...visualProps}
          ref={visualRef}
          data-slot="slider-panel-visual"
          data-animation-engine={effectiveAnimationEngine}
          className={cn(
            "relative motion-reduce:transition-none",
            isInteracting && "will-change-transform",
            visualClassName,
          )}
          style={{
            transform: "translate3d(0, 0, 0) scale(1)",
            transformOrigin: "var(--interaction-transform-origin, center center)",
            ...visualStyle,
          }}
        >
          {useSdk ? (
            <SdkSlider
              {...sliderProps}
              skin={skin}
              capStyle={capStyle}
              material={material}
              capColor={capColor}
              highlight={highlight}
              capWidth={capWidth}
              capLength={capLength}
              slotProps={{
                track: slotProps?.track,
                range: slotProps?.range,
                thumb: slotProps?.thumb,
              }}
              value={isRange ? values : first}
              min={min}
              max={safeMax}
              step={resolvedStep}
              disabled={inputDisabled}
              readOnly={readOnly}
              animationEngine={effectiveAnimationEngine}
              motion={motion}
              ariaLabel={ariaLabel ?? nativeAriaLabel ?? labelText}
              valueFormat={formatOne}
              aria-describedby={error ? errorId : describedByProp}
              aria-invalid={error ? true : undefined}
              className={innerClassName}
              onValueChange={commitValue}
            />
          ) : (
            <MotionSliderRoot
              {...motionPassThrough(sliderProps)}
              rangePanel={rangePanel}
              trackSize={sliderProps.trackSize}
              trackVariant={sliderProps.trackVariant}
              segmentCount={sliderProps.segmentCount}
              thumbVariant={sliderProps.thumbVariant}
              fillThickness={sliderProps.fillThickness}
              trackClassName={sliderProps.trackClassName}
              thumbClassName={sliderProps.sliderThumbClassName}
              renderThumb={sliderProps.renderThumb}
              marks={sliderProps.marks}
              detents={sliderProps.detents}
              detentPull={sliderProps.detentPull}
              quantize={sliderProps.quantize}
              origin={sliderProps.origin}
              returnTo={sliderProps.returnTo}
              modulation={sliderProps.modulation}
              locked={sliderProps.locked}
              pickup={sliderProps.pickup}
              resetValue={sliderProps.resetValue}
              largeStep={sliderProps.largeStep as number | undefined}
              wheel={sliderProps.wheel}
              onLimitHit={sliderProps.onLimitHit}
              limitFeedback={sliderProps.limitFeedback}
              onDetentHit={sliderProps.onDetentHit}
              onValueCommit={toSdkCommit(sliderProps.onValueCommit as never)}
              // The panel stretches its whole rail at the ends, so the thumb stays put.
              elastic={false}
              skin={skin}
              capStyle={capStyle}
              material={material}
              capColor={capColor}
              highlight={highlight}
              capWidth={capWidth}
              capLength={capLength}
              slotProps={{
                track: slotProps?.track,
                range: slotProps?.range,
                thumb: slotProps?.thumb,
              }}
              value={isRange ? values : first}
              min={min}
              max={safeMax}
              step={resolvedStep}
              disabled={inputDisabled}
              readOnly={readOnly}
              animationEngine={effectiveAnimationEngine}
              motion={motion}
              ariaLabel={ariaLabel ?? nativeAriaLabel ?? labelText}
              valueFormat={formatOne}
              width="100%"
              aria-describedby={error ? errorId : describedByProp}
              aria-invalid={error ? true : undefined}
              className={innerClassName}
              onChange={commitValue as never}
            />
          )}

          {tickCount > 0 ? (
            <div
              data-slot="slider-panel-ticks"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-(--layer-raised)"
            >
              {Array.from({ length: tickCount }, (_, index) => (
                <span
                  key={index}
                  data-slot="slider-panel-tick"
                  className="absolute top-1/2 -ms-[0.5px] h-2 w-px -translate-y-1/2 rounded-full bg-(--slider-panel-tick)"
                  style={{ insetInlineStart: `${((index + 1) / (tickCount + 1)) * 100}%` }}
                />
              ))}
            </div>
          ) : null}

          {(label !== null && label !== undefined) && (
            <span
              {...labelProps}
              data-slot="slider-panel-label"
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-y-0 start-0 z-(--layer-sticky) flex max-w-[60%] items-center truncate font-normal text-(--slider-panel-label)",
                size === "sm" ? "px-2" : "px-3",
                labelClassName,
              )}
              style={labelStyle}
            >
              {label}
            </span>
          )}

          {showValue ? (
            <span
              {...valueProps}
              data-slot="slider-panel-value"
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-y-0 end-0 z-(--layer-sticky) flex items-center font-mono font-normal text-(--slider-panel-value) tabular-nums",
                size === "sm" ? "px-2" : "px-3",
                valueClassName,
              )}
              style={valueStyle}
            >
              {renderValue?.({ value: isRange ? values : first, formattedValue, isActive }) ??
                formattedValue}
            </span>
          ) : null}
        </div>

        {error ? (
          <p
            {...messageProps}
            id={errorId}
            data-slot="slider-panel-message"
            role="alert"
            className={cn("mt-2 text-xs text-destructive-text", messageClassName)}
            style={messageStyle}
          >
            {error}
          </p>
        ) : null}
      </div>
    </SkeletonBoundary>
  );
});
PanelSlider.displayName = "PanelSlider";

// ─── Unified Slider ──────────────────────────────────────────────────────────

export type SliderEngine = "ui-sdk" | "motion";
export type SliderValue = number | number[];

export type SliderProps<T extends SliderValue = SliderValue> = SliderTrackOptions &
  Omit<SdkSliderRootProps, "className" | "defaultValue" | "onValueChange" | "style" | "value"> & {
    /** Selects the interaction model. `ui-sdk` is the accessible default. */
    engine?: SliderEngine;
    /**
     * `panel` puts the label and value inside a tall rail with tick marks and an elastic edge
     * stretch. An array value gives a range with one thumb per entry; always uses the UI SDK
     * engine. Default: `default`.
     */
    appearance?: SliderAppearance;
    /** Panel: visible label inside the rail; also the accessible name fallback. */
    label?: React.ReactNode;
    /** Panel: contrast treatment. Default: `default`. */
    tone?: SliderPanelTone;
    /** Panel: rail height. Default: `md`. */
    size?: SliderPanelSize;
    /** Panel: unlabeled ticks. `true` derives the count from the range (max 9). Default: true. */
    ticks?: boolean | number;
    /** Panel: replaces the in-rail value; `value` keeps the shape of the slider value. */
    renderValue?: (context: {
      value: T;
      formattedValue: string;
      isActive: boolean;
    }) => React.ReactNode;
    /** Panel: blocks input but keeps the value readable. */
    readOnly?: boolean;
    /** Panel: shows the skeleton and blocks input. */
    loading?: boolean;
    /** Panel: alert message linked to the thumb with `aria-describedby` and `aria-invalid`. */
    error?: React.ReactNode;
    value?: T;
    defaultValue?: T;
    className?: string;
    style?: React.CSSProperties;
    min?: number;
    max?: number;
    step?: number;
    onValueChange?: (value: T) => void;
    trackSize?: VariantProps<typeof trackVariants>["trackSize"];
    /** Visual material shared across drag controls; sets defaults that explicit props override. */
    skin?: ControlSkin;
    thumbVariant?: SliderThumbVariant;
    capStyle?: FaderCapStyle;
    material?: FaderMaterial;
    capColor?: FaderCapColor;
    highlight?: number;
    capWidth?: number;
    capLength?: number;
    fillThickness?: number;
    elastic?: boolean;
    showValue?: boolean;
    valueFormat?: (value: number) => string;
    trackClassName?: string;
    sliderThumbClassName?: string;
    width?: number | string;
    ariaLabel?: string;
    /** Uses the active global engine when omitted. */
    animationEngine?: AnimationEngine;
    /** This instance's motion: a preset name, a partial config, or `false` for none. */
    motion?: MotionPreference;
    /** Panel adds `label`, `message`, and `visual`; its `value` slot is the in-rail value. */
    slotProps?: SliderSlotProps;
    renderThumb?: MotionSliderProps["renderThumb"];
    /** Scale labels; use step to set the input granularity. */
    marks?: readonly SliderMark[];
    /** Values that pull the thumb while dragging and light up when reached. */
    detents?: SliderDetents;
    /** Pull distance in value units. Default: 8 px magnetic pull (or 16% of spacing when set). */
    detentPull?: number;
    /** Restricts the slider to the listed values; drag and keys step between them. */
    quantize?: readonly number[];
    /** Value where the fill starts instead of `min`. */
    origin?: number;
    /** On pointer release, springs back to this value (or `"origin"`) and commits it. */
    returnTo?: ValueReturnTarget;
    /** Display-only modulation range and optional live modulated marker. */
    modulation?: ValueModulation;
    /** Blocks changes while staying focusable (`aria-readonly="true"`) with a hover/focus lock cue. */
    locked?: boolean;
    /** What a track press does: `"jump"` (default), `"relative"`, or `"catch"` on crossing. */
    pickup?: ValuePickup;
    /** Double-click target. Default: `defaultValue`, then the first rendered value. */
    resetValue?: number;
    /** Page Up, Page Down, and Shift+Arrow increment. Default: `step * 10`. */
    largeStep?: number;
    /** The scroll wheel changes the value by `step` per notch while the pointer is over it. Default: false. */
    wheel?: boolean;
    /** Called once when a drag or key first reaches `min` or `max`. */
    onLimitHit?: (edge: "min" | "max") => void;
    /** Plays the limit pulse and rubber band at the range ends. Default: true. */
    limitFeedback?: boolean;
    /** Called when a drag or tap enters a detent. */
    onDetentHit?: (detent: NormalizedDetent) => void;
  };

function Slider<T extends SliderValue = SliderValue>({
  engine = "ui-sdk",
  appearance = "default",
  label,
  tone,
  size,
  ticks,
  renderValue,
  readOnly,
  loading,
  error,
  value,
  defaultValue,
  min = 0,
  max = 100,
  step = 1,
  onValueChange,
  disabled,
  className,
  trackSize,
  trackVariant,
  segmentCount,
  skin,
  thumbVariant,
  capStyle = DEFAULT_CAP_STYLE,
  material,
  capColor,
  highlight,
  capWidth,
  capLength,
  fillThickness,
  // Motion-specific
  elastic,
  showValue,
  valueFormat,
  trackClassName,
  sliderThumbClassName,
  width,
  ariaLabel,
  animationEngine,
  motion,
  slotProps,
  renderThumb,
  marks,
  detents,
  detentPull,
  quantize,
  origin,
  returnTo,
  modulation,
  locked,
  pickup,
  resetValue,
  largeStep,
  wheel,
  onLimitHit,
  limitFeedback,
  onDetentHit,
  // Rest for ui-sdk
  ...baseProps
}: SliderProps<T>) {
  if (appearance === "panel") {
    return (
      <PanelSlider
        {...baseProps}
        value={value}
        defaultValue={defaultValue}
        min={min}
        max={max}
        step={step}
        onValueChange={(nextValue) => onValueChange?.(nextValue as T)}
        disabled={disabled}
        className={className}
        style={{ width, ...baseProps.style }}
        label={label}
        tone={tone}
        size={size}
        ticks={ticks}
        renderValue={renderValue as PanelSliderProps["renderValue"]}
        readOnly={readOnly}
        loading={loading}
        error={error}
        elastic={elastic}
        showValue={showValue}
        formatValue={valueFormat}
        trackSize={trackSize}
        trackVariant={trackVariant}
        segmentCount={segmentCount}
        skin={skin}
        thumbVariant={thumbVariant}
        capStyle={capStyle}
        material={material}
        capColor={capColor}
        highlight={highlight}
        capWidth={capWidth}
        capLength={capLength}
        fillThickness={fillThickness}
        trackClassName={trackClassName}
        sliderThumbClassName={sliderThumbClassName}
        ariaLabel={ariaLabel}
        animationEngine={animationEngine}
        motion={motion}
        slotProps={slotProps}
        renderThumb={renderThumb}
        marks={marks}
        detents={detents}
        detentPull={detentPull}
        quantize={quantize}
        origin={origin}
        returnTo={returnTo}
        modulation={modulation}
        locked={locked}
        pickup={pickup}
        resetValue={resetValue}
        largeStep={largeStep}
        wheel={wheel}
        onLimitHit={onLimitHit}
        limitFeedback={limitFeedback}
        onDetentHit={onDetentHit}
      />
    );
  }

  // `controller` is the UI SDK's own state object; only that path can drive it.
  if (engine === "motion" && ((baseProps as { controller?: unknown }).controller === null || (baseProps as { controller?: unknown }).controller === undefined)) {
    const motionRootProps = motionPassThrough(baseProps);

    return (
      <MotionSlider
        {...motionRootProps}
        value={value}
        defaultValue={defaultValue}
        min={min}
        max={max}
        step={step}
        trackSize={trackSize}
        onChange={((nextValue: T) => onValueChange?.(nextValue)) as never}
        onValueCommit={toSdkCommit(baseProps.onValueCommit as never)}
        resetValue={resetValue}
        largeStep={largeStep}
        wheel={wheel}
        onLimitHit={onLimitHit}
        limitFeedback={limitFeedback}
        onDetentHit={onDetentHit}
        disabled={disabled}
        readOnly={readOnly}
        locked={locked}
        detents={detents}
        detentPull={detentPull}
        quantize={quantize}
        origin={origin}
        returnTo={returnTo}
        modulation={modulation}
        pickup={pickup}
        className={className}
        trackClassName={trackClassName}
        trackVariant={trackVariant}
        segmentCount={segmentCount}
        skin={skin}
        thumbClassName={sliderThumbClassName}
        width={width}
        elastic={elastic}
        fillThickness={fillThickness}
        thumbVariant={thumbVariant}
        capStyle={capStyle}
        material={material}
        capColor={capColor}
        highlight={highlight}
        capWidth={capWidth}
        capLength={capLength}
        showValue={showValue}
        valueFormat={valueFormat}
        ariaLabel={ariaLabel}
        animationEngine={animationEngine}
        motion={motion}
        slotProps={slotProps}
        renderThumb={renderThumb}
        marks={marks}
      />
    );
  }

  return (
    <SdkSlider
      value={value}
      defaultValue={defaultValue}
      min={min}
      max={max}
      step={step}
      trackSize={trackSize}
      trackVariant={trackVariant}
      segmentCount={segmentCount}
      skin={skin}
      thumbVariant={thumbVariant}
      capStyle={capStyle}
      material={material}
      capColor={capColor}
      highlight={highlight}
      capWidth={capWidth}
      capLength={capLength}
      fillThickness={fillThickness}
      disabled={disabled}
      readOnly={readOnly}
      className={className}
      animationEngine={animationEngine}
      motion={motion}
      ariaLabel={ariaLabel}
      trackClassName={trackClassName}
      sliderThumbClassName={sliderThumbClassName}
      showValue={showValue}
      valueFormat={valueFormat}
      slotProps={slotProps}
      renderThumb={renderThumb}
      marks={marks}
      detents={detents}
      detentPull={detentPull}
      quantize={quantize}
      origin={origin}
      returnTo={returnTo}
      modulation={modulation}
      locked={locked}
      pickup={pickup}
      resetValue={resetValue}
      largeStep={largeStep}
      wheel={wheel}
      onLimitHit={onLimitHit}
      limitFeedback={limitFeedback}
      onDetentHit={onDetentHit}
      // onValueChange and other SliderPrimitive.Slider props go through ...baseProps
      {...baseProps}
      style={{ width, ...baseProps.style }}
      onValueChange={(val) => {
        const expectsArray = Array.isArray(value ?? defaultValue);
        const nextValue = expectsArray
          ? Array.isArray(val)
            ? [...val]
            : [val]
          : Array.isArray(val)
            ? (val[0] ?? min)
            : val;
        onValueChange?.(nextValue as T);
      }}
    />
  );
}

export { Slider, MotionSlider, trackVariants, thumbVariants };
export type { SliderThumbVariant, SliderSlotProps };
