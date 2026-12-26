"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Checkbox as CheckboxPrimitive, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { renderElement } from "@ui-sdk/react/primitive";
import { useComposedRefs } from "@/the-kit/lib/compose-refs";
import { useFieldControl } from "@ui-sdk/react/field";

import { AppIcon } from "@/the-kit/components/theme/icon-library";
import { useEnginePose, type AnimationEngine } from "@/the-kit/lib/animation";
import { CHOICE_POSE } from "@/the-kit/lib/key-motion";
import { SelectionFeedback } from "@/the-kit/lib/animation/selection-feedback";
import { cn } from "@/the-kit/lib/custom-ui-utils";
import { useControlSkin, type ControlSkin } from "@/the-kit/lib/control-skin";
import type { MotionPreference } from "@/the-kit/lib/animation/motion";
import { withMotionStyle } from "@/the-kit/lib/animation/motion-style";
import { useMotion } from "@/the-kit/lib/animation/runtime";

/**
 * Instrument checkbox: a small square well. Checking it lights the well with the signal and a soft
 * glow; the mark enters through the selected engine. Press sinks it like a button.
 */
const checkboxVariants = cva(
  [
    // The paint, sizes (16, 20, 24 px), states and skins live in styles/choice.css, keyed by
    // `data-choice`, `data-size` and `data-skin`, so a consumer's utilities still win over them.
    // One signal says "checked": the fill and its mark; the glow joins them where the theme's
    // State light is "Fill and LED" (`--state-led`).
    "peer relative grid shrink-0 touch-manipulation place-items-center outline-none",
    "focus-visible:outline-(length:--focus-ring-width) focus-visible:outline-solid focus-visible:outline-offset-(--focus-ring-offset) focus-visible:outline-focus-ring",
    "data-disabled:pointer-events-none",
  ].join(" "),
  {
    variants: {
      variant: { default: "", outline: "" },
      size: { sm: "", md: "", lg: "" },
    },
    defaultVariants: { variant: "default", size: "md" },
  },
);

function Checkbox({
  className,
  variant: variantProp,
  appearance = "box",
  size = "md",
  indeterminate = false,
  indicator,
  indeterminateIndicator,
  animationEngine,
  motion,
  skin: skinProp,
  uncheckedValue,
  inputRef,
  ref,
  render,
  onCheckedChange,
  ...props
}: Omit<
  React.ComponentProps<typeof CheckboxPrimitive>,
  "checked" | "defaultChecked" | "onCheckedChange"
> & {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (
    checked: boolean,
    details: Parameters<
      NonNullable<React.ComponentProps<typeof CheckboxPrimitive>["onCheckedChange"]>
    >[1],
  ) => void;
  indeterminate?: boolean;
  uncheckedValue?: string;
  inputRef?: React.Ref<HTMLInputElement>;
} & VariantProps<typeof checkboxVariants> & {
    appearance?: "box" | "check" | "eye" | "lock";
    /** Replaces the check mark. */
    indicator?: React.ReactNode;
    /** Replaces the mixed-state bar. */
    indeterminateIndicator?: React.ReactNode;
    /**
     * The look: `instrument` (a recessed well lit by the signal, default), `flat` (a product box
     * filled with the primary), `hardware` (a latch cap that sinks and lights its mark) or
     * `minimal` (a hairline box for dense tables). `neon` draws as `instrument`. Follows the
     * nearest `ControlSkinProvider`.
     */
    skin?: ControlSkin;
    animationEngine?: AnimationEngine;
    /** This instance's motion: a preset name, a partial config, or `false` for none. */
    motion?: MotionPreference;
  }) {
  const variant = variantProp ?? "default";
  const skin = useControlSkin(skinProp);
  const { motionStyle } = useMotion(motion);
  const field = useFieldControl();
  const formName = props.name ?? field?.name;
  const rootRef = React.useRef<HTMLButtonElement>(null);
  const composedRef = useComposedRefs(ref, rootRef);
  // The press sink (`:active` in styles/choice.css) plays on the selected engine. Under
  // reduceMotion the hook stays off and choice.css drops the transitions.
  useEnginePose(rootRef, { ...CHOICE_POSE, animationEngine, motion });
  React.useImperativeHandle(
    inputRef,
    () => rootRef.current?.nextElementSibling as HTMLInputElement,
    [],
  );
  React.useLayoutEffect(() => {
    const root = rootRef.current;
    const input = root?.nextElementSibling;
    if (!root || !(input instanceof HTMLInputElement)) return;
    // The SDK synchronizes its native input from the boolean checked state. Keep our independent
    // mixed property after that synchronization, without changing which value submits.
    const sync = () => {
      input.indeterminate = root.hasAttribute("data-indeterminate");
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-checked", "data-unchecked", "data-indeterminate"],
    });
    return () => observer.disconnect();
  });
  return (
    <CheckboxPrimitive
      ref={composedRef}
      onCheckedChange={(checked, details) => onCheckedChange?.(checked === true, details)}
      render={(partProps, state) =>
        renderElement(
          "button",
          {
            ...partProps,
            ...(indeterminate ? { "aria-checked": "mixed", "data-indeterminate": "" } : {}),
          },
          render,
          { ...state, indeterminate: indeterminate || state.indeterminate },
        )
      }
      data-choice="checkbox"
      data-skin={skin}
      data-variant={variant}
      data-appearance={appearance}
      data-size={size ?? "md"}
      className={cn(
        checkboxVariants({ variant, size }),
        appearance !== "box" &&
          variantProp === undefined &&
          "border-transparent bg-transparent text-muted-foreground shadow-none hover:bg-foreground/7 data-checked:border-transparent data-checked:bg-transparent data-checked:text-signal-text data-checked:shadow-none data-indeterminate:border-transparent data-indeterminate:bg-transparent data-indeterminate:text-signal-text data-indeterminate:shadow-none",
        className,
      )}
      {...props}
      style={withMotionStyle(motionStyle, props.style)}
    >
      {(state) => (
        <>
          {uncheckedValue !== undefined && formName && !state.checked && (
            <input
              type="hidden"
              name={formName}
              form={props.form}
              value={uncheckedValue}
              disabled={state.disabled}
            />
          )}
          {appearance === "box" ? (
            <CheckboxIndicator
              keepMounted
              className="grid place-content-center"
              render={(indicatorProps, state) => (
                <span {...indicatorProps}>
                  <SelectionFeedback
                    active={state.checked || indeterminate || state.indeterminate}
                    animationEngine={animationEngine}
                    motion={motion}
                    className="grid place-items-center"
                  >
                    {indeterminate || state.indeterminate
                      ? (indeterminateIndicator ?? (
                          <span data-name="checkbox-bar" className="block" />
                        ))
                      : (indicator ?? <AppIcon name="check" />)}
                  </SelectionFeedback>
                </span>
              )}
            />
          ) : (
            <span className="relative grid place-items-center" aria-hidden="true">
              <SelectionFeedback
                active={!state.checked && !indeterminate && !state.indeterminate}
                animationEngine={animationEngine}
                motion={motion}
                className="grid place-items-center"
              >
                <AppIcon
                  name={
                    appearance === "eye" ? "eye-off" : appearance === "lock" ? "lock-open" : "minus"
                  }
                />
              </SelectionFeedback>
              <SelectionFeedback
                active={state.checked || indeterminate || state.indeterminate}
                animationEngine={animationEngine}
                motion={motion}
                className="absolute inset-0 grid place-items-center"
              >
                {indeterminate || state.indeterminate
                  ? (indeterminateIndicator ?? <AppIcon name="minus" />)
                  : (indicator ?? (
                      <AppIcon
                        name={
                          appearance === "eye" ? "eye" : appearance === "lock" ? "lock" : "check"
                        }
                      />
                    ))}
              </SelectionFeedback>
            </span>
          )}
        </>
      )}
    </CheckboxPrimitive>
  );
}

export { Checkbox, checkboxVariants };
