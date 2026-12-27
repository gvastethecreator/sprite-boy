"use client";

import { phrase, ui } from '@/locale/translate';

import * as React from "react";
import { useInlineRtl } from "@/the-kit/hooks/use-inline-direction-change";
import { FieldControl, useFieldControl } from "@ui-sdk/react/field";
import {
  fieldShellAttributes,
  fieldSurfaceVariants,
  useFieldInteraction,
  useFieldInteractionAttributes,
  useFieldKeyMotion,
  type FieldSurface,
} from "@/the-kit/lib/field-control";
import {
  NumberInput,
  NumberInputGroup,
  NumberInputControl,
  NumberInputIncrement,
  NumberInputDecrement,
} from "@ui-sdk/react/number-input";

import { AppIcon } from "@/the-kit/components/theme/icon-library";
import { SkeletonBoundary } from "@/the-kit/components/ui/skeleton";
import { SelectionFeedback } from "@/the-kit/lib/animation/selection-feedback";

/**
 * Calls `onReset` after the element's form resets. The `reset` event fires before the form puts
 * its fields back, so the call waits a task; a field that keeps its value in state returns to its
 * default with the native fields around it.
 */
function useFormReset(ref: React.RefObject<Element | null>, onReset: () => void) {
  const latest = React.useRef(onReset);
  React.useLayoutEffect(() => {
    latest.current = onReset;
  });
  React.useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    let timer = 0;
    const reset = () => {
      timer = window.setTimeout(() => latest.current());
    };
    form.addEventListener("reset", reset);
    return () => {
      form.removeEventListener("reset", reset);
      window.clearTimeout(timer);
    };
  }, [ref]);
}
import {
  useControllableState,
  useControllableStateWithImmediateChange,
} from "@/the-kit/hooks/use-controllable-state";
import { useRafCallback } from "@/the-kit/hooks/use-raf-callback";
import { evaluateExpression, ExpressionError } from "@/the-kit/lib/expression";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/the-kit/components/ui/select";
import {
  animateFromTo,
  dispatchAnimation,
  killEngineTweens,
  readFrame,
  setFrame,
  useAnimationEngine,
  useEngineRuntimes,
  type AnimationEngine,
  type EngineRuntimes,
} from "@/the-kit/lib/animation";
import { pulseLimit, rubberOffset } from "@/the-kit/lib/animation/detent-pulse";
import { clampValue, FINE_DRAG_FACTOR, stepDecimals, valueToRatio } from "@/the-kit/lib/control-value";
import { cn } from "@/the-kit/lib/custom-ui-utils";
import type { MotionPreference } from "@/the-kit/lib/animation/motion";
import { withMotionStyle } from "@/the-kit/lib/animation/motion-style";

/**
 * Instrument number field: a recessed well with machined − and + keys and a mono readout.
 * `scrub` turns the readout into a drag surface; `meter` draws the value's place between `min` and
 * `max` as a fill or a marker; `range` edits a start and end pair in two wells over one span
 * meter; the stepper appearance rolls its digits on the shared spring. Value light (the meter, the
 * rolling digits) runs through the selected engine; press and hover are CSS on every engine. Every
 * height follows the theme's Density token through the control heights.
 */

export type NumberFieldSize = "sm" | "md" | "lg";
export type NumberFieldStepperVariant = "default" | "quiet" | "outlined";
/** `fill` lights the span to the value and marks its edge; `marker` shows only the mark. */
export type NumberFieldMeter = "none" | "fill" | "marker";
export type NumberFieldUnit = "ms" | "s" | "Hz" | "kHz" | "px" | "%";
export type NumberFieldVariant = "field" | "inline" | "slider";
const unitFamily: Record<NumberFieldUnit, string> = {
  ms: "time",
  s: "time",
  Hz: "frequency",
  kHz: "frequency",
  px: "length",
  "%": "length",
};
function unitFactor(unit: NumberFieldUnit, reference?: number) {
  return unit === "ms"
    ? 0.001
    : unit === "kHz"
      ? 1000
      : unit === "%"
        ? (reference ?? NaN) / 100
        : 1;
}
export function convertNumberUnit(
  value: number,
  from: NumberFieldUnit,
  to: NumberFieldUnit,
  reference?: number,
) {
  if (from === to) return value;
  if (
    unitFamily[from] !== unitFamily[to] ||
    ((from === "%" || to === "%") && !(reference && reference > 0))
  )
    return NaN;
  return (value * unitFactor(from, reference)) / unitFactor(to, reference);
}
/** A start and an end, the same shape as Date Field's range. Both ends are always set. */
export interface NumberRangeValue {
  start: number;
  end: number;
}

interface NumberFieldBaseProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "size" | "value" | "defaultValue" | "onChange" | "prefix" | "suffix" | "min" | "max" | "step"
> {
  /** Default: `md`. */
  size?: NumberFieldSize;
  /**
   * The field surface, shared with Input: `default` (well), `outline`, `ghost`, `raised`,
   * `display`, `glass`. Default: from `variant` (`inline` and `quiet` are ghost, `outlined` is outline).
   */
  surface?: FieldSurface;
  value?: number;
  defaultValue?: number;
  /** Runs on every change, including each scrub move. */
  onValueChange?: (value: number) => void;
  /** Runs once when typing, a key, a button press, or a scrub settles on a value. */
  onValueCommit?: (value: number) => void;
  min?: number;
  max?: number;
  /** Default: 1. */
  step?: number;
  decrementAriaLabel?: string;
  incrementAriaLabel?: string;
  error?: React.ReactNode;
  loading?: boolean;
  /** Uses the active global engine when omitted. */
  animationEngine?: AnimationEngine;
  /** This instance's motion: a preset name, a partial config, or `false` for none. */
  motion?: MotionPreference;
}

interface NumberFieldEntryProps {
  expression?: boolean;
  variant?: NumberFieldVariant;
  unit?: NumberFieldUnit;
  units?: readonly NumberFieldUnit[];
  displayUnit?: NumberFieldUnit;
  onUnitChange?: (unit: NumberFieldUnit) => void;
  unitReference?: number;
  /**
   * Drag sideways on the readout to change the value; Shift drags finely and Escape restores the
   * value the drag started from. A click without movement places the caret to type.
   */
  scrub?: boolean;
  /** Pixels of drag per step while scrubbing. Default: 4. */
  scrubSensitivity?: number;
  /** Runs `onLimitHit` and the limit pulse and rubber band when a scrub reaches `min` or `max`. Default: `true`. */
  limitFeedback?: boolean;
  /** Fires once each time a scrub arrives at `min` or `max`. */
  onLimitHit?: (edge: "min" | "max") => void;
  /** Page Up, Page Down, and Shift+Arrow increment. Default: `step * 10`. */
  largeStep?: number;
  /** Default: as many fraction digits as `step` has. */
  formatOptions?: Intl.NumberFormatOptions;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  /**
   * The value's place between `min` and `max`, under the readout. Needs both limits. Default:
   * `fill` with `scrub`, otherwise `none`.
   */
  meter?: NumberFieldMeter;
  /** The meter fills from the middle of the range, for values around a center such as pan. */
  bipolar?: boolean;
}

export interface NumberFieldInputProps extends NumberFieldBaseProps, NumberFieldEntryProps {
  /** Editable readout between − and + keys. Default. */
  appearance?: "input";
  range?: false;
}

export interface NumberFieldRangeProps
  extends
    Omit<NumberFieldBaseProps, "value" | "defaultValue" | "onValueChange" | "onValueCommit">,
    Omit<NumberFieldEntryProps, "bipolar"> {
  appearance?: "input";
  /** Two wells for a start and an end that cannot cross, over one span meter. */
  range: true;
  value?: NumberRangeValue;
  /** Default: `{ start: min, end: max }`, or 0 for an end without a limit. */
  defaultValue?: NumberRangeValue;
  onValueChange?: (value: NumberRangeValue) => void;
  onValueCommit?: (value: NumberRangeValue) => void;
  /** Names the start well. Default: "Minimum". */
  startLabel?: string;
  /** Names the end well. Default: "Maximum". */
  endLabel?: string;
}

type NumberFieldStepperSlotProps = {
  decrement?: React.ButtonHTMLAttributes<HTMLButtonElement>;
  value?: React.HTMLAttributes<HTMLDivElement>;
  track?: React.HTMLAttributes<HTMLDivElement>;
  increment?: React.ButtonHTMLAttributes<HTMLButtonElement>;
  error?: React.HTMLAttributes<HTMLParagraphElement>;
};

export interface NumberFieldStepperProps extends NumberFieldBaseProps {
  /** Whole-number stepper whose digits roll on the shared spring. */
  appearance: "stepper";
  range?: never;
  /** Default: `default`. */
  variant?: NumberFieldStepperVariant;
  slotProps?: NumberFieldStepperSlotProps;
}

export type NumberFieldProps =
  | NumberFieldInputProps
  | NumberFieldRangeProps
  | NumberFieldStepperProps;

export function NumberField(props: NumberFieldProps) {
  if (props.appearance === "stepper") return <StepperNumberField {...props} />;
  if (props.range) return <RangeNumberField {...props} />;
  return <InputNumberField {...props} />;
}

const HEIGHT = {
  sm: "h-(--control-height-sm)",
  md: "h-(--control-height)",
  lg: "h-(--control-height-lg)",
} as const satisfies Record<NumberFieldSize, string>;

/** Raised key: press sinks in 60 ms, release springs back on the shared spring. */
const keyClassName = cn(
  "relative inline-flex aspect-square h-full shrink-0 items-center justify-center rounded-control-sm border border-control-edge text-muted-foreground outline-none select-none",
  "bg-[linear-gradient(var(--control-top),var(--control-bottom))] shadow-(--control-shadow)",
  "transition-[translate,scale,color] duration-(--motion-spring-duration) ease-(--motion-spring)",
  "hover:text-foreground hover:brightness-[1.12]",
  "active:shadow-(--control-shadow-press) active:brightness-100 active:duration-(--motion-press-duration) active:ease-(--motion-ease-out) motion-safe:active:translate-y-(--interaction-press-translate) motion-safe:active:scale-(--interaction-press-scale)",
  "focus-visible:outline-(length:--focus-ring-width) focus-visible:outline-offset-(--focus-ring-offset) focus-visible:outline-focus-ring focus-visible:outline-solid",
  "disabled:pointer-events-none disabled:opacity-(--disabled-opacity) data-disabled:pointer-events-none data-disabled:opacity-(--disabled-opacity)",
  "motion-reduce:translate-none motion-reduce:scale-none motion-reduce:transform-none motion-reduce:transition-none",
  // A compact key draws under 24 px, so its hit area reaches over the 4 px inset around it.
  "after:absolute after:-inset-1",
);

/** The keys and the readout sit 4 px inside the field surface (`fieldSurfaceVariants`). */
const wellClassName = "flex items-stretch gap-1 p-1";
function ErrorMessage({ id, children, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      id={id}
      role="alert"
      {...props}
      className={cn(
        // `w-0 min-w-full` keeps a long message from widening the field; it wraps instead.
        "w-0 min-w-full px-0.5 text-xs text-pretty text-destructive-text",
        props.className,
      )}
    >
      {children}
    </p>
  );
}

// ─── Meter ────────────────────────────────────────────────────────────────────

type MeterMotion = {
  engine: AnimationEngine;
  runtimes: EngineRuntimes;
  reduceMotion: boolean;
};

/**
 * Moves a value part to `to`. A spring starts from the frame on screen (mid-tween included), so
 * Motion and Anime.js, which keep their own transform values, do not jump from zero; an instant
 * move writes the frame through the same engine, so its next spring starts from there.
 */
function moveTo(
  { engine, runtimes }: Omit<MeterMotion, "reduceMotion">,
  element: Element,
  to: Record<string, number>,
  instant: boolean,
) {
  if (instant) {
    setFrame(engine, runtimes, element, to);
    return;
  }
  const frame = readFrame(element) as Record<string, number>;
  const from = Object.fromEntries(Object.keys(to).map((key) => [key, frame[key] ?? 0]));
  animateFromTo(engine, runtimes, element, from, to, { ease: "spring" });
}

/**
 * The value's place between the limits: a lit span from `start` to `end` (ratios 0–1) and a mark
 * at each mark ratio. The span is one element moved with `x` and sized with `scaleX`, and each
 * mark moves with `x`, so every engine animates transforms only. It follows a drag with no lag
 * (`instant`) and springs to values set by keys or buttons; reduced motion sets it at once.
 */
function NumberMeter({
  kind,
  start,
  end,
  markStart,
  markEnd,
  origin,
  instant,
  active,
  filledWell = false,
  motion: { engine, runtimes, reduceMotion },
  className,
}: {
  kind: Exclude<NumberFieldMeter, "none">;
  start: number;
  end: number;
  /** A second mark, for the start of a range. */
  markStart?: number;
  markEnd: number;
  /** A center mark, for a bipolar meter. */
  origin?: number;
  instant: boolean;
  /** Lit brighter while the value is being dragged. */
  active: boolean;
  filledWell?: boolean;
  motion: MeterMotion;
  className?: string;
}) {
  const trackRef = React.useRef<HTMLSpanElement>(null);
  const rtl = useInlineRtl(trackRef);
  const spanRef = React.useRef<HTMLSpanElement>(null);
  const markRefs = React.useRef<Array<HTMLSpanElement | null>>([]);
  const readyRef = React.useRef(false);
  const [width, setWidth] = React.useState(0);
  const marks = markStart === undefined ? [markEnd] : [markStart, markEnd];

  React.useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    setWidth(track.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setWidth(track.clientWidth));
    observer.observe(track);
    return () => observer.disconnect();
  }, []);

  const lastWidth = React.useRef(width);
  React.useLayoutEffect(() => {
    const resized = lastWidth.current !== width;
    lastWidth.current = width;
    // The track mirrors the entire coordinate system, including an in-flight spring.
    const now = instant || reduceMotion || !readyRef.current || resized;
    const route = { engine, runtimes };
    if (spanRef.current && kind === "fill") {
      moveTo(route, spanRef.current, { x: start * width, scaleX: Math.max(0, end - start) }, now);
    }
    const ratios = markStart === undefined ? [markEnd] : [markStart, markEnd];
    ratios.forEach((ratio, index) => {
      const element = markRefs.current[index];
      if (element) moveTo(route, element, { x: ratio * width }, now);
    });
    readyRef.current = true;
  }, [engine, end, instant, kind, markEnd, markStart, reduceMotion, runtimes, start, width]);

  React.useEffect(() => {
    const span = spanRef.current;
    const markElements = markRefs.current;
    return () => killEngineTweens(runtimes, span, ...markElements);
  }, [runtimes]);

  return (
    <span
      ref={trackRef}
      aria-hidden="true"
      data-slot="number-field-meter"
      data-meter={kind}
      data-filled={filledWell || undefined}
      data-active={active || undefined}
      className={cn(
        "pointer-events-none relative block h-[3px] rounded-full bg-foreground/[calc(10%*var(--track-strength))] shadow-[inset_0_1px_1px_oklch(from_var(--shadow-color)_l_c_h/0.45)]",
        rtl && "-scale-x-100",
        filledWell && "h-full rounded-md bg-transparent shadow-none",
        className,
      )}
    >
      {origin !== undefined ? (
        <span
          data-slot="number-field-meter-origin"
          className="absolute inset-y-0 w-px -translate-x-1/2 bg-foreground/35"
          style={{ left: `${origin * 100}%` }}
        />
      ) : null}
      {kind === "fill" ? (
        <span
          ref={spanRef}
          data-slot="number-field-meter-fill"
          className={cn(
            "absolute inset-0 origin-left rounded-full bg-signal opacity-75 transition-opacity duration-(--motion-duration-fast) ease-(--motion-ease-out) group-hover/value:opacity-100",
            active && "opacity-100 shadow-[0_0_6px_var(--signal-glow)]",
            filledWell && "rounded-md bg-signal/25 opacity-100 shadow-none",
          )}
          style={{ transform: "scaleX(0)" }}
        />
      ) : null}
      {!filledWell &&
        marks.map((_, index) => (
          <span
            key={index}
            ref={(node) => {
              markRefs.current[index] = node;
            }}
            data-slot="number-field-meter-marker"
            className="absolute inset-y-0 left-0 w-1 -translate-x-1/2"
          >
            <span
              className={cn(
                "block size-full rounded-full bg-foreground/75 transition-[background-color] duration-(--motion-duration-fast) ease-(--motion-ease-out) motion-reduce:transition-none",
                (active || kind === "fill") && "bg-signal",
                active && "shadow-[0_0_6px_var(--signal-glow)]",
              )}
            />
          </span>
        ))}
    </span>
  );
}

// ─── Input well ───────────────────────────────────────────────────────────────

type ScrubGesture = {
  pointerId: number;
  x: number;
  start: number;
  latest: number;
  travel: number;
  accumulated: number;
  moved: boolean;
  notifiedScrub: boolean;
  /** Limit the scrub sits on, so a hit fires once per arrival. */
  edge: "min" | "max" | null;
  /** Pixel offset the readout shows past the limit. */
  over: number;
};

/** Furthest the readout shows past a limit while scrubbing, in pixels. */
const SCRUB_OVERSHOOT_PX = 8;

type NumberWellProps = Omit<NumberFieldInputProps, "meter" | "bipolar" | "range" | "error"> & {
  slot: string;
  invalid: boolean;
  /** Rendered inside the readout, such as the meter. */
  readoutChildren?: React.ReactNode;
  /** Rendered after the well inside the UI SDK root, such as the error. */
  after?: React.ReactNode;
  onScrubbingChange?: (scrubbing: boolean) => void;
  motionStyle?: React.CSSProperties;
  engine: AnimationEngine;
  /** Runtimes and reduced motion for the limit pulse and rubber band. */
  limitMotion?: MeterMotion;
};

/** One UI SDK number input: the well, its keys, the readout, and the scrub gesture. */
function NumberWell({
  appearance: _appearance,
  variant = "field",
  surface: surfaceProp,
  expression = false,
  unit,
  units,
  displayUnit,
  onUnitChange,
  unitReference,
  slot,
  invalid: invalidProp,
  readoutChildren,
  after,
  onScrubbingChange,
  motionStyle,
  engine,
  limitMotion,
  className,
  size = "md",
  value,
  defaultValue = 0,
  onValueChange,
  onValueCommit,
  min,
  max,
  step = 1,
  largeStep,
  scrub = false,
  scrubSensitivity = 4,
  limitFeedback = true,
  onLimitHit,
  formatOptions,
  prefix,
  suffix,
  decrementAriaLabel = "Decrease value",
  incrementAriaLabel = "Increase value",
  loading = false,
  disabled: disabledProp = false,
  readOnly = false,
  animationEngine: ledEngine,
  motion: ledMotion,
  id,
  name,
  form,
  required,
  onKeyDown,
  onKeyDownCapture,
  "aria-describedby": describedBy,
  ...inputProps
}: NumberWellProps) {
  const groupRef = React.useRef<HTMLDivElement>(null);
  useFieldKeyMotion(groupRef, { animationEngine: engine, motion: ledMotion });
  const field = useFieldControl();
  const fieldAttrs = useFieldInteractionAttributes();
  const disabled = disabledProp || !!field?.disabled;
  const invalid =
    invalidProp || !!(field?.props({}) as React.AriaAttributes | undefined)?.["aria-invalid"];
  const lo = min ?? -Infinity;
  const hi = max ?? Infinity;
  const big = largeStep ?? step * 10;
  const decimals = stepDecimals(step);
  const interactive = !disabled && !readOnly && !loading;
  const surface: FieldSurface = surfaceProp ?? (variant === "inline" ? "ghost" : "default");
  const [current, setCurrent, setCurrentImmediately] = useControllableStateWithImmediateChange({
    prop: value,
    defaultProp: clampValue(defaultValue, lo, hi),
    onChange: onValueChange,
    caller: "NumberField",
  });
  const format = React.useMemo(
    () =>
      formatOptions ?? {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      },
    [decimals, formatOptions],
  );

  const baseUnit = unit ?? units?.[0];
  const allowedUnits = [...new Set([...(baseUnit ? [baseUnit] : []), ...(units ?? [])])].filter(
    (u) => !baseUnit || Number.isFinite(convertNumberUnit(1, baseUnit, u, unitReference)),
  );
  const [chosenUnit, setChosenUnit] = useControllableState<NumberFieldUnit | undefined>({
    prop: displayUnit,
    defaultProp: baseUnit,
    onChange: onUnitChange
      ? (u) => {
          if (u) onUnitChange(u);
        }
      : undefined,
    caller: "NumberField(unit)",
  });
  const shownUnit = chosenUnit && allowedUnits.includes(chosenUnit) ? chosenUnit : baseUnit;
  const customEntry = expression || baseUnit !== undefined;
  const displayNumber =
    baseUnit && shownUnit
      ? convertNumberUnit(current, baseUnit, shownUnit, unitReference)
      : current;
  const toDisplay = (number: number) =>
    baseUnit && shownUnit ? convertNumberUnit(number, baseUnit, shownUnit, unitReference) : number;
  const fromDisplay = (number: number) =>
    baseUnit && shownUnit ? convertNumberUnit(number, shownUnit, baseUnit, unitReference) : number;
  const displayFormat =
    baseUnit && shownUnit && !formatOptions
      ? {
          minimumFractionDigits: 0,
          maximumFractionDigits: Math.min(12, stepDecimals(toDisplay(step))),
        }
      : format;
  const [draft, setDraft] = React.useState<string | null>(null);
  const draftRef = React.useRef<string | null>(null);
  const [entryFocused, setEntryFocused] = React.useState(false);
  const [parseError, setParseError] = React.useState<string | null>(null);
  const parseErrorId = React.useId();
  const hintId = React.useId();
  const setText = (text: string | null) => {
    draftRef.current = text;
    setDraft(text);
    setParseError(null);
  };
  // An authoritative replacement invalidates a draft written in the previous value or unit.
  React.useLayoutEffect(() => {
    draftRef.current = null;
    setDraft(null);
    setParseError(null);
  }, [current, baseUnit, shownUnit, unitReference, interactive]);
  const inputRef = React.useRef<HTMLInputElement>(null);
  // A range resets both ends together (RangeNumberField), not one well at a time.
  useFormReset(inputRef, () => {
    if (!slot.startsWith("number-field-range"))
      setCurrentImmediately(clampValue(defaultValue, lo, hi));
  });
  const gestureRef = React.useRef<ScrubGesture | null>(null);
  const [scrubbing, setScrubbingState] = React.useState(false);
  const setScrubbing = React.useCallback(
    (next: boolean) => {
      setScrubbingState(next);
      onScrubbingChange?.(next);
    },
    [onScrubbingChange],
  );

  const settle = React.useCallback(
    (next: number) => {
      const snapped = Number(clampValue(next, lo, hi).toFixed(decimals));
      if (!customEntry || snapped !== current) {
        setCurrentImmediately(snapped);
        onValueCommit?.(snapped);
      }
    },
    [current, customEntry, decimals, hi, lo, onValueCommit, setCurrentImmediately],
  );

  const commitText = () => {
    const text = draftRef.current;
    if (text === null) return true;
    const source = text.trim();
    try {
      let next: number;
      if (expression && /^[+-]/.test(source) && source.endsWith("%")) {
        next = current * (1 + evaluateExpression(source));
      } else {
        let input = source;
        let inputUnit = shownUnit;
        const match = /(ms|kHz|Hz|s|px|%)\s*$/.exec(input);
        if (baseUnit && match) {
          inputUnit = match[1] as NumberFieldUnit;
          input = input.slice(0, match.index).trim();
        }
        const measured = expression ? evaluateExpression(input) : input ? Number(input) : NaN;
        next =
          baseUnit && inputUnit
            ? convertNumberUnit(measured, inputUnit, baseUnit, unitReference)
            : measured;
      }
      if (!Number.isFinite(next))
        throw new ExpressionError("Invalid numeric result or incompatible unit", source.length);
      setText(null);
      settle(next);
      return true;
    } catch (error) {
      setParseError(
        error instanceof ExpressionError
          ? `${error.message} at ${error.position + 1 + text.length - text.trimStart().length}`
          : "Invalid number",
      );
      return false;
    }
  };
  const currentRef = React.useRef(current);
  currentRef.current = current;
  const rafScrub = useRafCallback((next: number) => {
    const gesture = gestureRef.current;
    if (gesture && !gesture.notifiedScrub) {
      gesture.notifiedScrub = true;
      setScrubbing(true);
    }
    if (next !== currentRef.current) {
      currentRef.current = next;
      setCurrent(next);
    }
  });

  const valueRef = React.useRef<HTMLDivElement>(null);
  /** The number with its prefix and suffix, which move together under the rubber band. */
  const readoutParts = React.useCallback(
    () => [
      ...(valueRef.current?.querySelectorAll<HTMLElement>(
        '[data-slot="number-field-prefix"], [data-slot="number-field-suffix"]',
      ) ?? []),
      ...(inputRef.current ? [inputRef.current] : []),
    ],
    [],
  );
  const settleReadout = React.useCallback(() => {
    if (!limitMotion) return;
    const parts = readoutParts().filter((part) => part.style.transform);
    if (limitMotion.reduceMotion) {
      killEngineTweens(limitMotion.runtimes, ...parts);
      for (const part of parts) part.style.transform = "";
      return;
    }
    if (parts.length === 0) return;
    dispatchAnimation(
      limitMotion.engine,
      limitMotion.runtimes,
      parts.map((element) => ({ element, props: { x: 0 } })),
      { ease: "spring" },
    );
  }, [limitMotion, readoutParts]);

  const endScrub = React.useCallback(
    (cancel: boolean, target?: HTMLElement) => {
      const gesture = gestureRef.current;
      if (!gesture) return;
      if (cancel) {
        rafScrub.cancel();
      } else {
        rafScrub.flush();
      }
      gestureRef.current = null;
      setScrubbing(false);
      settleReadout();
      if (target?.hasPointerCapture?.(gesture.pointerId)) {
        target.releasePointerCapture(gesture.pointerId);
      }
      if (cancel) {
        currentRef.current = gesture.start;
        setCurrent(gesture.start);
        return;
      }
      if (!gesture.moved) {
        // A click with no drag places the caret to type an exact value.
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    },
    [rafScrub, setCurrent, setScrubbing, settleReadout],
  );

  // Escape restores the value the drag started from, wherever focus is.
  React.useEffect(() => {
    if (!scrubbing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      endScrub(true);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [endScrub, scrubbing]);

  const scrubHandlers = scrub
    ? {
        onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
          if (!interactive || event.button !== 0 || gestureRef.current) return;
          // While typing, the pointer selects text as in any input.
          if (inputRef.current && document.activeElement === inputRef.current) return;
          event.preventDefault();
          rafScrub.cancel();
          event.currentTarget.setPointerCapture?.(event.pointerId);
          gestureRef.current = {
            pointerId: event.pointerId,
            x: event.clientX,
            start: current,
            latest: current,
            travel: 0,
            accumulated: 0,
            moved: false,
            notifiedScrub: false,
            edge: null,
            over: 0,
          };
        },
        onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => {
          const gesture = gestureRef.current;
          if (!gesture || gesture.pointerId !== event.pointerId) return;
          const dx = event.clientX - gesture.x;
          gesture.x = event.clientX;
          gesture.travel += Math.abs(dx);
          gesture.accumulated += dx * (event.shiftKey ? FINE_DRAG_FACTOR : event.ctrlKey ? 10 : 1);
          if (!gesture.moved) {
            if (gesture.travel < 3) return;
            gesture.moved = true;
          }
          const steps = Math.round(gesture.accumulated / Math.max(1, scrubSensitivity));
          const next = Number(clampValue(gesture.start + steps * step, lo, hi).toFixed(decimals));
          if (limitFeedback && limitMotion) {
            const raw =
              gesture.start + (gesture.accumulated / Math.max(1, scrubSensitivity)) * step;
            const excess = raw - clampValue(raw, lo, hi);
            const edge = excess < 0 ? "min" : excess > 0 ? "max" : null;
            if (edge && edge !== gesture.edge) {
              pulseLimit({
                engine: limitMotion.engine,
                runtimes: limitMotion.runtimes,
                element: valueRef.current,
                reduceMotion: limitMotion.reduceMotion,
                edge,
                axis: "x",
              });
              onLimitHit?.(edge);
            }
            gesture.edge = edge;
            if (!limitMotion.reduceMotion) {
              const pastPx =
                (Math.abs(excess) / Math.max(step, Number.EPSILON)) * Math.max(1, scrubSensitivity);
              const over = rubberOffset(Math.sign(excess), pastPx, SCRUB_OVERSHOOT_PX);
              if (over !== gesture.over) {
                gesture.over = over;
                for (const part of readoutParts())
                  setFrame(limitMotion.engine, limitMotion.runtimes, part, { x: over });
              }
            }
          }
          gesture.latest = next;
          rafScrub(next);
          if (!event.isTrusted) rafScrub.flush();
        },
        onPointerUp: (event: React.PointerEvent<HTMLDivElement>) => {
          const gesture = gestureRef.current;
          if (!gesture || gesture.pointerId !== event.pointerId) return;
          const moved = gesture.moved;
          const start = gesture.start;
          const latest = gesture.latest;
          endScrub(false, event.currentTarget);
          if (moved && latest !== start) onValueCommit?.(latest);
        },
        onLostPointerCapture: (event: React.PointerEvent<HTMLDivElement>) => {
          if (gestureRef.current?.pointerId === event.pointerId)
            endScrub(true, event.currentTarget);
        },
        onPointerCancel: (event: React.PointerEvent<HTMLDivElement>) => {
          if (gestureRef.current?.pointerId === event.pointerId) {
            endScrub(true, event.currentTarget);
          }
        },
      }
    : undefined;

  return (
    <NumberInput
      name={baseUnit ? "" : (field?.name ?? name)}
      form={form}
      required={required}
      value={displayNumber}
      min={min === undefined ? undefined : toDisplay(min)}
      max={max === undefined ? undefined : toDisplay(max)}
      step={toDisplay(step)}
      largeStep={toDisplay(big)}
      smallStep={toDisplay(step * FINE_DRAG_FACTOR)}
      format={displayFormat}
      disabled={disabled}
      readOnly={readOnly || loading}
      onValueChange={(next) => {
        if (next === null) return;
        setCurrent(Number(clampValue(fromDisplay(next), lo, hi).toFixed(decimals)));
      }}
      onValueCommit={(next) => {
        if (next !== null && gestureRef.current === null)
          onValueCommit?.(Number(clampValue(fromDisplay(next), lo, hi).toFixed(decimals)));
      }}
      data-name={slot}
      data-appearance="input"
      data-state={loading ? "loading" : invalid ? "error" : disabled ? "disabled" : "ready"}
      className={cn(
        "grid min-w-0 gap-2",
        // Disabled dims once: here, or on a disabled Field around it. The parts stay at full strength.
        disabled && "[&>*]:[--disabled-opacity:1]",
        disabled && !field?.disabled && "opacity-(--disabled-opacity)",
      )}
    >
      <NumberInputGroup
        ref={groupRef}
        data-name="number-field"
        data-appearance="input"
        data-variant={variant}
        data-size={size}
        data-scrub={scrub || undefined}
        data-scrubbing={scrubbing || undefined}
        data-animation-engine={engine}
        {...fieldShellAttributes({
          variant: surface,
          readOnly,
          invalid: invalid || !!parseError,
          loading,
          disabled,
        })}
        className={cn(
          fieldSurfaceVariants({ variant: surface }),
          wellClassName,
          HEIGHT[size],
          // Read only is not disabled: nothing in it dims, the keys included.
          readOnly && "[--disabled-opacity:1]",
          "w-full has-[input:focus-visible]:border-[var(--fs-edge-focus,var(--field-edge-focus))] has-[input:focus-visible]:outline-(length:--focus-ring-width) has-[input:focus-visible]:outline-offset-(--focus-ring-offset) has-[input:focus-visible]:outline-focus-ring has-[input:focus-visible]:outline-solid",
          scrubbing && "border-[var(--fs-edge-focus,var(--field-edge-focus))]",
          className,
        )}
        style={withMotionStyle(motionStyle, undefined)}
      >
        <NumberInputDecrement
          data-name="number-field-decrement"
          data-field-key=""
          aria-label={ui(decrementAriaLabel)}
          className={keyClassName}
        >
          <AppIcon name="minus" className="size-4" />
        </NumberInputDecrement>

        <div
          ref={valueRef}
          data-slot="number-field-value"
          data-scrubbing={scrubbing || undefined}
          {...scrubHandlers}
          title={ui(scrub ? "Drag to scrub · Shift fine · Ctrl coarse" : undefined)}
          className={cn(
            "group/value relative isolate flex min-w-0 flex-1 items-center justify-center gap-1 overflow-hidden px-2 font-mono tabular-nums has-[[data-slot=number-field-meter]:not([data-filled])]:pb-2",
            scrub && interactive && "cursor-ew-resize touch-none has-[input:focus]:cursor-text",
          )}
        >
          {scrub && interactive && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute start-1 top-1/2 h-3 w-px -translate-y-1/2 bg-foreground/25 opacity-0 transition-opacity duration-(--motion-duration-fast) ease-(--motion-ease-out) group-hover/value:opacity-100 group-data-scrubbing/value:opacity-0 motion-reduce:transition-none"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute end-1 top-1/2 h-3 w-px -translate-y-1/2 bg-foreground/25 opacity-0 transition-opacity duration-(--motion-duration-fast) ease-(--motion-ease-out) group-hover/value:opacity-100 group-data-scrubbing/value:opacity-0 motion-reduce:transition-none"
              />
            </>
          )}
          {loading ? (
            // Busy: the value stays readable and the family's LED lights at its end.
            <SelectionFeedback
              active
              animationEngine={ledEngine}
              motion={ledMotion}
              className="pointer-events-none absolute end-1 top-1/2 z-(--layer-raised) block size-2 -translate-y-1/2 rounded-full bg-signal shadow-[0_0_8px_var(--signal-glow)]"
            />
          ) : null}
          {(prefix !== null && prefix !== undefined) && (
            <span
              data-slot="number-field-prefix"
              className="shrink-0 text-xs text-muted-foreground select-none"
            >
              {prefix}
            </span>
          )}
          <NumberInputControl
            {...fieldAttrs}
            {...inputProps}
            ref={inputRef}
            inputMode={
              inputProps.inputMode ?? (expression ? "text" : decimals > 0 ? "decimal" : undefined)
            }
            id={id}
            data-name="number-field-input"
            data-field-control=""
            aria-invalid={invalid || !!parseError || undefined}
            aria-describedby={
              [describedBy, parseError && parseErrorId, scrub && hintId]
                .filter(Boolean)
                .join(" ") || undefined
            }
            aria-busy={loading || undefined}
            onKeyDownCapture={(event) => {
              onKeyDownCapture?.(event);
              if (
                customEntry ||
                !interactive ||
                (event.key !== "PageUp" && event.key !== "PageDown")
              )
                return;
              onKeyDown?.(event);
              if (event.defaultPrevented) {
                event.stopPropagation();
                return;
              }
              // Page steps commit immediately, rather than waiting for the SDK keyup.
              event.preventDefault();
              event.stopPropagation();
              settle(current + (event.key === "PageUp" ? big : -big));
            }}
            onKeyDown={onKeyDown}
            render={
              customEntry
                ? (partProps) => (
                    <input
                      {...partProps}
                      // Keep the text draft outside the SDK numeric normalization.
                      ref={inputRef}
                      role="spinbutton"
                      aria-valuenow={displayNumber}
                      aria-valuemin={
                        min === undefined
                          ? undefined
                          : baseUnit && shownUnit
                            ? convertNumberUnit(min, baseUnit, shownUnit, unitReference)
                            : min
                      }
                      aria-valuemax={
                        max === undefined
                          ? undefined
                          : baseUnit && shownUnit
                            ? convertNumberUnit(max, baseUnit, shownUnit, unitReference)
                            : max
                      }
                      aria-valuetext={ui(shownUnit ? `${displayNumber} ${shownUnit}` : undefined)}
                      value={
                        draft ??
                        (entryFocused
                          ? String(Number(displayNumber.toPrecision(12)))
                          : formatOptions
                            ? new Intl.NumberFormat(
                                inputProps.lang || undefined,
                                formatOptions,
                              ).format(displayNumber)
                            : String(Number(displayNumber.toPrecision(12))))
                      }
                      defaultValue={undefined}
                      onInput={inputProps.onInput}
                      onChange={(event) => {
                        setText(event.currentTarget.value);
                      }}
                      onFocus={(event) => {
                        inputProps.onFocus?.(event);
                        setEntryFocused(true);
                      }}
                      onBlur={(event) => {
                        inputProps.onBlur?.(event);
                        setEntryFocused(false);
                        if (!event.defaultPrevented && interactive) commitText();
                      }}
                      onKeyDown={(event) => {
                        onKeyDown?.(event);
                        if (event.defaultPrevented || !interactive || event.nativeEvent.isComposing)
                          return;
                        if (event.key === "Enter") {
                          event.preventDefault();
                          commitText();
                        } else if (event.key === "Escape") {
                          event.preventDefault();
                          event.stopPropagation();
                          setText(null);
                        } else if (
                          ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(
                            event.key,
                          )
                        ) {
                          if (event.key === "Home" || event.key === "End") {
                            if (draftRef.current !== null) return;
                            const target = event.key === "Home" ? min : max;
                            if (target === undefined) return;
                            event.preventDefault();
                            setText(null);
                            settle(target);
                          } else {
                            event.preventDefault();
                            const amount =
                              event.key.startsWith("Page") || event.shiftKey
                                ? big
                                : event.ctrlKey
                                  ? step * FINE_DRAG_FACTOR
                                  : step;
                            setText(null);
                            settle(
                              current +
                                (event.key === "ArrowUp" || event.key === "PageUp"
                                  ? amount
                                  : -amount),
                            );
                          }
                        }
                      }}
                    />
                  )
                : undefined
            }
            className={cn(
              "relative z-(--layer-raised) [field-sizing:content] max-w-full min-w-[2ch] bg-transparent text-center text-ui font-normal text-foreground tabular-nums outline-none selection:bg-signal/30 selection:text-foreground placeholder:text-muted-foreground",
              scrub && interactive && "cursor-ew-resize focus:cursor-text",
              scrubbing && "text-signal",
            )}
          />
          {(suffix !== null && suffix !== undefined) && (
            <span
              data-slot="number-field-suffix"
              className="shrink-0 text-xs text-muted-foreground select-none"
            >
              {suffix}
            </span>
          )}
          {readoutChildren}
        </div>
        {shownUnit &&
          (allowedUnits.length > 1 ? (
            <Select
              animationEngine={engine}
              motion={ledMotion}
              value={shownUnit}
              disabled={disabled || loading || readOnly}
              onValueChange={(next) => {
                if (next && commitText()) setChosenUnit(next);
              }}
            >
              <SelectTrigger
                appearance="compact"
                aria-label={phrase("Unit")}
                className="w-fit min-w-0 shrink-0"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {allowedUnits.map((u) => (
                  <SelectItem key={u} value={u}>
                    {u}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <span
              data-slot="number-field-unit"
              className="self-center text-xs text-muted-foreground"
            >
              {shownUnit}
            </span>
          ))}

        <NumberInputIncrement
          data-field-key=""
          data-name="number-field-increment"
          aria-label={ui(incrementAriaLabel)}
          className={keyClassName}
        >
          <AppIcon name="plus" className="size-4" />
        </NumberInputIncrement>
      </NumberInputGroup>
      {baseUnit && (field?.name ?? name) && (
        <input
          type="hidden"
          name={field?.name ?? name}
          form={form}
          disabled={disabled || loading || field?.disabled}
          value={current}
        />
      )}
      {scrub && (
        <span id={hintId} className="sr-only">
          {phrase("Drag to scrub. Shift is fine; Ctrl is coarse.")}
        </span>
      )}
      {parseError && (
        <ErrorMessage id={parseErrorId} data-slot="number-field-expression-error">
          {ui(parseError)}
        </ErrorMessage>
      )}
      {after}
    </NumberInput>
  );
}

function useMeterMotion(animationEngine?: AnimationEngine, motion?: MotionPreference) {
  const {
    effectiveAnimationEngine,
    reduceMotion,
    motion: timing,
    motionStyle,
  } = useAnimationEngine(animationEngine, { motion });
  const runtimes = useEngineRuntimes(effectiveAnimationEngine, timing);
  return {
    motionStyle,
    meterMotion: { engine: effectiveAnimationEngine, runtimes, reduceMotion } as MeterMotion,
  };
}

function InputNumberField({
  meter,
  bipolar = false,
  error,
  range: _range,
  ...props
}: NumberFieldInputProps) {
  const errorId = React.useId();
  const { min, max, scrub = false, loading = false } = props;
  const { motionStyle, meterMotion } = useMeterMotion(props.animationEngine, props.motion);
  const [scrubbing, setScrubbing] = React.useState(false);
  const bounded =
    min !== undefined && max !== undefined && Number.isFinite(min) && Number.isFinite(max);
  const kind =
    bounded && max > min
      ? (meter ?? (scrub || props.variant === "slider" ? "fill" : "none"))
      : "none";
  const [shown, setShown, setShownImmediately] = useControllableStateWithImmediateChange({
    prop: props.value,
    defaultProp: clampValue(props.defaultValue ?? 0, min ?? -Infinity, max ?? Infinity),
    onChange: props.onValueChange,
    caller: "NumberField",
  });
  const ratio = kind === "none" ? 0 : valueToRatio(shown, min!, max!);
  const origin = bipolar ? 0.5 : 0;
  const describedBy = [props["aria-describedby"], error ? errorId : undefined]
    .filter(Boolean)
    .join(" ");

  // Busy with a value: the value stays and an LED lights. The skeleton is only for no value yet.
  const awaitingValue = loading && props.value === undefined && props.defaultValue === undefined;
  return (
    <SkeletonBoundary
      name="number-field"
      loading={awaitingValue}
      label={phrase("Loading number field")}
      animationEngine={props.animationEngine}
      motion={props.motion}
    >
      <NumberWell
        {...props}
        value={shown}
        onValueChange={
          props.expression || props.unit || props.units?.length ? setShownImmediately : setShown
        }
        slot="number-field-root"
        engine={meterMotion.engine}
        limitMotion={meterMotion}
        motionStyle={motionStyle}
        invalid={Boolean(error)}
        aria-describedby={describedBy}
        onScrubbingChange={setScrubbing}
        readoutChildren={
          kind === "none" ? null : (
            <NumberMeter
              kind={kind}
              start={Math.min(origin, ratio)}
              end={Math.max(origin, ratio)}
              markEnd={ratio}
              origin={bipolar ? 0.5 : undefined}
              instant={scrubbing}
              active={scrubbing}
              motion={meterMotion}
              filledWell={props.variant === "slider" && kind === "fill"}
              className={cn(
                props.variant === "slider" && kind === "fill"
                  ? "absolute inset-0 z-(--layer-below) h-full"
                  : "absolute inset-x-2 bottom-0.5",
                loading && "opacity-60",
              )}
            />
          )
        }
        after={
          error ? (
            <ErrorMessage id={errorId} data-slot="number-field-error">
              {ui(error)}
            </ErrorMessage>
          ) : null
        }
      />
    </SkeletonBoundary>
  );
}

function RangeNumberField({
  range: _range,
  value,
  defaultValue,
  onValueChange,
  onValueCommit,
  startLabel = "Minimum",
  endLabel = "Maximum",
  meter,
  error,
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
  id,
  name,
  form,
  required,
  ...props
}: NumberFieldRangeProps) {
  const errorId = React.useId();
  const { min, max, scrub = false, loading = false, disabled = false } = props;
  const lo = min ?? -Infinity;
  const hi = max ?? Infinity;
  const { motionStyle, meterMotion } = useMeterMotion(props.animationEngine, props.motion);
  const [scrubbing, setScrubbing] = React.useState(false);
  const order = (pair: NumberRangeValue): NumberRangeValue => {
    const start = clampValue(pair.start, lo, hi);
    return { start, end: clampValue(pair.end, start, hi) };
  };
  const initialPair = order(
    defaultValue ?? { start: Number.isFinite(lo) ? lo : 0, end: Number.isFinite(hi) ? hi : 0 },
  );
  const [pair, setPair, setPairImmediately] =
    useControllableStateWithImmediateChange<NumberRangeValue>({
      prop: value === undefined ? undefined : order(value),
      defaultProp: initialPair,
      onChange: onValueChange,
      caller: "NumberField",
    });
  const bounded = Number.isFinite(lo) && Number.isFinite(hi) && hi > lo;
  const kind = bounded ? (meter ?? (scrub ? "fill" : "none")) : "none";
  const startRatio = kind === "none" ? 0 : valueToRatio(pair.start, lo, hi);
  const endRatio = kind === "none" ? 0 : valueToRatio(pair.end, lo, hi);
  const fieldDisabled = useFieldInteraction().disabled;
  const describedBy = [ariaDescribedBy, error ? errorId : undefined].filter(Boolean).join(" ");
  const shared = {
    ...props,
    engine: meterMotion.engine,
    motionStyle,
    invalid: Boolean(error),
    "aria-describedby": describedBy,
    onScrubbingChange: setScrubbing,
    form,
    required,
  };

  // Busy with a value: the values stay and each LED lights. The skeleton is only for no value yet.
  const awaitingValue = loading && value === undefined && defaultValue === undefined;
  const rangeRef = React.useRef<HTMLDivElement>(null);
  useFormReset(rangeRef, () => setPairImmediately(initialPair));
  return (
    <SkeletonBoundary
      name="number-field"
      loading={awaitingValue}
      label={phrase("Loading number field")}
      animationEngine={props.animationEngine}
      motion={props.motion}
    >
      <div
        ref={rangeRef}
        id={id}
        role="group"
        aria-label={ui(ariaLabel)}
        aria-labelledby={ariaLabelledBy}
        data-slot="number-field-root"
        data-appearance="range"
        data-state={loading ? "loading" : error ? "error" : disabled ? "disabled" : "ready"}
        className="grid min-w-0 gap-2"
      >
        <div
          data-slot="number-field-range"
          className={cn(
            "grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2",
            className,
          )}
        >
          {/* The start cannot pass the end, nor the end the start: each well's limit is the other. */}
          <NumberWell
            {...shared}
            slot="number-field-range-start"
            aria-label={ui(startLabel)}
            name={name ? `${name}-start` : undefined}
            min={min}
            max={pair.end}
            value={pair.start}
            onValueChange={(start) =>
              (props.expression || props.unit || props.units?.length
                ? setPairImmediately
                : setPair)({ start, end: pair.end })
            }
            onValueCommit={(start) => onValueCommit?.({ start, end: pair.end })}
          />
          <span
            aria-hidden="true"
            data-slot="number-field-range-separator"
            className="h-px w-2.5 bg-foreground/25"
          />
          <NumberWell
            {...shared}
            slot="number-field-range-end"
            aria-label={ui(endLabel)}
            name={name ? `${name}-end` : undefined}
            min={pair.start}
            max={max}
            value={pair.end}
            onValueChange={(end) =>
              (props.expression || props.unit || props.units?.length
                ? setPairImmediately
                : setPair)({ start: pair.start, end })
            }
            onValueCommit={(end) => onValueCommit?.({ start: pair.start, end })}
          />
        </div>
        {kind === "none" ? null : (
          <NumberMeter
            kind={kind}
            start={startRatio}
            end={endRatio}
            markStart={startRatio}
            markEnd={endRatio}
            instant={scrubbing}
            active={scrubbing}
            motion={meterMotion}
            className={cn(
              "mx-2 my-1",
              // Outside the wells, so their dim does not reach it.
              disabled && !fieldDisabled && "opacity-(--disabled-opacity)",
              loading && "opacity-60",
            )}
          />
        )}
        {error ? (
          <ErrorMessage id={errorId} data-slot="number-field-error">
            {ui(error)}
          </ErrorMessage>
        ) : null}
      </div>
    </SkeletonBoundary>
  );
}

/** Row height at default density, 4 px under the control height; the measured row wins. */
const STEPPER_ROW = { sm: 32, md: 36, lg: 40 } as const satisfies Record<NumberFieldSize, number>;
/** Rows, keys and the readout follow the Density token through the control heights. */
const STEPPER_ROW_CLASS = {
  sm: "h-[calc(var(--control-height-sm)-0.25rem)]",
  md: "h-[calc(var(--control-height)-0.25rem)]",
  lg: "h-[calc(var(--control-height-lg)-0.25rem)]",
} as const satisfies Record<NumberFieldSize, string>;
const STEPPER_WIDTH_CLASS = {
  sm: "w-(--stepper-sm)",
  md: "w-(--stepper-md)",
  lg: "w-(--stepper-lg)",
} as const satisfies Record<NumberFieldSize, string>;

/** The stepper's own names for the shared field surfaces. */
const stepperSurface: Record<NumberFieldStepperVariant, FieldSurface> = {
  default: "default",
  quiet: "ghost",
  outlined: "outline",
};

function StepperNumberField({
  appearance: _appearance,
  animationEngine,
  motion,
  variant = "default",
  surface: surfaceProp,
  value,
  defaultValue,
  min = 0,
  max = 99,
  step = 1,
  onValueChange,
  onValueCommit,
  disabled: disabledProp = false,
  readOnly = false,
  loading = false,
  error,
  size = "md",
  decrementAriaLabel = "Decrease quantity",
  incrementAriaLabel = "Increase quantity",
  slotProps,
  className,
  style,
  "aria-label": ariaLabel = "Quantity",
  "aria-describedby": inputAriaDescribedBy,
  onBlur: onInputBlur,
  onFocus: onInputFocus,
  onInvalid: onInputInvalid,
  onKeyDown: onInputKeyDown,
  ...inputProps
}: NumberFieldStepperProps) {
  const field = useFieldControl();
  const fieldAttrs = useFieldInteractionAttributes();
  const disabled = disabledProp || !!field?.disabled;
  const valueRef = React.useRef<HTMLDivElement>(null);
  const shellRef = React.useRef<HTMLDivElement>(null);
  useFieldKeyMotion(shellRef, { animationEngine, motion });
  const initialValue = clampValue(defaultValue ?? 1, min, max);
  useFormReset(valueRef, () => {
    setDraft(null);
    setCurrentValue(initialValue);
  });
  // The measured row, so the roll stays exact when Density changes the control height.
  const [row, setRow] = React.useState<number>(STEPPER_ROW[size]);
  React.useLayoutEffect(() => {
    const box = valueRef.current;
    if (!box) return;
    const measure = () => {
      if (box.offsetHeight > 0) setRow(box.offsetHeight);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [size]);
  const [currentValue, setCurrentValue, setCurrentValueImmediately] =
    useControllableStateWithImmediateChange({
      prop: value === undefined ? undefined : clampValue(value, min, max),
      defaultProp: initialValue,
      onChange: onValueChange,
      caller: "NumberField",
    });
  const [flashInvalid, setFlashInvalid] = React.useState(false);
  const {
    effectiveAnimationEngine,
    reduceMotion,
    motion: timing,
    motionStyle,
  } = useAnimationEngine(animationEngine, { motion });
  const runtimes = useEngineRuntimes(effectiveAnimationEngine, timing);
  const trackRef = React.useRef<HTMLDivElement>(null);
  const trackReadyRef = React.useRef(false);
  const invalidTimerRef = React.useRef<number | null>(null);
  const errorId = React.useId();
  const { onClick: onDecrementClick, ...decrementProps } = slotProps?.decrement ?? {};
  const { onClick: onIncrementClick, ...incrementProps } = slotProps?.increment ?? {};
  const interactive = !disabled && !loading && !readOnly;
  const canDecrement = interactive && currentValue - step >= min;
  const canIncrement = interactive && currentValue + step <= max;
  const trackNumbers = React.useMemo(
    () => Array.from({ length: Math.max(0, Math.floor(max - min)) + 1 }, (_, index) => min + index),
    [max, min],
  );
  const y = (min - currentValue) * row;

  // The digits roll on the shared spring through the selected engine.
  React.useLayoutEffect(() => {
    const element = trackRef.current;
    if (!element) return;
    const instant = !trackReadyRef.current || reduceMotion;
    moveTo({ engine: effectiveAnimationEngine, runtimes }, element, { y }, instant);
    trackReadyRef.current = true;
  }, [effectiveAnimationEngine, reduceMotion, runtimes, y]);

  React.useEffect(() => {
    const element = trackRef.current;
    return () => {
      killEngineTweens(runtimes, element);
      if (invalidTimerRef.current !== null) window.clearTimeout(invalidTimerRef.current);
    };
  }, [runtimes]);

  const markInvalid = React.useCallback(() => {
    setFlashInvalid(true);
    if (invalidTimerRef.current !== null) window.clearTimeout(invalidTimerRef.current);
    invalidTimerRef.current = window.setTimeout(() => {
      invalidTimerRef.current = null;
      setFlashInvalid(false);
    }, 520);
  }, []);

  // Text on its way to a value ("2" of "25" when min is 10) stays as typed; leaving the field clamps it.
  const [draft, setDraft] = React.useState<string | null>(null);
  React.useLayoutEffect(() => setDraft(null), [currentValue]);

  const commit = (next: number) => {
    const normalized = clampValue(next, min, max);
    setDraft(null);
    // The change is reported before the commit, also when uncontrolled.
    setCurrentValueImmediately(normalized);
    onValueCommit?.(normalized);
  };

  const invalid =
    flashInvalid ||
    Boolean(error) ||
    !!(field?.props({}) as React.AriaAttributes | undefined)?.["aria-invalid"];

  const awaitingValue = loading && value === undefined && defaultValue === undefined;
  const stepper = (
    <div
      className={cn(
        "inline-flex flex-col gap-2",
        disabled && "[&>*]:[--disabled-opacity:1]",
        disabled && !field?.disabled && "opacity-(--disabled-opacity)",
      )}
      data-slot="number-field-root"
      data-variant={variant}
      data-state={loading ? "loading" : error ? "error" : disabled ? "disabled" : "ready"}
      aria-busy={loading || undefined}
    >
      <div
        ref={shellRef}
        data-slot="number-field"
        data-appearance="stepper"
        data-animation-engine={effectiveAnimationEngine}
        {...fieldShellAttributes({
          variant: surfaceProp ?? stepperSurface[variant],
          readOnly,
          invalid,
          loading,
          disabled,
        })}
        data-size={size}
        data-variant={variant}
        className={cn(
          fieldSurfaceVariants({ variant: surfaceProp ?? stepperSurface[variant] }),
          "inline-flex items-center gap-1 p-1 has-[input:focus-visible]:border-[var(--fs-edge-focus,var(--field-edge-focus))] has-[input:focus-visible]:outline-(length:--focus-ring-width) has-[input:focus-visible]:outline-offset-(--focus-ring-offset) has-[input:focus-visible]:outline-focus-ring has-[input:focus-visible]:outline-solid",
          readOnly && "[--disabled-opacity:1]",
          className,
        )}
        style={withMotionStyle(motionStyle, style)}
      >
        <button
          {...decrementProps}
          type="button"
          tabIndex={-1}
          disabled={!canDecrement}
          aria-label={ui(decrementAriaLabel)}
          data-slot="number-field-decrement"
          data-field-key=""
          className={cn(keyClassName, STEPPER_ROW_CLASS[size], slotProps?.decrement?.className)}
          style={slotProps?.decrement?.style}
          onClick={(event) => {
            onDecrementClick?.(event);
            if (event.defaultPrevented) return;
            if (canDecrement) commit(currentValue - step);
            else markInvalid();
          }}
        >
          <AppIcon name="minus" className="size-4" />
        </button>

        <div
          {...slotProps?.value}
          ref={valueRef}
          data-slot="number-field-value"
          className={cn(
            "relative overflow-hidden rounded-md",
            STEPPER_ROW_CLASS[size],
            STEPPER_WIDTH_CLASS[size],
            variant !== "default" && "border border-control-edge bg-well shadow-(--well-shadow)",
            slotProps?.value?.className,
          )}
          style={slotProps?.value?.style}
        >
          <FieldControl
            {...fieldAttrs}
            {...inputProps}
            type="number"
            min={min}
            max={max}
            step={step}
            value={draft ?? currentValue}
            disabled={disabled}
            readOnly={readOnly || loading}
            data-name="number-field-input"
            data-field-control=""
            aria-label={ui(ariaLabel)}
            aria-invalid={invalid || undefined}
            aria-describedby={
              [inputAriaDescribedBy, error ? errorId : undefined].filter(Boolean).join(" ") ||
              undefined
            }
            className="absolute inset-0 z-(--layer-raised) size-full appearance-none bg-transparent text-center font-mono text-sm font-normal text-transparent tabular-nums outline-none [-moz-appearance:textfield] focus:bg-well focus:text-foreground [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            onChange={(event) => {
              const { value: text, valueAsNumber: next } = event.currentTarget;
              const valid = next >= min && next <= max;
              setDraft(valid ? null : text);
              if (valid) setCurrentValue(next);
            }}
            onKeyDown={(event) => {
              onInputKeyDown?.(event);
              if (event.defaultPrevented || !interactive) return;
              const jump: Record<string, number> = {
                PageUp: currentValue + step * 10,
                PageDown: currentValue - step * 10,
                Home: min,
                End: max,
              };
              if (event.key in jump) {
                event.preventDefault();
                commit(jump[event.key]!);
              }
            }}
            onFocus={(event) => {
              setFlashInvalid(false);
              onInputFocus?.(event);
            }}
            onBlur={(event) => {
              const typed = draft === null ? NaN : Number.parseFloat(draft);
              commit(Number.isFinite(typed) ? typed : currentValue);
              onInputBlur?.(event);
            }}
            onInvalid={(event) => {
              onInputInvalid?.(event);
              if (!event.defaultPrevented) markInvalid();
            }}
          />
          {loading && !awaitingValue ? (
            <SelectionFeedback
              active
              animationEngine={animationEngine}
              motion={motion}
              className="pointer-events-none absolute end-1 top-1 z-(--layer-raised) block size-2 rounded-full bg-signal shadow-[0_0_8px_var(--signal-glow)]"
            />
          ) : null}
          <div
            {...slotProps?.track}
            ref={trackRef}
            aria-hidden="true"
            data-skeleton-capture-ignore=""
            data-slot="number-field-track"
            className={cn(
              "pointer-events-none absolute inset-x-0 top-0 text-center font-mono text-sm font-normal text-foreground tabular-nums",
              slotProps?.track?.className,
            )}
            style={slotProps?.track?.style}
          >
            {trackNumbers.map((number) => (
              <div
                key={number}
                className={number === currentValue ? undefined : "text-muted-foreground"}
                style={{ height: row, lineHeight: `${row}px` }}
              >
                {number}
              </div>
            ))}
          </div>
        </div>

        <button
          {...incrementProps}
          type="button"
          tabIndex={-1}
          disabled={!canIncrement}
          aria-label={ui(incrementAriaLabel)}
          data-slot="number-field-increment"
          data-field-key=""
          className={cn(keyClassName, STEPPER_ROW_CLASS[size], slotProps?.increment?.className)}
          style={slotProps?.increment?.style}
          onClick={(event) => {
            onIncrementClick?.(event);
            if (event.defaultPrevented) return;
            if (canIncrement) commit(currentValue + step);
            else markInvalid();
          }}
        >
          <AppIcon name="plus" className="size-4" />
        </button>
      </div>
      {error ? (
        <ErrorMessage
          {...slotProps?.error}
          id={errorId}
          data-slot="number-field-error"
          className={slotProps?.error?.className}
        >
          {ui(error)}
        </ErrorMessage>
      ) : null}
    </div>
  );
  return (
    <SkeletonBoundary
      name="number-field"
      loading={awaitingValue}
      label={phrase("Loading number field")}
      animationEngine={animationEngine}
      motion={motion}
    >
      {stepper}
    </SkeletonBoundary>
  );
}
