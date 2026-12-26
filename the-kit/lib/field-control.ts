"use client";

import * as React from "react";
import { cva } from "class-variance-authority";

import { readFrame, useEnginePlayer, useEnginePose, type AnimationEngine } from "@/the-kit/lib/animation";
import type { MotionPreference } from "@/the-kit/lib/animation/motion";

/**
 * The field family's surface: Input, Textarea, Select's trigger, Combobox, Date field, Number field,
 * Input OTP and Prompt input draw their box from this one recipe, so a form never mixes a raised
 * key with a recessed well. Each surface sets only the `--fs-*` values it changes; the well (A) is
 * the fallback of every value. `raised`, `display` and `glass` set theirs in `styles/fields.css`.
 * The shell carries `data-field-surface`, `data-readonly`, `data-invalid`, `data-loading` and
 * `data-disabled`; the real control inside a wrapper carries `data-field-control`.
 */
export type FieldSurface = "default" | "outline" | "ghost" | "raised" | "display" | "glass";

export const fieldSurfaceVariants = cva(
  [
    "relative rounded-control border text-[color:var(--fs-ink,var(--foreground))]",
    "border-[var(--fs-edge,var(--control-edge))] bg-[var(--fs-bg,var(--well))] bg-(image:--fs-image) shadow-[var(--fs-shadow,var(--well-shadow)),inset_0_calc(var(--fs-sill-w,-1px)*var(--field-sill))_0_var(--fs-sill-c,var(--fs-sill-rest,var(--field-sill-rest)))]",
    // The sill: at rest a 1 px light catch along the inside of the bottom edge, where a recessed
    // well meets the light. While the field is live (focused by any means) it lights as a crisp
    // 2 px line of the signal, the way a bezel lamp shows a channel is armed. It never blurs; the
    // keyboard ring still comes on top of it. `--field-sill: 0` turns it off.
    "focus-within:[--fs-sill-w:-2px] focus-within:[--fs-sill-c:var(--fs-sill,var(--signal))]",
    "data-invalid:[--fs-sill:var(--destructive-text)] data-readonly:[--fs-sill:var(--control-edge)]",
    "transition-[background-color,border-color,box-shadow,opacity] duration-(--motion-duration-fast) ease-(--motion-ease-out) motion-reduce:transition-none",
    "hover:border-[var(--fs-edge-hover,var(--field-edge-hover))]",
    "focus-visible:border-[var(--fs-edge-focus,var(--field-edge-focus))] has-[[data-field-control]:focus-visible]:border-[var(--fs-edge-focus,var(--field-edge-focus))]",
    "focus-visible:outline-(length:--focus-ring-width) focus-visible:outline-offset-(--focus-ring-offset) focus-visible:outline-focus-ring focus-visible:outline-solid",
    "has-[[data-field-control]:focus-visible]:outline-(length:--focus-ring-width) has-[[data-field-control]:focus-visible]:outline-offset-(--focus-ring-offset) has-[[data-field-control]:focus-visible]:outline-focus-ring has-[[data-field-control]:focus-visible]:outline-solid",
    // Read-only: the well flattens to the page (no depth, no hover), so it reads as a value you
    // can select and copy, not as one you can type; the 3:1 edge stays.
    "data-readonly:bg-none data-readonly:bg-[var(--fs-bg-readonly,transparent)] data-readonly:[--fs-shadow:0_0_transparent] data-readonly:[--fs-sill-rest:transparent] data-readonly:hover:border-[var(--fs-edge,var(--control-edge))]",
    // Autofill: a faint signal wash and edge, so the person sees what the browser filled in.
    // The browser paints its own fill with `!important`, which only a transition outranks, so on a
    // bare control the colour waits there for good and the wash is an inset shadow over the surface.
    "autofill:[transition:background-color_0s_600000s]!",
    "has-[:autofill]:bg-none has-[:autofill]:bg-[color-mix(in_oklab,var(--signal)_var(--field-autofill-tint),var(--fs-bg,var(--well)))] has-[:autofill]:border-[color-mix(in_oklab,var(--signal)_45%,var(--fs-edge,var(--control-edge)))]",
    "autofill:border-[color-mix(in_oklab,var(--signal)_45%,var(--fs-edge,var(--control-edge)))] autofill:shadow-[inset_0_0_0_100vmax_color-mix(in_oklab,var(--signal)_var(--field-autofill-tint),var(--fs-bg,var(--well))),var(--fs-shadow,var(--well-shadow))]",
    // The invalid edge is the destructive ink, not its fill, so it holds 3:1 on every surface.
    "data-invalid:border-destructive-text data-invalid:hover:border-destructive-text data-invalid:bg-[color-mix(in_oklab,var(--destructive)_var(--field-invalid-tint),var(--fs-bg,var(--well)))]",
    // Forced colours paint every edge in one system colour, so invalid also changes the edge's
    // line: dashed, readable without colour.
    "forced-colors:data-invalid:border-dashed",
    "data-disabled:pointer-events-none data-disabled:cursor-not-allowed data-disabled:opacity-(--disabled-opacity)",
  ].join(" "),
  {
    variants: {
      variant: {
        default:
          "[--fs-bg:color-mix(in_oklab,var(--well),var(--foreground)_var(--field-well-lift))]",
        outline:
          "[--fs-bg:transparent] [--fs-edge:color-mix(in_oklab,var(--control-edge),var(--foreground)_var(--field-outline-edge))] [--fs-shadow:0_0_transparent] [--fs-sill-rest:transparent] hover:[--fs-bg:color-mix(in_oklab,var(--foreground)_var(--field-outline-wash),transparent)]",
        // Ghost fields are for inline editing inside a bordered context; they show an edge on hover.
        ghost:
          "[--fs-bg:transparent] [--fs-edge-hover:color-mix(in_oklab,var(--control-edge)_var(--field-ghost-edge),transparent)] [--fs-edge:transparent] [--fs-shadow:0_0_transparent] [--fs-sill-rest:transparent] focus-within:[--fs-edge:var(--control-edge)] hover:[--fs-bg:color-mix(in_oklab,var(--foreground)_var(--field-ghost-wash),transparent)]",
        raised: "",
        display: "",
        glass: "",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

/** The data attributes a field shell writes for `fieldSurfaceVariants`. */
export function fieldShellAttributes({
  variant = "default",
  readOnly,
  invalid,
  loading,
  disabled,
}: {
  variant?: FieldSurface | null;
  readOnly?: boolean;
  invalid?: boolean;
  loading?: boolean;
  disabled?: boolean;
}) {
  return {
    "data-field-surface": variant ?? "default",
    "data-readonly": readOnly || undefined,
    "data-invalid": invalid || undefined,
    "data-loading": loading || undefined,
    "data-disabled": disabled || undefined,
  } as const;
}

/**
 * The keys inside a field (clear, copy, reveal, steppers, a Select or Date field trigger:
 * `data-field-key`) sink in 60 ms and spring back. Their classes define the pressed pose.
 */
const FIELD_KEY_POSE = {
  parts: "[data-field-key]",
  press: { duration: 60, ease: "cubic-bezier(0.16,1,0.3,1)" },
  release: { ease: "spring" },
};

/**
 * Plays a field's key presses, and the turn of its chevrons (`data-field-chevron`, turned by
 * their classes under `data-open`), on the selected engine. The CSS engine and reduced motion
 * leave both to the classes. `self` poses the root too, for a trigger that is the key itself.
 */
export function useFieldKeyMotion(
  rootRef: React.RefObject<Element | null>,
  {
    animationEngine,
    motion,
    self,
    enabled = true,
  }: {
    animationEngine?: AnimationEngine;
    motion?: MotionPreference;
    self?: boolean;
    enabled?: boolean;
  } = {},
) {
  useEnginePose(rootRef, { ...FIELD_KEY_POSE, animationEngine, motion, self, enabled });
  const {
    engine,
    reduceMotion,
    motion: timing,
    play,
    set,
    stop,
  } = useEnginePlayer(animationEngine, motion);
  const active = enabled && engine !== "css" && !reduceMotion;
  const latest = React.useRef({ play, set, stop, timing });
  React.useLayoutEffect(() => {
    latest.current = { play, set, stop, timing };
  });
  React.useEffect(() => {
    const root = rootRef.current;
    if (!active || !root) return;
    type Turn = { open: boolean; run: number; timer?: number };
    const turns = new Map<HTMLElement | SVGElement, Turn>();
    const isOpen = (chevron: Element) => {
      const holder = chevron.closest("[data-open]");
      return !!holder && root.contains(holder);
    };
    const lift = (chevron: HTMLElement | SVGElement) => {
      latest.current.stop(chevron);
      chevron.style.removeProperty("transform");
      chevron.style.removeProperty("rotate");
      // A tween leaves `transition: none`; the icon keeps its colour transition at rest.
      chevron.style.removeProperty("transition");
      chevron.style.transitionProperty = "color, opacity";
    };
    const update = () => {
      for (const chevron of root.querySelectorAll<SVGElement>("[data-field-chevron]")) {
        const open = isOpen(chevron);
        const turn = turns.get(chevron);
        if (!turn) {
          // The engine owns the turn from here, so the classes switch without a transition.
          lift(chevron);
          turns.set(chevron, { open, run: 0 });
          continue;
        }
        if (turn.open === open) continue;
        const moving = turn.timer !== undefined;
        const from = moving ? Math.abs(readFrame(chevron).rotateZ) : turn.open ? 180 : 0;
        const to = open ? 180 : 0;
        turn.open = open;
        const run = ++turn.run;
        window.clearTimeout(turn.timer);
        lift(chevron);
        // The transform carries the angle while the tween runs.
        chevron.style.rotate = "none";
        latest.current.play(chevron, { rotateZ: from }, { rotateZ: to }, { ease: "spring" });
        turn.timer = window.setTimeout(() => {
          // A stopped Motion tween can render once more, so write the end and hand back later.
          latest.current.set(chevron, { rotateZ: to });
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              if (turn.run !== run) return;
              turn.timer = undefined;
              lift(chevron);
            }),
          );
        }, latest.current.timing.springDurationMs + 40);
      }
    };
    update();
    const observer = typeof MutationObserver === "undefined" ? null : new MutationObserver(update);
    observer?.observe(root, {
      attributes: true,
      attributeFilter: ["data-open"],
      childList: true,
      subtree: true,
    });
    return () => {
      observer?.disconnect();
      for (const [chevron, turn] of turns) {
        turn.run += 1;
        window.clearTimeout(turn.timer);
        lift(chevron);
        chevron.style.removeProperty("transition-property");
      }
    };
  }, [active, engine, rootRef]);
}

export type FieldInteraction = {
  dirty: boolean;
  touched: boolean;
  filled: boolean;
  messages: string[];
  validity: ValidityState | null;
  revealed: boolean;
  invalid: boolean;
  /** The field asks for a value: `required` on the Field, or a required control inside it. */
  required: boolean;
  disabled: boolean;
  animationEngine?: AnimationEngine;
  motion?: MotionPreference;
};

export const FieldInteractionContext = React.createContext<FieldInteraction | null>(null);
export function interactionAttributes(state: FieldInteraction | null) {
  return {
    "data-dirty": state?.dirty || undefined,
    "data-touched": state?.touched || undefined,
    "data-filled": state?.filled || undefined,
    "data-valid": (state?.revealed && state.validity?.valid && !state.invalid) || undefined,
  };
}

export function useFieldInteractionAttributes() {
  return interactionAttributes(React.useContext(FieldInteractionContext));
}

/** The enclosing Field's invalid, disabled and required state, for shells that are not UI SDK controls. */
export function useFieldInteraction() {
  const state = React.useContext(FieldInteractionContext);
  return {
    invalid: state?.invalid ?? false,
    disabled: state?.disabled ?? false,
    required: state?.required ?? false,
  };
}
