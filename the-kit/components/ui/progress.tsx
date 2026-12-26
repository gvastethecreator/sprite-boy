"use client";

import * as React from "react";
import { useInlineRtl } from "@/the-kit/hooks/use-inline-direction-change";
import {
  Meter as MeterPrimitiveRoot,
  MeterTrack as MeterPrimitiveTrack,
  MeterLabel as MeterPrimitiveLabel,
  MeterValue as MeterPrimitiveValue,
} from "@ui-sdk/react/meter";
import {
  Progress as ProgressPrimitiveRoot,
  ProgressTrack as ProgressPrimitiveTrack,
  ProgressLabel as ProgressPrimitiveLabel,
  ProgressValue as ProgressPrimitiveValue,
} from "@ui-sdk/react/progress";

import {
  dispatchAnimation,
  killEngineTweens,
  onNextFrame,
  useAnimationEngine,
  useEngineRuntimes,
  type AnimationEngine,
} from "@/the-kit/lib/animation";
import { cn } from "@/the-kit/lib/custom-ui-utils";
import { useLatest } from "@/the-kit/hooks/use-latest";
import type { Motion, MotionPreference } from "@/the-kit/lib/animation/motion";
import { withMotionStyle } from "@/the-kit/lib/animation/motion-style";
import { skinAttr, useContentSkin, type ContentSkin } from "@/the-kit/lib/content-skin";

export type ProgressSize = "sm" | "default" | "lg";
export type ProgressZone = "normal" | "warning" | "clip";

type RootProps = Omit<
  React.ComponentProps<typeof ProgressPrimitiveRoot>,
  "value" | "children" | "render" | "locale"
>;

export interface ProgressProps extends RootProps {
  /** Locale or ordered list of preferred locales for the formatted readout. */
  locale?: Intl.LocalesArgument;
  /** Completed amount in `min`..`max`. `null` or `indeterminate` shows work of unknown length. */
  value?: number | null;
  /** Shows a sweep instead of a fill: work of unknown length. */
  indeterminate?: boolean;
  /** Linear bar, circular ring, segmented bar, or whole steps. */
  shape?: "linear" | "circular" | "segmented" | "steps";
  /** Optional job ETA printed beside the label and value. */
  eta?: React.ReactNode;
  /** Use a diagonal stripe in the indeterminate sweep. */
  stripe?: boolean;
  /**
   * Shows a level instead of progress (`role="meter"`): lit segments with warning and clip zones
   * and an optional peak hold. The level changes instantly, like a hardware meter.
   */
  meter?: boolean;
  /** Default: `sm`, `default` or `lg`. */
  size?: ProgressSize;
  /** `destructive` marks failed work. */
  variant?: "default" | "destructive";
  /** A mono label above the bar, for example "Bouncing stems". */
  label?: React.ReactNode;
  /** Shows the formatted value as a mono readout next to the label. */
  showValue?: boolean;
  /** Loaded amount ahead of `value`, in the same range (linear progress only). */
  bufferValue?: number;
  /** Divides a linear bar into equal sections; a meter has 24 by default. */
  segments?: number;
  /** Meter: start of the warning zone. Default: 75% of the range. */
  warningValue?: number;
  /** Meter: start of the clip zone. Default: 90% of the range. */
  clipValue?: number;
  /** Meter: peak-hold marker, in the same units as `value`. */
  peak?: number;
  /** Meter: `horizontal` (default) or `vertical`. */
  orientation?: "horizontal" | "vertical";
  /** Classes for the recessed track. */
  trackClassName?: string;
  /** Classes for the fill. */
  indicatorClassName?: string;
  /** Runs the fill travel and the sweep through this engine. Uses the global engine when omitted. */
  animationEngine?: AnimationEngine;
  /** This instance's motion: a preset name, a partial config, or `false` for none. */
  motion?: MotionPreference;
  /** The content look: `instrument` (default), `editorial`, `flat`, `glass` or `console`. */
  skin?: ContentSkin;
}

const TRACK_HEIGHT: Record<ProgressSize, string> = { sm: "h-0.5", default: "h-1", lg: "h-2" };
const METER_HEIGHT: Record<ProgressSize, string> = { sm: "h-2", default: "h-3", lg: "h-4" };
const RING_SIZE: Record<ProgressSize, { box: number; stroke: number }> = {
  sm: { box: 16, stroke: 2 },
  default: { box: 20, stroke: 2 },
  lg: { box: 32, stroke: 3 },
};
const SWEEP_MS = 900;
const SWEEP_CYCLE_MS = 1150;

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const ratioOf = (value: number, min: number, max: number) =>
  clamp01((value - min) / (max - min || 1));

/**
 * Repeats one sweep per cycle through the selected engine: jump to `from` with no travel, then
 * travel to `to` on the shared ease-out. Every engine, CSS included, runs the same path.
 */
function useSweep(
  element: React.RefObject<HTMLElement | null>,
  active: boolean,
  engine: AnimationEngine,
  runtimes: ReturnType<typeof useEngineRuntimes>,
  timing: Motion,
  pose: (element: HTMLElement) => { from: Record<string, number>; to: Record<string, number> },
) {
  const poseRef = useLatest(pose);

  React.useEffect(() => {
    const node = element.current;
    if (!node || !active) return;
    let frame = 0;
    const cycle = () => {
      const { from, to } = poseRef.current(node);
      killEngineTweens(runtimes, node);
      dispatchAnimation("css", runtimes, [
        { element: node, props: { ...from, transition: "none" } },
      ]);
      frame = onNextFrame(() => {
        dispatchAnimation(engine, runtimes, [{ element: node, props: to }], {
          duration: SWEEP_MS,
          ease: "snappy",
        });
      });
    };
    cycle();
    const interval = window.setInterval(cycle, timing.scaleDuration(SWEEP_CYCLE_MS));
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearInterval(interval);
      killEngineTweens(runtimes, node);
      node.style.removeProperty("transform");
      node.style.removeProperty("transition");
    };
  }, [active, element, engine, poseRef, runtimes, timing]);
}

function ProgressHeader({
  label,
  eta,
  showValue,
  meter,
}: {
  label?: React.ReactNode;
  eta?: React.ReactNode;
  showValue: boolean;
  meter: boolean;
}) {
  if ((label === null || label === undefined) && (eta === null || eta === undefined) && !showValue) return null;
  const Label = meter ? MeterPrimitiveLabel : ProgressPrimitiveLabel;
  const Value = meter ? MeterPrimitiveValue : ProgressPrimitiveValue;
  return (
    <div data-slot="progress-header" className="flex items-baseline justify-between gap-3">
      {(label !== null && label !== undefined) ? (
        <Label className="text-xs font-medium text-muted-foreground">{label}</Label>
      ) : (
        <span />
      )}
      {(eta !== null && eta !== undefined) && (
        <span
          data-slot="progress-eta"
          className="ms-auto font-mono text-xs text-muted-foreground tabular-nums"
        >
          {eta}
        </span>
      )}
      {showValue ? <Value className="font-mono text-xs text-foreground tabular-nums" /> : null}
    </div>
  );
}

function Progress({
  value = null,
  indeterminate = false,
  shape = "linear",
  meter = false,
  size = "default",
  variant = "default",
  label,
  eta,
  stripe = false,
  showValue = false,
  bufferValue,
  segments,
  warningValue,
  clipValue,
  peak,
  orientation = "horizontal",
  locale,
  min = 0,
  max = 100,
  className,
  trackClassName,
  indicatorClassName,
  animationEngine,
  motion,
  skin: skinProp,
  ...props
}: ProgressProps) {
  const {
    effectiveAnimationEngine,
    reduceMotion,
    motion: timing,
    motionStyle,
  } = useAnimationEngine(animationEngine, { motion });
  const runtimes = useEngineRuntimes(effectiveAnimationEngine, timing);
  const still = reduceMotion;
  const resolvedLocale = React.useMemo(
    () =>
      locale === undefined ? undefined : new Intl.NumberFormat(locale).resolvedOptions().locale,
    [locale],
  );
  const unknown = !meter && (indeterminate || value === null);
  const count = Math.max(
    1,
    Math.min(100, Math.floor(segments ?? (shape === "segmented" ? 12 : shape === "steps" ? 5 : 1))),
  );
  const rawRatio = value === null ? 0 : ratioOf(value, min, max);
  const ratio =
    shape === "steps" && !meter ? Math.floor(rawRatio * count + 1e-9) / count : rawRatio;
  const trackRef = React.useRef<HTMLDivElement>(null);
  const rtl = useInlineRtl(trackRef, !meter && shape !== "circular");
  const fillRef = React.useRef<HTMLDivElement>(null);
  const sweepRef = React.useRef<HTMLDivElement>(null);
  const ringRef = React.useRef<SVGSVGElement>(null);
  const placed = React.useRef(false);

  // Fill travel on the shared spring; the first paint and reduced motion place it directly.
  React.useLayoutEffect(() => {
    const element = fillRef.current;
    if (!element || unknown || meter || shape === "circular") return;
    const instant = still || !placed.current;
    placed.current = true;
    dispatchAnimation(
      instant ? "css" : effectiveAnimationEngine,
      runtimes,
      [{ element, props: instant ? { scaleX: ratio, transition: "none" } : { scaleX: ratio } }],
      { ease: "spring" },
    );
    return () => killEngineTweens(runtimes, element);
  }, [effectiveAnimationEngine, meter, ratio, runtimes, shape, still, unknown]);

  useSweep(
    sweepRef,
    unknown && shape !== "circular" && !still,
    effectiveAnimationEngine,
    runtimes,
    timing,
    (el) => {
      const track = el.parentElement?.offsetWidth ?? 0;
      return { from: { x: -el.offsetWidth }, to: { x: track } };
    },
  );
  useSweep(
    ringRef as React.RefObject<HTMLElement | null>,
    unknown && shape === "circular" && !still,
    effectiveAnimationEngine,
    runtimes,
    timing,
    () => ({ from: { rotateZ: 0 }, to: { rotateZ: 360 } }),
  );

  const skin = useContentSkin(skinProp);
  const header = <ProgressHeader label={label} eta={eta} showValue={showValue} meter={meter} />;
  const fillTone =
    variant === "destructive" ? "bg-destructive" : "bg-signal shadow-[0_0_8px_var(--signal-glow)]";

  if (meter) {
    const lo = Math.min(min, max);
    const hi = Math.max(min, max);
    const level = value === null ? lo : Math.max(lo, Math.min(hi, value));
    const levelRatio = ratioOf(level, lo, hi);
    const warnRatio = ratioOf(warningValue ?? lo + (hi - lo) * 0.75, lo, hi);
    const clipRatio = ratioOf(clipValue ?? lo + (hi - lo) * 0.9, lo, hi);
    const peakRatio = peak === undefined ? undefined : ratioOf(peak, lo, hi);
    const count = Math.max(1, Math.round(segments ?? 24));
    const vertical = orientation === "vertical";
    const zoneAt = (r: number): ProgressZone =>
      r >= clipRatio ? "clip" : r >= warnRatio ? "warning" : "normal";

    return (
      <MeterPrimitiveRoot
        data-size={size}
        data-skin={skinAttr(skin)}
        data-variant={variant}
        data-mode="meter"
        data-orientation={orientation}
        data-zone={zoneAt(levelRatio)}
        value={level}
        min={lo}
        locale={resolvedLocale}
        max={hi}
        className={cn("flex flex-col gap-2", vertical && "h-48 w-fit", className)}
        {...(props as Omit<React.ComponentProps<typeof MeterPrimitiveRoot>, "value">)}
        style={withMotionStyle(
          motionStyle,
          props.style as React.ComponentProps<typeof MeterPrimitiveRoot>["style"],
        )}
      >
        {header}
        <MeterPrimitiveTrack
          className={cn(
            "relative flex gap-px rounded-sm bg-(--track) p-0.5 shadow-(--well-shadow)",
            vertical ? "min-h-0 w-3 flex-1 flex-col-reverse" : METER_HEIGHT[size],
            trackClassName,
          )}
        >
          {Array.from({ length: count }, (_, index) => {
            const at = index / count;
            const zone = zoneAt(at);
            const lit = levelRatio > at;
            return (
              <span
                key={index}
                aria-hidden="true"
                data-slot="progress-segment"
                data-zone={zone}
                data-lit={lit || undefined}
                className={cn(
                  "min-h-0 min-w-0 flex-1 rounded-[1px] bg-foreground/[calc(8%*var(--track-strength))]",
                  lit && zone === "normal" && "bg-foreground/70",
                  lit && zone === "warning" && "bg-warning shadow-(--led-glow-warning)",
                  lit && zone === "clip" && "bg-destructive",
                  indicatorClassName,
                )}
              />
            );
          })}
          {peakRatio !== undefined && peakRatio > 0 ? (
            <span
              aria-hidden="true"
              data-slot="progress-peak"
              className={cn(
                "absolute bg-foreground",
                vertical ? "inset-x-0.5 h-px" : "inset-y-0.5 w-px",
              )}
              style={
                vertical
                  ? { bottom: `${peakRatio * 100}%` }
                  : { insetInlineStart: `${peakRatio * 100}%` }
              }
            />
          ) : null}
        </MeterPrimitiveTrack>
      </MeterPrimitiveRoot>
    );
  }

  if (shape === "circular") {
    const { box, stroke } = RING_SIZE[size];
    const radius = (box - stroke) / 2;
    const circumference = 2 * Math.PI * radius;
    const arc = unknown ? 0.28 : ratio;
    return (
      <ProgressPrimitiveRoot
        data-size={size}
        data-skin={skinAttr(skin)}
        data-variant={variant}
        data-mode="circular"
        data-indeterminate={unknown || undefined}
        data-animation-engine={effectiveAnimationEngine}
        value={unknown ? null : value}
        min={min}
        locale={resolvedLocale}
        max={max}
        className={cn("inline-flex items-center gap-2", className)}
        {...props}
        style={withMotionStyle(motionStyle, props.style)}
      >
        <svg
          ref={ringRef}
          aria-hidden="true"
          width={box}
          height={box}
          viewBox={`0 0 ${box} ${box}`}
          className="shrink-0 -rotate-90"
        >
          <circle
            cx={box / 2}
            cy={box / 2}
            r={radius}
            fill="none"
            strokeWidth={stroke}
            className={cn("stroke-(--track)", trackClassName)}
          />
          <circle
            cx={box / 2}
            cy={box / 2}
            r={radius}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - arc)}
            className={cn(
              variant === "destructive" ? "stroke-destructive" : "stroke-signal",
              // A value change eases the arc; the same CSS on every engine (no travel).
              "transition-[stroke-dashoffset] duration-(--motion-duration) ease-(--motion-ease-out) motion-reduce:transition-none",
              indicatorClassName,
            )}
          />
        </svg>
        {(label !== null && label !== undefined) || (eta !== null && eta !== undefined) || showValue ? (
          <span className="flex items-baseline gap-2">
            {(label !== null && label !== undefined) ? (
              <ProgressPrimitiveLabel className="text-xs font-medium text-muted-foreground">
                {label}
              </ProgressPrimitiveLabel>
            ) : null}
            {(eta !== null && eta !== undefined) && (
              <span
                data-slot="progress-eta"
                className="font-mono text-xs text-muted-foreground tabular-nums"
              >
                {eta}
              </span>
            )}
            {showValue && !unknown ? (
              <ProgressPrimitiveValue className="font-mono text-xs tabular-nums" />
            ) : null}
          </span>
        ) : null}
      </ProgressPrimitiveRoot>
    );
  }

  const mask =
    count > 1
      ? `repeating-linear-gradient(to right, var(--foreground) 0 calc((100% + 2px) / ${count} - 2px), transparent calc((100% + 2px) / ${count} - 2px) calc((100% + 2px) / ${count}))`
      : undefined;
  const bufferRatio =
    bufferValue === undefined || unknown ? 0 : Math.max(ratio, ratioOf(bufferValue, min, max));

  return (
    <ProgressPrimitiveRoot
      data-size={size}
      data-skin={skinAttr(skin)}
      data-variant={variant}
      data-mode={shape}
      data-indeterminate={unknown || undefined}
      data-animation-engine={effectiveAnimationEngine}
      value={unknown ? null : value}
      min={min}
      locale={resolvedLocale}
      max={max}
      className={cn("flex w-full flex-col gap-2", className)}
      {...props}
      style={withMotionStyle(motionStyle, props.style)}
    >
      {header}
      <ProgressPrimitiveTrack
        ref={trackRef}
        className={cn(
          "relative w-full overflow-hidden rounded-full bg-(--track) shadow-(--well-shadow)",
          rtl && "-scale-x-100",
          TRACK_HEIGHT[size],
          trackClassName,
        )}
        style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
      >
        {bufferRatio > 0 ? (
          <div
            aria-hidden="true"
            data-slot="progress-buffer"
            className="absolute inset-0 origin-left bg-foreground/[calc(14%*var(--track-strength))]"
            style={{ transform: `scaleX(${bufferRatio})` }}
          />
        ) : null}
        {unknown ? (
          <div
            ref={sweepRef}
            aria-hidden="true"
            data-slot="progress-sweep"
            className={cn(
              "absolute inset-y-0 left-0 w-2/5 rounded-full",
              fillTone,
              stripe &&
                "bg-[repeating-linear-gradient(135deg,transparent_0_4px,var(--highlight-color)_4px_6px,transparent_6px_10px)]",
              still && "left-[30%] opacity-60",
              indicatorClassName,
            )}
          />
        ) : (
          <div
            ref={fillRef}
            data-slot="progress-indicator"
            className={cn(
              "absolute inset-0 origin-left rounded-full",
              fillTone,
              indicatorClassName,
            )}
          />
        )}
      </ProgressPrimitiveTrack>
    </ProgressPrimitiveRoot>
  );
}

export { Progress };
