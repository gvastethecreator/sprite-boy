"use client";

import * as React from "react";

import { cn } from "@/the-kit/lib/custom-ui-utils";

/**
 * A popup's static first frame: the open popup as plain inert markup in the pre-rendered
 * page, placed under its trigger by CSS anchor positioning, so a popup shown open on load paints
 * with the page. The live native popup can only open after
 * hydration. The server renders the frame; the client keeps that HTML as it is (React does not
 * hydrate it, so it costs no hydration work) until the live popup replaces it, opened with no
 * entry, in one commit. A browser without anchor positioning shows no frame, as before.
 *
 * A root takes `staticFrame` and wraps its tree in `StaticPopupAnchor`; its trigger takes the
 * anchor's name and the open state (`useStaticTrigger`); its content renders `StaticPopupFrame`
 * instead of the live popup while `staticFrame` holds; inside the frame each part renders its own
 * markup in place (`useInStaticPopup`) with no UI SDK context.
 */

type Side = "top" | "bottom" | "left" | "right" | "start" | "end";
type SideOption = Side | "inline-start" | "inline-end";
type Align = "start" | "center" | "end";

const StaticAnchorContext = React.createContext<string | null>(null);
const StaticPopupContext = React.createContext(false);
const KEEP_HTML = { __html: "" };

/** True for a popup part rendered inside a static first frame (on the server only). */
export function useInStaticPopup() {
  return React.useContext(StaticPopupContext);
}

/** Names the anchor of a root's static first frame while `active`. */
export function StaticPopupAnchor({
  active,
  children,
}: {
  active: boolean;
  children: React.ReactNode;
}) {
  const id = React.useId();
  const name = active ? `--static-popup-${id.replace(/[^\w-]/g, "")}` : null;
  return <StaticAnchorContext.Provider value={name}>{children}</StaticAnchorContext.Provider>;
}

/** True while the root shows its static first frame: the content renders it instead of the live popup. */
export function useStaticFrame() {
  return React.useContext(StaticAnchorContext) !== null;
}

/**
 * The trigger's props while its static first frame shows: the anchor name the frame is placed
 * against, and the open state the live trigger shows (`data-open`: a turned chevron, a lit edge).
 */
export function useStaticTrigger<S>(style: S): {
  style: S;
  "data-open"?: "";
} {
  const name = React.useContext(StaticAnchorContext);
  if (!name || typeof style === "function") return { style };
  return {
    style: { ...(style as React.CSSProperties | undefined), anchorName: name } as S,
    "data-open": "",
  };
}

/** A primitive button part in a static first frame: its `render` element, or a plain button. */
export function StaticButton({
  render,
  className,
  children,
  "aria-pressed": pressed,
  "aria-label": label,
}: {
  render?: unknown;
  className?: unknown;
  children?: unknown;
  "aria-pressed"?: React.AriaAttributes["aria-pressed"];
  "aria-label"?: string;
}) {
  if (React.isValidElement<{ children?: React.ReactNode }>(render)) {
    return children === undefined
      ? render
      : React.cloneElement(render, { children: children as React.ReactNode });
  }
  return (
    <button
      type="button"
      className={typeof className === "string" ? className : undefined}
      aria-pressed={pressed}
      aria-label={label}
    >
      {children as React.ReactNode}
    </button>
  );
}

/** A class name a primitive part takes as a string or a function of its state: the string only. */
export function staticClass(className: unknown) {
  return typeof className === "string" ? className : undefined;
}

/** Collision padding for the inert first frame. */
const COLLISION_PADDING = 5;

/** The margin that holds the popup off its trigger: on the edge that faces it. */
const SIDE_MARGIN: Record<Side, string> = {
  bottom: "marginTop",
  top: "marginBottom",
  left: "marginRight",
  right: "marginLeft",
  start: "marginInlineEnd",
  end: "marginInlineStart",
};

/**
 * The positioner of a static first frame: placed like the live popup (side, align, offsets,
 * the 5 px collision padding of a centred popup), with the room variables used by the live content
 * (`--available-width`, `--available-height`), above the page on the popup layer.
 */
export function StaticPopupFrame({
  side: sideOption = "bottom",
  align = "center",
  sideOffset: sideOffsetProp,
  alignOffset: alignOffsetProp,
  matchAnchorWidth = false,
  className,
  children,
}: {
  side?: SideOption;
  align?: Align;
  /** A number, as the live popup takes it; an offset function places the frame at 0. */
  sideOffset?: unknown;
  alignOffset?: unknown;
  /**
   * At least as wide as the trigger, as a popup whose width reads `--anchor-width` (Select). Only
   * the anchored frame can read the anchor's size, so it takes the width and the popup fills it.
   */
  matchAnchorWidth?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const anchor = React.useContext(StaticAnchorContext);
  const sideOffset = typeof sideOffsetProp === "number" ? sideOffsetProp : 0;
  const alignOffset = typeof alignOffsetProp === "number" ? alignOffsetProp : 0;
  const side = sideOption.replace("inline-", "") as Side;
  const block = side === "top" || side === "bottom";
  // `start` and `end` follow the reading direction, as the live popup does.
  const place = side === "start" || side === "end" ? `self-x-${side}` : side;
  const axis = block ? "Inline" : "Block";
  // Lined up with one edge of the trigger, the popup runs the other way. A centred frame wider than
  // the room around its trigger shifts to stay in the viewport, as floating-ui's shift does; the
  // margins keep floating-ui's 5 px collision padding from the edge.
  const [area, margin] =
    align === "center"
      ? [place, { [`margin${axis}`]: COLLISION_PADDING }]
      : align === "start"
        ? [`${place} span-self-${block ? "x" : "y"}-end`, { [`margin${axis}Start`]: alignOffset }]
        : [`${place} span-self-${block ? "x" : "y"}-start`, { [`margin${axis}End`]: alignOffset }];
  const style: Record<string, unknown> = {
    positionAnchor: anchor ?? undefined,
    positionArea: area,
    ...margin,
    [SIDE_MARGIN[side]]: sideOffset,
    ...(matchAnchorWidth ? { minWidth: "anchor-size(width)" } : {}),
    "--available-width": "100vw",
    "--available-height": "100dvh",
  };
  const frame = {
    "data-slot": "popup-static",
    inert: true,
    "aria-hidden": true,
    className: cn("fixed z-(--layer-popup) hidden supports-[anchor-name:--a]:block", className),
    style: style as React.CSSProperties,
  } as const;
  if (typeof window === "undefined") {
    return (
      <div {...frame}>
        <StaticPopupContext.Provider value>{children}</StaticPopupContext.Provider>
      </div>
    );
  }
  return <div {...frame} suppressHydrationWarning dangerouslySetInnerHTML={KEEP_HTML} />;
}
