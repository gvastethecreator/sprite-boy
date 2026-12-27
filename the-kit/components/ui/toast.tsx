"use client";

import { phrase, ui } from '@/locale/translate';

import * as React from "react";
import {
  Toast,
  ToastTitle,
  ToastDescription,
  ToastAction,
  ToastClose,
  ToastRegion,
  createToaster,
  toast,
  type ToastData as SDKToastData,
  type ToastRegionProps,
  type Toaster as SDKToaster,
  type ToastType,
} from "@ui-sdk/react/toast";

import { AppIcon } from "@/the-kit/components/theme/icon-library";
import { Button } from "@/the-kit/components/ui/button";
import { Progress } from "@/the-kit/components/ui/progress";
import type { AnimationEngine } from "@/the-kit/lib/animation";
import { usePopupEntry } from "@/the-kit/lib/animation/popup-entry";
import { usePortalContainer } from "@/the-kit/lib/portal-container";
import { cn } from "@/the-kit/lib/custom-ui-utils";
import type { Motion, MotionPreference } from "@/the-kit/lib/animation/motion";
import { useMotion } from "@/the-kit/lib/animation/runtime";

export type { ToastType };

/** Per-toast options in `toast({ data })`. `motion: false`: the toast appears without its entry. */
export interface ToastData {
  /** Determinate render job progress (null shows indeterminate). Update through the toaster. */
  progress?: number | null;
  /** Optional visible estimate beside the progress readout. */
  eta?: React.ReactNode;
  motion?: false;
  /** Native button presentation and accessibility attributes; the SDK action owns its callback and label. */
  actionProps?: Omit<React.ComponentPropsWithoutRef<"button">, "children" | "onClick">;
  /** Runs after the dismissed notice has left the region, including its exit animation. */
  onRemove?: () => void;
}

/**
 * Toast entry: the panel rises and grows by the motion preset; the surface and the content fade.
 * The surface fades on its own element: opacity on an ancestor would switch its blur off.
 */
const toastEntryFrom = (element: HTMLElement, timing: Motion) =>
  element.dataset.slot === "toast-panel"
    ? { y: timing.config.enter.distance, scale: timing.config.enter.scale }
    : { opacity: 0 };

/** The root carries the SDK's state; the entry plays on the parts inside it. */
const toastLifecycle = (element: HTMLElement) =>
  element.closest<HTMLElement>("[data-slot=toast]") ?? element;

/** Where a part stands now, also in the middle of a tween. */
const transformOf = (element: HTMLElement) => new DOMMatrix(getComputedStyle(element).transform);

/**
 * An update that changes the height or the parts (a loading toast that gets its result). The layout
 * takes the new size at once; the surface stretches from the old height, the content slides from its
 * old place and the parts that are new fade in, through the selected engine. These are elements of
 * their own, so the entry, the swipe and the stack never write over an update.
 */
function useUpdateTravel(tween: ReturnType<typeof usePopupEntry>["tween"]) {
  const surface = React.useRef<HTMLDivElement>(null);
  const content = React.useRef<HTMLDivElement>(null);
  const text = React.useRef<HTMLDivElement>(null);
  const shown = React.useRef<{ parts: Set<Element>; start: number }>(undefined);
  const moveText = React.useRef<ReturnType<typeof tween>>(undefined);

  React.useLayoutEffect(() => {
    const layer = surface.current;
    const body = content.current;
    if (!layer || !body) return;
    const stretch = tween(layer);
    const slide = tween(body);
    let height = 0;
    let width = 0;
    // Runs after layout and before paint, so the new height never shows on its own.
    const observer = new ResizeObserver(([{ contentRect: next }]) => {
      if (height && next.height && next.height !== height && next.width === width) {
        const scaleY = (transformOf(layer).d * height) / next.height;
        const y = transformOf(body).f + next.height - height;
        stretch({ scaleY });
        slide({ y });
      }
      ({ height, width } = next);
    });
    observer.observe(layer);
    return () => {
      observer.disconnect();
      stretch();
      slide();
    };
  }, [tween]);

  React.useLayoutEffect(() => {
    const column = text.current;
    const row = column?.parentElement;
    if (!column || !row) return;
    const rtl = getComputedStyle(column).direction === "rtl";
    const start = column.offsetLeft + (rtl ? column.offsetWidth : 0);
    const parts = new Set([...row.children, ...column.children]);
    const before = shown.current;
    shown.current = { parts, start };
    if (!before) return;
    for (const part of parts)
      if (!before.parts.has(part)) tween(part as HTMLElement)({ opacity: 0 });
    // The spinner leaves and the text takes its place.
    if (before.start !== start) {
      const x = transformOf(column).e + before.start - start;
      moveText.current ??= tween(column);
      moveText.current({ x });
    }
  });

  return { surface, content, text };
}

/**
 * The entry and the exit of a part inside the toast (`group`), in CSS. `!` on the exit: an engine's
 * inline styles are still there when the SDK samples the exit's transitions.
 */
const partMotion =
  "transition-[opacity,translate,scale] duration-(--motion-spring-duration) ease-(--motion-spring) group-data-ending-style:transition-[opacity,translate,scale]! group-data-ending-style:duration-(--motion-duration-fast) group-data-ending-style:ease-(--motion-ease-out) motion-reduce:transition-none!";
const fadeExit = "group-data-ending-style:opacity-0!";
const fadeEntry = "group-data-starting-style:opacity-0";

const LED: Record<Exclude<ToastType, "loading">, string> = {
  default: "bg-muted-foreground/60",
  info: "bg-info",
  warning: "bg-warning",
  success: "bg-signal shadow-[0_0_8px_var(--signal-glow)]",
  error: "bg-destructive shadow-[0_0_8px_var(--destructive-glow)]",
};

function ToastIndicator({ type }: { type: Exclude<ToastType, "loading"> }) {
  return <span aria-hidden="true" className={cn("size-2 rounded-full", LED[type])} />;
}

function ToastItem({
  item,
  entry,
  indicator,
  manager,
  animationEngine,
  motion,
}: {
  animationEngine?: AnimationEngine;
  motion?: MotionPreference;
  item: SDKToastData<React.ReactNode>;
  entry: ReturnType<typeof usePopupEntry>;
  indicator: boolean;
  manager: SDKToaster<React.ReactNode>;
}) {
  const type = item.type;
  const data = item.data as ToastData | undefined;
  const onRemove = React.useRef(data?.onRemove);
  React.useLayoutEffect(() => {
    onRemove.current = data?.onRemove;
  }, [data?.onRemove]);
  React.useEffect(
    () => () => {
      // A queued toast may leave the region temporarily when its visible limit is reached.
      queueMicrotask(() => {
        if (!manager.toasts().some((toast) => toast.id === item.id)) onRemove.current?.();
      });
    },
    [item.id, manager],
  );
  // A toast added with `data: { motion: false }` is there without an entry (a notice the page
  // opens on); it still leaves and moves in the stack on the shared motion.
  const still = data?.motion === false && entry.mode !== "instant";
  const entryRef = still ? undefined : entry.ref;
  const css = !still && entry.mode === "css";
  const instant = entry.mode === "instant" && "transition-none!";
  const fade = cn(partMotion, fadeExit, css && fadeEntry, instant);
  const update = useUpdateTravel(entry.tween);

  return (
    <Toast
      data-entry={still ? "none" : entry.mode}
      data-animation-engine={entry.engine}
      // Position, stack and swipe. The entry, the exit and an update play on the parts inside, so
      // none of them holds this transform while the stack or a finger moves it.
      className={cn(
        "[--gap:0.5rem] [--height:var(--toast-front-height,var(--toast-height))] [--offset-y:calc(var(--toast-offset)*-1+calc(var(--toast-index)*var(--gap)*-1)+var(--toast-swipe-y,0px))] [--peek:0.5rem] [--scale:calc(max(0,1-(var(--toast-index)*0.06)))] [--shrink:calc(1-var(--scale))]",
        // Inside the native region's stacking context, the newest toast sits on top.
        "group absolute start-0 bottom-0 z-[calc(var(--layer-popup)-var(--toast-index))] h-(--height) w-full origin-bottom rounded-popup text-popover-foreground select-none data-expanded:h-(--toast-height)",
        "[transform:translateX(var(--toast-swipe-x,0px))_translateY(calc(var(--toast-swipe-y,0px)-(var(--toast-index)*var(--peek))-(var(--shrink)*var(--height))))_scale(var(--scale))] data-expanded:[transform:translateX(var(--toast-swipe-x,0px))_translateY(calc(var(--offset-y)))]",
        "after:absolute after:inset-x-0 after:top-full after:h-[calc(var(--gap)+1px)] after:content-['']",
        // The stack reflows on the shared spring. A toast that arrives takes its place at once.
        "transition-[transform,translate,scale,outline-color,outline-offset] duration-(--motion-spring-duration) ease-(--motion-spring) data-starting-style:transition-none!",
        "data-ending-style:duration-(--motion-duration-fast) data-ending-style:ease-(--motion-ease-out)",
        // A swipe keeps its slide out of the side it was thrown to.
        "data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-y,0px)+150%))] data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-x,0px)-150%))_translateY(var(--offset-y))] data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-x,0px)+150%))_translateY(var(--offset-y))]",
        "data-swiping:duration-0 data-[entry=instant]:transition-none! motion-reduce:transition-none!",
      )}
    >
      <div
        ref={entryRef}
        data-slot="toast-panel"
        className={cn(
          partMotion,
          css &&
            "group-data-starting-style:translate-y-(--motion-enter-distance) group-data-starting-style:scale-(--motion-enter-scale)",
          // Exit, the same for every engine (Instrument §4): fade and settle (two thirds back to rest)
          // where it stands, in the fast duration.
          "relative origin-bottom group-data-ending-style:scale-[calc(1-(1-var(--motion-enter-scale))*2/3)]!",
          instant,
        )}
      >
        <div
          ref={update.surface}
          data-slot="toast-height"
          className="absolute inset-x-0 top-0 h-(--height) origin-bottom transition-none group-data-expanded:h-(--toast-height)"
        >
          <div
            ref={entryRef}
            data-slot="toast-surface"
            className={cn(
              "h-full rounded-popup border border-(--floating-border) surface-floating",
              fade,
            )}
          />
        </div>
        <div ref={update.content} data-slot="toast-content" className="relative">
          <div ref={entryRef} data-slot="toast-fade" className={fade}>
            <div className="flex items-start gap-3 p-(--panel-space) transition-opacity duration-(--motion-duration) ease-(--motion-ease-out) group-not-data-[front]:group-not-data-expanded:pointer-events-none group-not-data-[front]:group-not-data-expanded:opacity-0 group-data-[entry=instant]:transition-none motion-reduce:transition-none">
              {/* A job bar supplies the loading indicator; do not repeat it with the spinner. */}
              {type === "loading" && data?.progress === undefined ? (
                <span className="flex h-5 shrink-0 items-center">
                  <Progress
                    animationEngine={animationEngine}
                    motion={motion}
                    shape="circular"
                    indeterminate
                    size="sm"
                    aria-hidden="true"
                  />
                </span>
              ) : indicator && type !== "loading" ? (
                <span className="flex h-5 shrink-0 items-center">
                  <ToastIndicator type={type} />
                </span>
              ) : null}
              <div ref={update.text} className="flex min-w-0 flex-1 flex-col gap-1 wrap-break-word">
                <ToastTitle className="type-heading text-sm leading-5 text-balance">{ui(item.title)}</ToastTitle>
                <ToastDescription className="text-ui text-pretty text-muted-foreground" />
                {data?.progress !== undefined && (
                  <Progress
                    animationEngine={animationEngine}
                    motion={motion}
                    className="mt-2"
                    aria-label={phrase("Job progress")}
                    size="sm"
                    value={data.progress}
                    eta={data.eta}
                    showValue={data.progress !== null}
                  />
                )}
              </div>
              {item.action ? (
                <ToastAction
                  {...data?.actionProps}
                  render={
                    <Button
                      size="sm"
                      variant="secondary"
                      animationEngine={animationEngine}
                      motion={motion}
                    />
                  }
                  className={cn("shrink-0", data?.actionProps?.className)}
                />
              ) : null}
              {item.dismissible !== false && (
                <ToastClose
                  aria-label={ui(typeof item.title === "string" ? "Dismiss notification: " + item.title : "Dismiss")}
                  // The key draws at 24 px and takes a press 8 px around it.
                  className="relative -me-2 flex size-6 shrink-0 items-center justify-center rounded-control-sm text-muted-foreground transition-[color,background-color] duration-(--motion-duration-fast) ease-(--motion-ease-out) outline-none after:absolute after:-inset-2 after:content-[''] hover:bg-foreground/8 hover:text-foreground focus-visible:outline-(length:--focus-ring-width) focus-visible:outline-offset-(--focus-ring-offset) focus-visible:outline-focus-ring focus-visible:outline-solid active:press-veil [&_svg]:size-4"
                >
                  <AppIcon name="x" />
                </ToastClose>
              )}
            </div>
          </div>
        </div>
      </div>
    </Toast>
  );
}

type ToasterProps = Omit<
  ToastRegionProps,
  "children" | "toaster" | "className" | "side" | "align"
> & {
  className?: string;
  animationEngine?: AnimationEngine;
  motion?: MotionPreference;
  /** The queue this stack renders. Default: the app-wide toast. */
  manager?: SDKToaster<React.ReactNode>;
  container?: HTMLElement | null;
  placement?: "viewport" | "container";
  indicator?: boolean;
  children?: React.ReactNode;
};

/** UI SDK's top-layer region is viewport-relative, even when its DOM is inside a scene. */
function useRegionBounds(
  container: HTMLElement | null | undefined,
  placement: ToasterProps["placement"],
) {
  const [bounds, setBounds] = React.useState<React.CSSProperties>();
  React.useLayoutEffect(() => {
    if (placement !== "container" || !container) {
      setBounds(undefined);
      return;
    }
    const update = () => {
      const rect = container.getBoundingClientRect();
      const rtl = getComputedStyle(container).direction === "rtl";
      setBounds({
        insetInlineEnd: (rtl ? rect.left : document.documentElement.clientWidth - rect.right) + 16,
        bottom: window.innerHeight - rect.bottom + 16,
        width: `min(22rem, ${Math.max(0, rect.width - 32)}px)`,
      });
    };
    const observer = new ResizeObserver(update);
    observer.observe(container);
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [container, placement]);
  return bounds;
}

function Toaster({
  className,
  animationEngine,
  motion,
  manager = toast,
  container,
  placement = "viewport",
  indicator = false,
  children,
  style,
  ...props
}: ToasterProps) {
  const { motionStyle } = useMotion(motion);
  const portalContainer = usePortalContainer();
  const host = container ?? portalContainer;
  const bounds = useRegionBounds(host, placement);
  const entry = usePopupEntry({
    from: toastEntryFrom,
    lifecycle: toastLifecycle,
    animationEngine,
    motion,
  });
  return (
    <>
      {children}
      <ToastRegion
        {...props}
        toaster={manager}
        container={host}
        data-name="toaster"
        data-placement={placement}
        className={cn(
          "fixed end-4 bottom-4 m-0 h-(--toast-front-height,0px) w-[calc(100vw-2rem)] overflow-visible border-0 bg-transparent p-0 text-inherit data-expanded:h-[calc(var(--toast-stack-height,0px)+(max(0,var(--toast-count,1)-1)*0.5rem))] sm:end-6 sm:bottom-6 sm:w-[22rem]",
          className,
        )}
        style={(state) => ({
          ...motionStyle,
          ...bounds,
          ...(typeof style === "function" ? style(state) : style),
        })}
      >
        {(item) => (
          <ToastItem
            item={item}
            entry={entry}
            indicator={indicator}
            manager={manager}
            animationEngine={animationEngine}
            motion={motion}
          />
        )}
      </ToastRegion>
    </>
  );
}

export { Toaster, toast, createToaster };
