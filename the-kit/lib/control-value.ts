import * as React from "react";

import { useControllableStateWithImmediateChange } from "@/the-kit/hooks/use-controllable-state";

/** Pointer travel, in pixels, that covers the full range during a relative drag. */
export const DEFAULT_DRAG_TRAVEL = 180;
/** Drag multiplier while Shift is held. */
export const FINE_DRAG_FACTOR = 0.1;
/** Default magnetic pull zone around a detent, in pixels on each side. */
export const DEFAULT_DETENT_STRENGTH = 8;

export type ControlOrientation = "horizontal" | "vertical";

export type ValueDetent = number | { value: number; strength?: number; label?: string };

export type NormalizedDetent = {
  value: number;
  strength: number;
  label?: string;
};

export type ValueModulation = {
  min: number;
  max: number;
  /** Live modulated value (display-only marker). */
  value?: number;
  /** Semantic token or preset name (`signal`, `info`, `warning`, `destructive`, `muted`, or `var(--...)`). Default: `signal`. */
  tone?: string;
};

export type ValuePickup = "jump" | "relative" | "catch";

export type ValueReturnTarget = number | "origin";

/** Maps a value to its place on the travel (a ratio from 0 to 1) and back. */
export type TaperFunctions = {
  toRatio: (value: number, min: number, max: number) => number;
  fromRatio: (ratio: number, min: number, max: number) => number;
};

/**
 * How travel maps to value. `linear` spreads the range evenly. `log` gives each decade the same
 * travel, for frequency and time; it needs `min > 0`. `{ exponent }` bends the travel: above 1 it
 * gives the low end more room (a volume taper), below 1 the high end. `{ center }` puts that value
 * at the middle of the travel and spreads each side evenly, as a DJ EQ prints 0 dB at the top of a
 * −26…+6 range. A `TaperFunctions` pair sets any other curve.
 */
export type ValueTaper =
  | "linear"
  | "log"
  | { exponent: number }
  | { center: number }
  | TaperFunctions;

export function clampValue(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function taperFunctions(taper: ValueTaper | undefined): TaperFunctions | null {
  if (!taper || taper === "linear") return null;
  if (taper === "log") {
    return {
      toRatio: (value, min, max) => {
        if (!(min > 0)) throw new RangeError("A log taper needs min > 0.");
        return Math.log(value / min) / Math.log(max / min);
      },
      fromRatio: (ratio, min, max) => {
        if (!(min > 0)) throw new RangeError("A log taper needs min > 0.");
        return min * (max / min) ** ratio;
      },
    };
  }
  if ("exponent" in taper) {
    const exponent = taper.exponent;
    if (!(exponent > 0)) throw new RangeError("A taper exponent must be greater than 0.");
    return {
      toRatio: (value, min, max) => ((value - min) / (max - min)) ** (1 / exponent),
      fromRatio: (ratio, min, max) => min + ratio ** exponent * (max - min),
    };
  }
  if ("center" in taper) {
    const center = taper.center;
    return {
      toRatio: (value, min, max) => {
        const mid = clampValue(center, min, max);
        if (value <= mid) return mid > min ? ((value - min) / (mid - min)) * 0.5 : 0.5;
        return max > mid ? 0.5 + ((value - mid) / (max - mid)) * 0.5 : 0.5;
      },
      fromRatio: (ratio, min, max) => {
        const mid = clampValue(center, min, max);
        return ratio <= 0.5
          ? min + (ratio / 0.5) * (mid - min)
          : mid + ((ratio - 0.5) / 0.5) * (max - mid);
      },
    };
  }
  return taper;
}

/** Snaps to a step grid anchored at `min`. The range ends stay reachable when the span is not a step multiple. */
export function snapValue(value: number, min: number, max: number, step: number) {
  const bounded = clampValue(value, min, max);
  if (bounded === min || bounded === max || !(step > 0)) return bounded;
  const snapped = min + Math.round((bounded - min) / step) * step;
  return Number(clampValue(snapped, min, max).toPrecision(12));
}

/** Folds a value into `[min, max)`, so travel past either end continues from the other. */
export function wrapValue(value: number, min: number, max: number) {
  const span = max - min;
  if (!(span > 0)) return min;
  return Number((min + ((((value - min) % span) + span) % span)).toPrecision(12));
}

export function valueToRatio(value: number, min: number, max: number, taper?: ValueTaper) {
  if (!(max > min)) return 0;
  const bounded = clampValue(value, min, max);
  const curve = taperFunctions(taper);
  return clampValue(curve ? curve.toRatio(bounded, min, max) : (bounded - min) / (max - min), 0, 1);
}

export function ratioToValue(
  ratio: number,
  min: number,
  max: number,
  step: number,
  taper?: ValueTaper,
) {
  const bounded = clampValue(ratio, 0, 1);
  const curve = taperFunctions(taper);
  const raw = curve ? curve.fromRatio(bounded, min, max) : min + bounded * (max - min);
  return snapValue(raw, min, max, step);
}

function decimalPlaces(value: number) {
  const [mantissa = "", exponent = "0"] = String(value).toLowerCase().split("e");
  return Math.max(0, (mantissa.split(".")[1]?.length ?? 0) - Number(exponent));
}

/** Decimal places implied by a step, for default value text. */
export function stepDecimals(step: number) {
  return Math.min(decimalPlaces(step), 8);
}

/**
 * The default value text of a stepped control. The grid runs from `min` in steps of `step`, so a
 * `min` of 0.5 with a step of 1 holds 1.5: the decimals come from both.
 */
export function formatSteppedValue(
  value: number,
  step: number,
  quantize: readonly number[],
  min = 0,
) {
  const text = value.toFixed(Math.max(stepDecimals(step), stepDecimals(min)));
  return quantize.length && Number(text) !== value ? String(value) : text;
}

/** Keep the native range's numeric value in sync when a quantized stop is off the step grid. */
export function nativeQuantizeStep(step: number, min: number, stops: readonly number[]) {
  if (stops.every((stop) => Number.isInteger(Number(((stop - min) / step).toPrecision(15))))) {
    return step;
  }
  const precision = stops.reduce(
    (digits, stop) => Math.max(digits, decimalPlaces(stop)),
    Math.max(decimalPlaces(min), decimalPlaces(step)),
  );
  return 10 ** -Math.min(precision, 100);
}

/** Normalizes detent entries into sorted, deduplicated entries within `[min, max]`. */
export function normalizeDetents(
  detents: readonly ValueDetent[] | undefined,
  min: number,
  max: number,
): NormalizedDetent[] {
  if (!detents || detents.length === 0) return [];
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  const byValue = new Map<number, NormalizedDetent>();
  for (const item of detents) {
    const rawValue = typeof item === "number" ? item : item.value;
    if (!Number.isFinite(rawValue) || rawValue < lo || rawValue > hi) continue;
    const rawStrength = typeof item === "number" ? undefined : item.strength;
    const strength =
      rawStrength !== undefined && Number.isFinite(rawStrength) && rawStrength >= 0
        ? rawStrength
        : DEFAULT_DETENT_STRENGTH;
    const label = typeof item === "number" ? undefined : item.label;
    const prev = byValue.get(rawValue);
    if (!prev) {
      byValue.set(rawValue, {
        value: rawValue,
        strength,
        ...(label !== undefined ? { label } : {}),
      });
    } else {
      byValue.set(rawValue, {
        value: rawValue,
        strength: Math.max(prev.strength, strength),
        ...(label !== undefined || prev.label !== undefined ? { label: label ?? prev.label } : {}),
      });
    }
  }
  return [...byValue.values()].sort((a, b) => a.value - b.value);
}

/** Normalizes a `quantize` list into unique sorted finite numbers within `[min, max]`. */
export function normalizeQuantize(
  quantize: readonly number[] | undefined,
  min?: number,
  max?: number,
): number[] {
  if (!quantize || quantize.length === 0) return [];
  const finite = quantize.filter(Number.isFinite);
  if (finite.length === 0) return [];
  if (min !== undefined && max !== undefined) {
    const lo = Math.min(min, max);
    const hi = Math.max(min, max);
    const inRange = finite.filter((v) => v >= lo && v <= hi);
    const source = inRange.length > 0 ? inRange : finite.map((v) => clampValue(v, lo, hi));
    return [...new Set(source)].sort((a, b) => a - b);
  }
  return [...new Set(finite)].sort((a, b) => a - b);
}

/** Snaps `value` to the closest entry in `quantize`. */
export function quantizeValue(
  value: number,
  quantize: readonly number[],
  min?: number,
  max?: number,
): number {
  const list = normalizeQuantize(quantize, min, max);
  if (list.length === 0) {
    return min !== undefined && max !== undefined
      ? clampValue(value, Math.min(min, max), Math.max(min, max))
      : value;
  }
  let best = list[0]!;
  let bestDist = Math.abs(value - best);
  for (let i = 1; i < list.length; i += 1) {
    const candidate = list[i]!;
    const dist = Math.abs(value - candidate);
    if (dist < bestDist) {
      best = candidate;
      bestDist = dist;
    }
  }
  return best;
}

/** Steps by `delta` entries through a `quantize` list, clamping or wrapping at the ends. */
export function stepQuantized(
  current: number,
  delta: number,
  quantize: readonly number[],
  options?: { wrap?: boolean; min?: number; max?: number },
): number {
  const list = normalizeQuantize(quantize, options?.min, options?.max);
  if (list.length === 0) return current;
  let index = 0;
  let bestDist = Math.abs(current - list[0]!);
  for (let i = 1; i < list.length; i += 1) {
    const dist = Math.abs(current - list[i]!);
    if (dist < bestDist) {
      index = i;
      bestDist = dist;
    }
  }
  const rawIndex = index + delta;
  const resolvedIndex = options?.wrap
    ? ((rawIndex % list.length) + list.length) % list.length
    : clampValue(rawIndex, 0, list.length - 1);
  return list[resolvedIndex]!;
}

/** Resolves the fill origin value: explicit `origin` wins over `bipolar` midpoint, then `min`. */
export function resolveOrigin(
  origin: number | undefined,
  min: number,
  max: number,
  bipolar = false,
): number {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  if (origin !== undefined && Number.isFinite(origin)) return clampValue(origin, lo, hi);
  if (bipolar) return (lo + hi) / 2;
  return lo;
}

/** Resolves the spring-return target value on pointer release, or `null` when disabled. */
export function resolveReturnTarget(
  returnTo: ValueReturnTarget | undefined,
  min: number,
  max: number,
  origin?: number,
  quantize?: readonly number[],
): number | null {
  if (returnTo === undefined) return null;
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  const resolvedOrigin = resolveOrigin(origin, lo, hi);
  const raw =
    returnTo === "origin"
      ? resolvedOrigin
      : Number.isFinite(returnTo)
        ? clampValue(returnTo, lo, hi)
        : resolvedOrigin;
  if (quantize && quantize.length > 0) return quantizeValue(raw, quantize, lo, hi);
  return raw;
}

export type DetentMatch = {
  value: number;
  detent: NormalizedDetent | null;
};

/**
 * Evaluates a ratio on `[0, 1]` against normalized detents (magnetic pull in pixels) and falls
 * back to `quantize` or `step` snapping outside detent zones.
 */
export function applyDetent(
  ratio: number,
  detents: readonly NormalizedDetent[],
  options: {
    min: number;
    max: number;
    step?: number;
    taper?: ValueTaper;
    travel?: number;
    quantize?: readonly number[];
    wrap?: boolean;
  },
): DetentMatch {
  const lo = Math.min(options.min, options.max);
  const hi = Math.max(options.min, options.max);
  const travel = Math.max(1, options.travel ?? DEFAULT_DRAG_TRAVEL);
  const clamped = options.wrap ? ratio - Math.floor(ratio) : clampValue(ratio, 0, 1);

  let matched: NormalizedDetent | null = null;
  let bestPx = Infinity;
  for (const detent of detents) {
    const dRatio = valueToRatio(detent.value, lo, hi, options.taper);
    const distRatio = options.wrap
      ? Math.min(Math.abs(clamped - dRatio), 1 - Math.abs(clamped - dRatio))
      : Math.abs(clamped - dRatio);
    const distPx = distRatio * travel;
    if (distPx <= detent.strength && distPx < bestPx) {
      bestPx = distPx;
      matched = detent;
    }
  }

  if (matched) {
    const value =
      options.quantize && options.quantize.length > 0
        ? quantizeValue(matched.value, options.quantize, lo, hi)
        : matched.value;
    return { value, detent: matched };
  }

  if (options.quantize && options.quantize.length > 0) {
    const raw = ratioToValue(clamped, lo, hi, 0, options.taper);
    return { value: quantizeValue(raw, options.quantize, lo, hi), detent: null };
  }

  return {
    value: ratioToValue(clamped, lo, hi, options.step ?? 1, options.taper),
    detent: null,
  };
}

/** Resolves a modulation tone name or CSS var token into a token color expression. */
export function resolveModulationTone(tone: string | undefined): string {
  switch (tone) {
    case undefined:
    case "default":
    case "signal":
      return "var(--signal)";
    case "info":
      return "var(--info)";
    case "warning":
      return "var(--warning)";
    case "success":
      return "var(--success)";
    case "destructive":
      return "var(--destructive)";
    case "muted":
      return "var(--muted-foreground)";
    default:
      return tone.startsWith("var(") ? tone : `var(--${tone}, var(--signal))`;
  }
}

export interface ValueControlProps {
  value?: number;
  defaultValue?: number;
  /** Runs on every value change, including drag moves and Escape restores. */
  onValueChange?: (value: number) => void;
  /** Runs once when a drag, key press, or reset settles on a new value. */
  onValueCommit?: (value: number) => void;
  /** Default: 0. */
  min?: number;
  /** Default: 100. */
  max?: number;
  /** Default: 1. */
  step?: number;
  /** Page Up, Page Down, and Shift+Arrow increment. Default: `step * 10`. */
  largeStep?: number;
  /** Double-click target. Default: `defaultValue`, then the first rendered value. */
  resetValue?: number;
  /** How drag travel maps to the value. Keys still move by `step`. Default: `linear`. */
  taper?: ValueTaper;
  /**
   * The scroll wheel changes the value by `step` per notch (`largeStep` with Shift) while the
   * pointer is over the control, and commits once the wheel rests. Off by default, so the control
   * never captures page scrolling.
   */
  wheel?: boolean;
  /**
   * Travel past `max` continues from `min`, and back, for angles, hues, and phases. Drag, wheel,
   * Arrow, and Page keys wrap; Home and End still go to `min` and `max`. Default: `false`.
   */
  wrap?: boolean;
  /** Magnetic positions along the range (pixel pull defaults to 8 px). Keys pass through detents. */
  detents?: readonly ValueDetent[];
  /** Called when a drag or tap enters a detent. Page keys stop at the next detent. */
  onDetentHit?: (detent: NormalizedDetent) => void;
  /** Called once when a drag, key, or wheel first reaches `min` or `max`, or a key pushes past it. */
  onLimitHit?: (edge: "min" | "max") => void;
  /** Runs `onLimitHit` at the range ends (the limit pulse each control plays). Default: `true`. */
  limitFeedback?: boolean;
  /** Restricts the value to one of the listed values. Drag and keys step between listed values. */
  quantize?: readonly number[];
  /** Value where the fill starts instead of `min` (e.g. `0` for bipolar pan/gain). */
  origin?: number;
  /** On pointer release, springs back to this value (or `"origin"`) and commits it. */
  returnTo?: ValueReturnTarget;
  /** Display-only modulation range and optional live modulated value marker. */
  modulation?: ValueModulation;
  /** Blocks changes while staying focusable and readable (`aria-readonly="true"`), with a hover/focus lock cue. */
  locked?: boolean;
  /** What a track press does: `"jump"` to pointer (default), `"relative"` from current, or `"catch"` on crossing. */
  pickup?: ValuePickup;
  disabled?: boolean;
  readOnly?: boolean;
}

/** Idle time, in milliseconds, after which a run of wheel notches commits. */
const WHEEL_SETTLE = 320;

interface ValueControlOptions extends ValueControlProps {
  /**
   * Reports how far a drag travels past a range end, as a signed ratio of the track (0 once back
   * inside). The value stays clamped; a control shows it as a rubber-band offset and lets go of it
   * on release. Never reported for `wrap` or under `limitFeedback={false}`.
   */
  onOvershoot?: (excess: number) => void;
  orientation: ControlOrientation;
  /**
   * Mirrors a horizontal control (right-to-left text): dragging left raises the value, ArrowLeft
   * increases and ArrowRight decreases. Ignored when vertical.
   */
  reverse?: boolean;
  /** Full-range pointer travel in pixels, or a reader for the live track length. */
  dragTravel?: number | ((element: HTMLElement) => number);
  /** Maps a pointer position to a ratio so a press outside the thumb jumps there. */
  pointerRatio?: (event: React.PointerEvent<HTMLElement>) => number | null;
  /** Reads the unbounded live track position, even during pointer capture. Jump/catch drags
   * use changes in this coordinate so moving or resizing a track keeps its pointer alignment.
   * Fine drag and relative pickup still use physical pointer deltas. */
  trackPositionRatio?: (event: React.PointerEvent<HTMLElement>) => number | null;
  /**
   * Maps a press that does not travel (a click or a tap) to a ratio, so one pointer action sets
   * the value without a drag (WCAG 2.5.7). A drag stays relative.
   */
  tapRatio?: (event: React.PointerEvent<HTMLElement>) => number | null;
  caller: string;
}

/** Furthest a drag counts past a range end, as a ratio of the track, so dragging back responds at once. */
const MAX_OVERSHOOT = 0.4;

/** Pointer travel, in pixels, under which a press counts as a tap. */
const TAP_SLOP = 4;

/**
 * A run of wheel notches is one edit: it commits once, when the wheel goes idle. Call `finish`
 * before another input changes the value, so the commits keep the order of the edits. A value set
 * from outside during the run is newer than the run, which then ends with no commit.
 */
export function useWheelRun<T>(
  current: T,
  onCommit: (value: T, event: WheelEvent) => void,
  same: (a: T, b: T) => boolean = Object.is,
) {
  const runRef = React.useRef<{
    start: T;
    last: T;
    event: WheelEvent;
    /** The last notch's value has reached a render, so a later change is not its echo. */
    shown: boolean;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);
  const latest = React.useRef({ current, onCommit, same });
  React.useLayoutEffect(() => {
    const before = latest.current.current;
    latest.current = { current, onCommit, same };
    const run = runRef.current;
    if (!run || same(before, current)) return;
    if (run.shown && !same(current, run.last)) {
      clearTimeout(run.timer);
      runRef.current = null;
    } else run.shown = true;
  });
  const [actions] = React.useState(() => {
    const finish = () => {
      const run = runRef.current;
      if (!run) return;
      clearTimeout(run.timer);
      runRef.current = null;
      if (!latest.current.same(run.last, run.start)) latest.current.onCommit(run.last, run.event);
    };
    return {
      finish,
      /** The run's value, ahead of a render that has not come yet. */
      last: () => runRef.current?.last,
      /** Records a notch that landed on `value` and restarts the idle wait. */
      notch: (value: T, event: WheelEvent) => {
        const run = runRef.current;
        if (run) clearTimeout(run.timer);
        const start = run ? run.start : latest.current.current;
        runRef.current = {
          start,
          last: value,
          event,
          shown: latest.current.same(value, run ? run.last : start) && (run?.shown ?? true),
          timer: setTimeout(finish, WHEEL_SETTLE),
        };
      },
    };
  });
  React.useEffect(() => actions.finish, [actions]);
  return actions;
}

type Gesture = {
  pointerId: number;
  element: HTMLElement;
  interrupted?: boolean;
  startValue: number;
  lastValue: number;
  ratio: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  changed: boolean;
  caught: boolean;
  allowTap: boolean;
  pointerTrackRatio: number;
  trackOffsetPx: number | null;
  catchTargetRatio: number;
  catchSide: number;
  limitEdge: "min" | "max" | null;
  /** Signed drag travel past the range end, as a ratio of the track. */
  over: number;
  frame: number | null;
  pending: { value: number; detent: NormalizedDetent | null } | null;
};

/**
 * Shared value model for drag-based controls: step-snapped values on a taper, relative pointer
 * drag with Shift fine adjustment, Escape cancel, double-click reset, opt-in wheel input, the
 * slider keyboard map, and value rules (detents, quantize, origin, returnTo, modulation, locked, pickup).
 */
export function useValueControl({
  value,
  defaultValue,
  onValueChange,
  onValueCommit,
  min = 0,
  max = 100,
  step = 1,
  largeStep,
  resetValue,
  taper,
  wheel = false,
  wrap = false,
  detents,
  onDetentHit,
  onLimitHit,
  onOvershoot,
  limitFeedback = true,
  quantize,
  origin,
  returnTo,
  modulation,
  locked = false,
  pickup,
  disabled = false,
  readOnly = false,
  orientation,
  reverse = false,
  dragTravel = DEFAULT_DRAG_TRAVEL,
  pointerRatio,
  trackPositionRatio,
  tapRatio,
  caller,
}: ValueControlOptions) {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  const quantizedValues = React.useMemo(
    () => normalizeQuantize(quantize, lo, hi),
    [quantize, lo, hi],
  );
  const normalizedDetents = React.useMemo(
    () => normalizeDetents(detents, lo, hi),
    [detents, lo, hi],
  );
  const resolvedOrigin = resolveOrigin(origin, lo, hi);
  const returnTarget = resolveReturnTarget(returnTo, lo, hi, resolvedOrigin, quantizedValues);
  const defaultStart =
    defaultValue !== undefined
      ? quantizedValues.length > 0
        ? quantizeValue(clampValue(defaultValue, lo, hi), quantizedValues, lo, hi)
        : clampValue(defaultValue, lo, hi)
      : quantizedValues.length > 0
        ? quantizedValues[0]!
        : lo;

  const [rawValue, setRawValue, setRawValueImmediately] = useControllableStateWithImmediateChange({
    prop: value,
    defaultProp: defaultStart,
    onChange: onValueChange,
    caller,
  });
  const clamped = clampValue(rawValue, lo, hi);
  const current =
    quantizedValues.length > 0 ? quantizeValue(clamped, quantizedValues, lo, hi) : clamped;
  const [initialValue] = React.useState(() =>
    value !== undefined
      ? quantizedValues.length > 0
        ? quantizeValue(clampValue(value, lo, hi), quantizedValues, lo, hi)
        : clampValue(value, lo, hi)
      : defaultStart,
  );
  const [dragging, setDragging] = React.useState(false);
  const gestureRef = React.useRef<Gesture | null>(null);
  const wheelRun = useWheelRun(current, (next) => onValueCommit?.(next));
  const isReadOnly = readOnly || locked;
  const interactive = !disabled && !isReadOnly;
  const big = largeStep ?? step * 10;
  const quantLargeSteps = Math.max(1, Math.round(big / Math.max(step, Number.EPSILON)));

  const ratioValue = (ratio: number, travelPx: number, checkDetent: boolean): DetentMatch => {
    const wrapped = wrap ? ratio - Math.floor(ratio) : clampValue(ratio, 0, 1);
    if (checkDetent && normalizedDetents.length > 0) {
      return applyDetent(wrapped, normalizedDetents, {
        min: lo,
        max: hi,
        step,
        taper,
        travel: travelPx,
        quantize: quantizedValues,
        wrap,
      });
    }
    if (quantizedValues.length > 0) {
      const raw = ratioToValue(wrapped, lo, hi, 0, taper);
      return { value: quantizeValue(raw, quantizedValues, lo, hi), detent: null };
    }
    return { value: ratioToValue(wrapped, lo, hi, step, taper), detent: null };
  };

  const edgeOf = (next: number): "min" | "max" | null =>
    wrap || hi === lo ? null : next >= hi ? "max" : next <= lo ? "min" : null;
  const fireLimit = (edge: "min" | "max" | null) => {
    if (edge && limitFeedback) onLimitHit?.(edge);
  };

  const settle = (next: number) => {
    wheelRun.finish();
    const snapped =
      quantizedValues.length > 0
        ? quantizeValue(clampValue(next, lo, hi), quantizedValues, lo, hi)
        : snapValue(next, lo, hi, step);
    if (snapped === current) {
      // A key that pushes against an end still tells the user it is the end.
      if (next !== snapped) fireLimit(edgeOf(snapped));
      return;
    }
    fireLimit(edgeOf(snapped));
    setRawValueImmediately(snapped);
    const hit = normalizedDetents.find((d) => d.value === snapped);
    if (hit) onDetentHit?.(hit);
    onValueCommit?.(snapped);
  };

  // A frame may outlive its render. Between renders a controlled parent can receive
  // several requests (including a return to its prop) before it can echo any of them.
  const requestPointerValue = (next: number, immediate = false) => {
    const state = latest.current;
    if (state.requested !== undefined) {
      if (next === state.requested) return;
      state.requested = next;
      state.onValueChange?.(next);
    } else if (immediate) state.setRawValueImmediately(next);
    else state.setRawValue(next);
  };

  const applyMove = (next: number, detent: NormalizedDetent | null) => {
    requestPointerValue(next);
    if (detent) latest.current.onDetentHit?.(detent);
  };

  /** The first move of a frame applies at once; later moves in that frame coalesce into one. */
  const emitMove = (gesture: Gesture, next: number, detent: NormalizedDetent | null) => {
    if (gesture.frame !== null) {
      gesture.pending = { value: next, detent };
      return;
    }
    applyMove(next, detent);
    gesture.frame = requestAnimationFrame(() => {
      gesture.frame = null;
      const pending = gesture.pending;
      gesture.pending = null;
      if (pending && gestureRef.current === gesture) applyMove(pending.value, pending.detent);
    });
  };

  const stopFrames = (gesture: Gesture, flush: boolean) => {
    if (gesture.frame !== null) cancelAnimationFrame(gesture.frame);
    gesture.frame = null;
    const pending = gesture.pending;
    gesture.pending = null;
    if (flush && pending) applyMove(pending.value, pending.detent);
  };

  React.useEffect(
    () => () => {
      const gesture = gestureRef.current;
      if ((gesture?.frame !== null && gesture?.frame !== undefined)) cancelAnimationFrame(gesture.frame);
    },
    [],
  );

  // MotionSlider mirrors the track in place. The captured pointer no longer maps
  // to the same value, so discard queued input and wait for the owner's release.
  const previousReverse = React.useRef(reverse);
  React.useLayoutEffect(() => {
    if (previousReverse.current === reverse) return;
    previousReverse.current = reverse;
    const gesture = gestureRef.current;
    if (!gesture || gesture.interrupted) return;
    if (gesture.frame !== null) cancelAnimationFrame(gesture.frame);
    gesture.frame = null;
    gesture.pending = null;
    gesture.interrupted = true;
    gesture.allowTap = false;
    gesture.lastValue = current;
    gesture.changed = current !== gesture.startValue;
  }, [reverse, current]);

  const endGesture = (element: HTMLElement, action: "commit" | "restore" | "discard") => {
    const gesture = gestureRef.current;
    if (!gesture) return;
    stopFrames(gesture, action === "commit");
    gestureRef.current = null;
    setDragging(false);
    if (element.hasPointerCapture?.(gesture.pointerId)) {
      element.releasePointerCapture(gesture.pointerId);
    }
    if (action !== "commit") {
      if (action === "restore" && !gesture.interrupted) requestPointerValue(gesture.startValue);
      return;
    }
    // A host update after the flip supersedes the value frozen at interruption.
    if (gesture.interrupted && value !== undefined && current !== gesture.lastValue) return;
    if (returnTarget !== null) {
      if (gesture.lastValue !== returnTarget) requestPointerValue(returnTarget, true);
      if (gesture.changed || gesture.startValue !== returnTarget) {
        onValueCommit?.(returnTarget);
      }
      return;
    }
    if (gesture.lastValue !== gesture.startValue) {
      onValueCommit?.(gesture.lastValue);
    }
  };

  // Disabled, locked or read-only in mid-drag: the drag ends on the value shown and commits it, as
  // the UI SDK ends its own.
  React.useLayoutEffect(() => {
    const gesture = gestureRef.current;
    // Performance Wheel resolves host replacements and cancellation in its own layout effect.
    if (!gesture || interactive || caller === "PerformanceWheel") return;
    gesture.pending = null;
    gesture.lastValue = current;
    endGesture(gesture.element, "commit");
  });

  const onPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || !interactive || gestureRef.current) return;
    wheelRun.finish();
    const element = event.currentTarget;
    event.preventDefault();
    // A pointer press focuses without the keyboard ring; Tab still shows it.
    element.focus({ preventScroll: true, focusVisible: false });
    element.setPointerCapture?.(event.pointerId);
    const currentRatio = valueToRatio(current, lo, hi, taper);
    const travel = typeof dragTravel === "function" ? dragTravel(element) : dragTravel;
    const jumpRatio = pointerRatio?.(event);
    const resolvedPickup = pickup ?? "jump";
    const gesture: Gesture = {
      pointerId: event.pointerId,
      element,
      startValue: current,
      lastValue: current,
      ratio: currentRatio,
      x: event.clientX,
      y: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
      changed: false,
      caught: true,
      allowTap: resolvedPickup !== "catch",
      pointerTrackRatio: currentRatio,
      trackOffsetPx: null,
      catchTargetRatio: currentRatio,
      catchSide: 0,
      limitEdge: edgeOf(current),
      over: 0,
      frame: null,
      pending: null,
    };
    if ((jumpRatio !== null && jumpRatio !== undefined)) {
      const clampedJump = clampValue(jumpRatio, 0, 1);
      if (resolvedPickup === "jump") {
        gesture.ratio = clampedJump;
        const match = ratioValue(gesture.ratio, travel, true);
        gesture.lastValue = match.value;
        if (match.value !== current) {
          gesture.changed = true;
          requestPointerValue(match.value);
          if (match.detent) onDetentHit?.(match.detent);
          gesture.limitEdge = edgeOf(match.value);
          fireLimit(gesture.limitEdge);
        }
      } else if (resolvedPickup === "catch") {
        gesture.pointerTrackRatio = clampedJump;
        gesture.catchTargetRatio = currentRatio;
        const diff = clampedJump - currentRatio;
        gesture.catchSide = Math.sign(diff);
        gesture.caught = Math.abs(diff) <= 0.005;
        if (gesture.caught) gesture.ratio = clampedJump;
      }
    }
    // A track press stays absolute; a cap grab retains its physical grab offset. In
    // relative pickup we never map the pointer back onto the track.
    const position = resolvedPickup === "relative" ? null : (trackPositionRatio?.(event) ?? null);
    if (position !== null) {
      gesture.trackOffsetPx =
        (jumpRatio !== null && jumpRatio !== undefined) ? 0 : (currentRatio - position) * Math.max(1, travel);
    }
    gestureRef.current = gesture;
    setDragging(true);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.interrupted || event.pointerId !== gesture.pointerId) return;
    const delta =
      orientation === "vertical"
        ? gesture.y - event.clientY
        : reverse
          ? gesture.x - event.clientX
          : event.clientX - gesture.x;
    const travel = typeof dragTravel === "function" ? dragTravel(event.currentTarget) : dragTravel;
    const factor = event.shiftKey ? FINE_DRAG_FACTOR : 1;
    const position = gesture.trackOffsetPx === null ? null : (trackPositionRatio?.(event) ?? null);
    const mapped =
      position !== null && gesture.trackOffsetPx !== null && !event.shiftKey
        ? position + gesture.trackOffsetPx / Math.max(1, travel)
        : null;
    const deltaRatio = (delta / Math.max(1, travel)) * factor;
    gesture.x = event.clientX;
    gesture.y = event.clientY;

    if (!gesture.caught) {
      gesture.pointerTrackRatio = mapped ?? gesture.pointerTrackRatio + deltaRatio;
      if (position !== null && event.shiftKey) {
        gesture.trackOffsetPx = (gesture.pointerTrackRatio - position) * Math.max(1, travel);
      }
      const crossed =
        (gesture.catchSide <= 0 && gesture.pointerTrackRatio >= gesture.catchTargetRatio) ||
        (gesture.catchSide >= 0 && gesture.pointerTrackRatio <= gesture.catchTargetRatio);
      if (!crossed) return;
      gesture.caught = true;
      gesture.ratio = wrap
        ? gesture.pointerTrackRatio
        : clampValue(gesture.pointerTrackRatio, 0, 1);
    } else {
      const travelled = mapped ?? gesture.ratio + gesture.over + deltaRatio;
      gesture.ratio = wrap ? travelled : clampValue(travelled, 0, 1);
      if (!wrap && limitFeedback && onOvershoot) {
        const over = clampValue(travelled - gesture.ratio, -MAX_OVERSHOOT, MAX_OVERSHOOT);
        if (over !== gesture.over) {
          gesture.over = over;
          onOvershoot(over);
        }
      }
      // Fine drag is relative; rebase the physical offset so normal travel resumes without
      // snapping back to the absolute point when Shift is released.
      if (position !== null && event.shiftKey) {
        gesture.trackOffsetPx = (gesture.ratio - position) * Math.max(1, travel);
      }
    }

    const match = ratioValue(gesture.ratio, travel, true);
    const edge = edgeOf(match.value);
    if (edge !== gesture.limitEdge) {
      gesture.limitEdge = edge;
      fireLimit(edge);
    }
    if (match.value === gesture.lastValue) return;
    gesture.lastValue = match.value;
    gesture.changed = true;
    emitMove(gesture, match.value, match.detent);
  };

  const onPointerUp = (event: React.PointerEvent<HTMLElement>) => {
    const gesture = gestureRef.current;
    if (gesture?.pointerId !== event.pointerId) return;
    const tapped =
      Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) < TAP_SLOP;
    const ratio = tapped && gesture.allowTap ? tapRatio?.(event) : null;
    if ((ratio !== null && ratio !== undefined)) {
      // The release position supersedes queued movement before a spring return.
      if (returnTarget !== null) stopFrames(gesture, false);
      const travel =
        typeof dragTravel === "function" ? dragTravel(event.currentTarget) : dragTravel;
      const match = ratioValue(clampValue(ratio, 0, 1), travel, true);
      gesture.lastValue = match.value;
      if (match.value !== current) {
        gesture.changed = true;
        requestPointerValue(match.value, true);
        if (match.detent) onDetentHit?.(match.detent);
      }
    }
    endGesture(event.currentTarget, "commit");
  };

  const onPointerCancel = (event: React.PointerEvent<HTMLElement>) => {
    if (gestureRef.current?.pointerId === event.pointerId)
      endGesture(event.currentTarget, "restore");
  };

  /** Capture lost without a release (stolen capture, removed element): cancel like a cancelled pointer. */
  const onLostPointerCapture = (event: React.PointerEvent<HTMLElement>) => {
    if (gestureRef.current?.pointerId === event.pointerId)
      endGesture(event.currentTarget, "restore");
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape" && gestureRef.current) {
      event.preventDefault();
      event.stopPropagation();
      endGesture(event.currentTarget, "restore");
      return;
    }
    if (!interactive || gestureRef.current) return;
    const key =
      reverse &&
      orientation !== "vertical" &&
      (event.key === "ArrowLeft" || event.key === "ArrowRight")
        ? event.key === "ArrowLeft"
          ? "ArrowRight"
          : "ArrowLeft"
        : event.key;
    let next: number;
    let direct = false;
    if (quantizedValues.length > 0) {
      switch (key) {
        case "ArrowUp":
        case "ArrowRight":
          next = stepQuantized(current, event.shiftKey ? quantLargeSteps : 1, quantizedValues, {
            wrap,
            min: lo,
            max: hi,
          });
          break;
        case "ArrowDown":
        case "ArrowLeft":
          next = stepQuantized(current, -(event.shiftKey ? quantLargeSteps : 1), quantizedValues, {
            wrap,
            min: lo,
            max: hi,
          });
          break;
        case "PageUp":
          next = stepQuantized(current, quantLargeSteps, quantizedValues, {
            wrap,
            min: lo,
            max: hi,
          });
          break;
        case "PageDown":
          next = stepQuantized(current, -quantLargeSteps, quantizedValues, {
            wrap,
            min: lo,
            max: hi,
          });
          break;
        case "Home":
          next = quantizedValues[0]!;
          direct = true;
          break;
        case "End":
          next = quantizedValues[quantizedValues.length - 1]!;
          direct = true;
          break;
        default:
          return;
      }
      event.preventDefault();
      settle(next);
      return;
    }
    switch (key) {
      case "ArrowUp":
      case "ArrowRight":
        next = current + (event.shiftKey ? big : step);
        break;
      case "ArrowDown":
      case "ArrowLeft":
        next = current - (event.shiftKey ? big : step);
        break;
      case "PageUp": {
        // A detent inside the page jump is a stop of its own.
        const ahead = normalizedDetents.find((d) => d.value > current && d.value < current + big);
        next = ahead ? ahead.value : current + big;
        break;
      }
      case "PageDown": {
        const behind = normalizedDetents.slice().reverse().find(
          (d) => d.value < current && d.value > current - big,
        );
        next = behind ? behind.value : current - big;
        break;
      }
      case "Home":
        next = lo;
        direct = true;
        break;
      case "End":
        next = hi;
        direct = true;
        break;
      default:
        return;
    }
    event.preventDefault();
    settle(wrap && !direct ? wrapValue(next, lo, hi) : next);
  };

  const onDoubleClick = (event: React.MouseEvent<HTMLElement>) => {
    if (!interactive) return;
    event.preventDefault();
    settle(resetValue ?? defaultValue ?? initialValue);
  };

  // Native wheel events and queued pointer moves both need the latest committed callbacks.
  const latest = React.useRef({
    current,
    lo,
    hi,
    step,
    big,
    quantizedValues,
    quantLargeSteps,
    normalizedDetents,
    interactive,
    wheel,
    wrap,
    onDetentHit,
    onLimitHit: limitFeedback ? onLimitHit : undefined,
    requested: value,
    onValueChange,
    setRawValue,
    setRawValueImmediately,
  });
  React.useLayoutEffect(() => {
    latest.current = {
      current,
      lo,
      hi,
      step,
      big,
      quantizedValues,
      quantLargeSteps,
      normalizedDetents,
      interactive,
      wheel,
      wrap,
      onDetentHit,
      onLimitHit: limitFeedback ? onLimitHit : undefined,
      requested: value,
      onValueChange,
      setRawValue,
      setRawValueImmediately,
    };
  });

  // React adds wheel listeners as passive, so the wheel binds natively to stop the page scrolling.
  const wheelRef = React.useCallback(
    (element: HTMLElement | null) => {
      if (!element || !wheel) return;
      const onWheel = (event: WheelEvent) => {
        const state = latest.current;
        if (!state.wheel || !state.interactive || gestureRef.current) return;
        const delta = event.deltaY || event.deltaX;
        if (delta === 0) return;
        event.preventDefault();
        const base = wheelRun.last() ?? state.current;
        let next: number;
        if (state.quantizedValues.length > 0) {
          const steps = event.shiftKey ? state.quantLargeSteps : 1;
          next = stepQuantized(base, delta < 0 ? steps : -steps, state.quantizedValues, {
            wrap: state.wrap,
            min: state.lo,
            max: state.hi,
          });
        } else {
          const amount = event.shiftKey ? state.big : state.step;
          const stepped = base + (delta < 0 ? amount : -amount);
          next = snapValue(
            state.wrap ? wrapValue(stepped, state.lo, state.hi) : stepped,
            state.lo,
            state.hi,
            state.step,
          );
        }
        wheelRun.notch(next, event);
        if (next !== base) {
          state.setRawValue(next);
          const hit = state.normalizedDetents.find((d) => d.value === next);
          if (hit) state.onDetentHit?.(hit);
          if (!state.wrap) {
            if (next >= state.hi) state.onLimitHit?.("max");
            else if (next <= state.lo) state.onLimitHit?.("min");
          }
        } else if (!state.wrap) {
          state.onLimitHit?.(delta < 0 ? "max" : "min");
        }
      };
      element.addEventListener("wheel", onWheel, { passive: false });
      return () => element.removeEventListener("wheel", onWheel);
    },
    [wheel, wheelRun],
  );

  const activeDetent = normalizedDetents.find((d) => d.value === current) ?? null;

  return {
    value: current,
    min: lo,
    max: hi,
    ratio: valueToRatio(current, lo, hi, taper),
    origin: resolvedOrigin,
    originRatio: valueToRatio(resolvedOrigin, lo, hi, taper),
    detents: normalizedDetents,
    activeDetent,
    quantized: quantizedValues,
    modulation,
    locked,
    dragging,
    /** Release capture and drop queued moves. A host replacement supersedes the drag start. */
    cancelGesture: (element: HTMLElement, action: "restore" | "discard") =>
      endGesture(element, action),
    /** Attach to the slider element (compose with any own ref) when `wheel` is on. */
    wheelRef,
    sliderProps: {
      role: "slider",
      tabIndex: disabled ? -1 : 0,
      "aria-valuemin": lo,
      "aria-valuemax": hi,
      "aria-valuenow": current,
      "aria-orientation": orientation,
      "aria-disabled": disabled || undefined,
      "aria-readonly": isReadOnly || undefined,
      "data-dragging": dragging || undefined,
      "data-locked": locked || undefined,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onLostPointerCapture,
      onKeyDown,
      onDoubleClick,
    } satisfies React.HTMLAttributes<HTMLElement> & {
      "data-dragging"?: boolean;
      "data-locked"?: boolean;
    },
  };
}

export type LinkedValuesMode = "absolute" | "relative";

export type LinkedValuesOptions = {
  mode: LinkedValuesMode;
  min?: number;
  max?: number;
  onChange?: (next: number[]) => void;
  onCommit?: (next: number[]) => void;
};

/**
 * Links a group of numeric values (e.g. stereo faders or grouped sends) so moving one moves the
 * whole group in `"absolute"` mode (all match the target) or `"relative"` mode (all shift by the
 * same delta, preserving offsets).
 */
export function useLinkedValues(values: readonly number[], options: LinkedValuesOptions) {
  const { mode, min = -Infinity, max = Infinity, onChange, onCommit } = options;
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  const controlled = onChange !== undefined;
  const [internal, setInternal] = React.useState<number[]>(() =>
    values.map((v) => clampValue(v, lo, hi)),
  );
  const current = React.useMemo(
    () => (controlled ? values.map((v) => clampValue(v, lo, hi)) : internal),
    [controlled, internal, lo, hi, values],
  );

  const stateRef = React.useRef({ current, mode, lo, hi, controlled, onChange, onCommit });
  stateRef.current = { current, mode, lo, hi, controlled, onChange, onCommit };

  const computeNext = (index: number, nextValue: number) => {
    const state = stateRef.current;
    if (index < 0 || index >= state.current.length) return state.current;
    const clampedTarget = clampValue(nextValue, state.lo, state.hi);
    if (state.mode === "absolute") {
      return state.current.map(() => clampedTarget);
    }
    const delta = clampedTarget - state.current[index]!;
    return state.current.map((entry, entryIndex) => {
      if (entryIndex === index) return clampedTarget;
      const moved = Number((entry + delta).toPrecision(12));
      return clampValue(moved, state.lo, state.hi);
    });
  };

  const setValue = React.useCallback((index: number, nextValue: number) => {
    const next = computeNext(index, nextValue);
    stateRef.current.current = next;
    if (!stateRef.current.controlled) setInternal(next);
    stateRef.current.onChange?.(next);
    return next;
  }, []);

  const commitValue = React.useCallback((index: number, nextValue: number) => {
    const state = stateRef.current;
    const next = nextValue === state.current[index] ? state.current : computeNext(index, nextValue);
    state.onCommit?.(next);
    return next;
  }, []);

  const getControlProps = React.useCallback(
    (index: number) => ({
      value: current[index] ?? 0,
      onValueChange: (nextValue: number) => {
        setValue(index, nextValue);
      },
      onValueCommit: (nextValue: number) => {
        commitValue(index, nextValue);
      },
    }),
    [commitValue, current, setValue],
  );

  return {
    values: current,
    setValue,
    commitValue,
    getControlProps,
  };
}
