"use client";

import * as React from "react";
import * as SelectPrimitive from "@ui-sdk/react/select";
import { cva, type VariantProps } from "class-variance-authority";

import { AppIcon } from "@/the-kit/components/theme/icon-library";
import { fieldSurfaceVariants, useFieldInteraction, useFieldKeyMotion } from "@/the-kit/lib/field-control";
import {
  floatingAnimatedPanelClass,
  floatingHoverClass,
  floatingPressClass,
  floatingLabelClass,
  floatingPopupClass,
  floatingSeparatorClass,
  nativePopoverResetClass,
  type FloatingSeparatorOption,
} from "@/the-kit/components/ui/floating-styles";
import type { AnimationEngine } from "@/the-kit/lib/animation";
import {
  anchoredEntryPose,
  popupEntryFrom,
  useMergedRef,
  usePopupEntry,
} from "@/the-kit/lib/animation/popup-entry";
import {
  StaticPopupAnchor,
  StaticPopupFrame,
  staticClass,
  useInStaticPopup,
  useStaticTrigger,
  useStaticFrame,
} from "@/the-kit/components/ui/static-popup";
import { useComposedRefs } from "@/the-kit/lib/compose-refs";
import {
  nonNativeButton,
  usePopupActions,
  type NativeButtonOption,
  type PopupActions,
} from "@/the-kit/lib/popup-trigger";
import { usePortalContainer } from "@/the-kit/lib/portal-container";
import { cn } from "@/the-kit/lib/custom-ui-utils";
import type { MotionPreference } from "@/the-kit/lib/animation/motion";
import { withMotionStyle } from "@/the-kit/lib/animation/motion-style";
import { useMotion } from "@/the-kit/lib/animation/runtime";

/**
 * Instrument select: a machined trigger over a UI SDK listbox. The trigger presses like a button
 * and its chevron turns on the shared spring; the list rises on the spring through the selected
 * engine and the chosen row reads from a signal light, not from a check mark.
 */
const selectTriggerFinishLayerClass =
  "isolate after:pointer-events-none after:absolute after:inset-0 after:z-(--layer-below) after:rounded-[inherit] after:bg-(image:--surface-button-gradient) after:shadow-(--surface-button-shadow) hover:after:shadow-(--surface-button-shadow-hover) active:after:shadow-(--surface-button-shadow-press)";

const selectTriggerVariants = cva(
  [
    // In a form the trigger is a field: it shares the field surface (the recessed well by default)
    // with Input and its family, so a row of fields reads as one. `raised` keeps the machined key
    // that presses like a button; `ghost` is for toolbars inside a bordered bar.
    "group/select-trigger relative flex min-w-36 touch-manipulation items-center gap-2 text-sm whitespace-nowrap text-foreground outline-none select-none",
    "data-placeholder:text-muted-foreground",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground",
  ].join(" "),
  {
    variants: {
      variant: {
        default: "active:border-[var(--fs-edge-focus,var(--field-edge-focus))]",
        outline: "active:border-[var(--fs-edge-focus,var(--field-edge-focus))]",
        display: "active:border-[var(--fs-edge-focus,var(--field-edge-focus))]",
        glass: "active:border-[var(--fs-edge-focus,var(--field-edge-focus))]",
        // The machined key: it sinks on press and springs back, like Button.
        raised: [
          selectTriggerFinishLayerClass,
          "origin-(--interaction-transform-origin) transition-[translate,scale,background-color,border-color,box-shadow,opacity] duration-(--motion-spring-duration) ease-(--motion-spring)",
          "hover:brightness-[1.12] motion-safe:active:translate-y-(--interaction-press-translate) motion-safe:active:scale-(--interaction-press-scale) active:brightness-100 active:shadow-(--control-shadow-press) active:duration-(--motion-press-duration) active:ease-(--motion-ease-out)",
          "motion-reduce:transform-none motion-reduce:translate-none motion-reduce:scale-none motion-reduce:transition-none",
        ].join(" "),
        ghost:
          "rounded-control border border-transparent bg-transparent transition-[background-color,opacity] duration-(--motion-duration-fast) ease-(--motion-ease-out) hover:bg-foreground/7 focus-visible:outline-(length:--focus-ring-width) focus-visible:outline-offset-(--focus-ring-offset) focus-visible:outline-focus-ring focus-visible:outline-solid active:bg-foreground/10 data-disabled:pointer-events-none data-disabled:cursor-not-allowed data-disabled:opacity-(--disabled-opacity) data-invalid:border-destructive-text motion-reduce:transition-none",
      },
      size: {
        sm: "min-h-(--control-height-sm) px-[calc(var(--control-padding-x)-0.25rem)] text-ui",
        default: "min-h-(--control-height) px-(--control-padding-x)",
        lg: "min-h-(--control-height-lg) px-[calc(var(--control-padding-x)+0.25rem)] text-base",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);
/** The root's value, for the rows of a static first frame (the chosen row is lit and highlighted). */
const StaticSelectValueContext = React.createContext<unknown>(undefined);
type SelectInteraction = "mouse" | "touch" | "pen" | "keyboard" | "";
type SelectFinalFocus =
  | boolean
  | HTMLElement
  | React.RefObject<HTMLElement | null>
  | ((closeType: SelectInteraction) => void | boolean | HTMLElement | null);
const SelectContext = React.createContext<{
  trigger: React.RefObject<HTMLButtonElement | null>;
  finalFocus: React.RefObject<SelectFinalFocus | undefined>;
  id?: string;
  highlightItemOnHover: boolean;
  appearance: "default" | "compact" | "ghost";
  animationEngine?: AnimationEngine;
  motion?: MotionPreference;
} | null>(null);

// Keep each selection mode paired with its value and change handler.
type WithoutItems<P> = P extends unknown ? Omit<P, "items"> : never;

function Select<T = string, Multiple extends boolean | undefined = false>({
  staticFrame = false,
  container,
  items,
  modal = true,
  inputRef,
  id,
  highlightItemOnHover = true,
  appearance = "default",
  onOpenChange,
  onOpenChangeComplete,
  controller,
  actionsRef,
  animationEngine,
  motion,
  ...props
}: WithoutItems<SelectPrimitive.SelectProps<T, Multiple>> & {
  /** The engine of this select's trigger and list. A part's own prop wins over it. */
  animationEngine?: AnimationEngine;
  /** This select's motion: a preset name, a partial config, or `false` for none. */
  motion?: MotionPreference;
  items?: Readonly<NonNullable<SelectPrimitive.SelectProps<T, Multiple>["items"]>>;
  inputRef?: React.Ref<HTMLTextAreaElement>;
  /** `close()` closes the list from anywhere. */
  actionsRef?: React.Ref<PopupActions>;
  id?: string;
  highlightItemOnHover?: boolean;
  appearance?: "default" | "compact" | "ghost";
  /**
   * Shows the open list as an inert static first frame in the pre-rendered page, under its trigger,
   * while the root itself stays closed (`static-popup.tsx`). Set it while the page hydrates, then
   * open the root with the content's `motion={false}`: the live list replaces the frame with no
   * entry.
   */
  staticFrame?: boolean;
}) {
  const scopedContainer = usePortalContainer();
  const [ownController] = React.useState(() =>
    SelectPrimitive.createSelectController<T, Multiple>(),
  );
  usePopupActions(controller ?? ownController, actionsRef);
  const trigger = React.useRef<HTMLButtonElement>(null);
  const finalFocus = React.useRef<SelectFinalFocus | undefined>(undefined);
  const closeType = React.useRef<SelectInteraction>("");
  React.useImperativeHandle(
    inputRef,
    () => trigger.current?.nextElementSibling as HTMLTextAreaElement,
    [],
  );
  const context = React.useMemo(
    () => ({
      trigger,
      finalFocus,
      id,
      highlightItemOnHover,
      appearance,
      animationEngine,
      motion,
    }),
    [id, highlightItemOnHover, appearance, animationEngine, motion],
  );
  return (
    <SelectContext.Provider value={context}>
      <StaticSelectValueContext.Provider value={props.value ?? props.defaultValue}>
        <StaticPopupAnchor active={staticFrame}>
          <SelectPrimitive.Select<T, Multiple>
            {...({
              ...props,
              items: items && [...items],
              modal,
              controller: controller ?? (actionsRef ? ownController : undefined),
              container: container ?? scopedContainer,
              onOpenChange: (next, details) => {
                if (!next) {
                  const event = details.event;
                  closeType.current =
                    event instanceof KeyboardEvent
                      ? "keyboard"
                      : event instanceof PointerEvent
                        ? ["mouse", "pen", "touch"].includes(event.pointerType)
                          ? (event.pointerType as SelectInteraction)
                          : ""
                        : event instanceof MouseEvent
                          ? "mouse"
                          : "";
                }
                onOpenChange?.(next, details);
              },
              onOpenChangeComplete: (next) => {
                if (!next && trigger.current) {
                  const requested = finalFocus.current;
                  const target =
                    typeof requested === "function"
                      ? requested(closeType.current)
                      : typeof requested === "object" && "current" in requested
                        ? requested.current
                        : requested;
                  const doc = trigger.current.ownerDocument;
                  if (doc.activeElement === trigger.current || doc.activeElement === doc.body) {
                    if (target instanceof HTMLElement) target.focus({ preventScroll: true });
                    else if (
                      target === false ||
                      (typeof requested === "function" && target === undefined)
                    )
                      trigger.current.blur();
                  }
                }
                onOpenChangeComplete?.(next);
              },
            } as SelectPrimitive.SelectProps<T, Multiple>)}
          />
        </StaticPopupAnchor>
      </StaticSelectValueContext.Provider>
    </SelectContext.Provider>
  );
}

function SelectGroup({ ...props }: React.ComponentProps<typeof SelectPrimitive.SelectGroup>) {
  if (useInStaticPopup()) {
    return (
      <div role="group" data-slot="select-group" className={staticClass(props.className)}>
        {props.children as React.ReactNode}
      </div>
    );
  }
  return <SelectPrimitive.SelectGroup {...props} />;
}

function SelectValue({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.SelectValue>) {
  return (
    <SelectPrimitive.SelectValue
      className={cn("min-w-0 flex-1 truncate text-start", className)}
      {...props}
    />
  );
}

function SelectTrigger({
  className,
  size: sizeProp,
  variant: variantProp,
  appearance: appearanceProp,
  readout,
  loading = false,
  children,
  style,
  ref,
  id,
  nativeButton = true,
  animationEngine,
  motion,
  ...props
}: Omit<React.ComponentProps<typeof SelectPrimitive.SelectTrigger>, "children"> & {
  children?: React.ReactNode;
} & NativeButtonOption &
  VariantProps<typeof selectTriggerVariants> & {
    /** A short mono value before the chevron, such as a unit or a count. */
    readout?: React.ReactNode;
    /** The options are on their way: a signal LED lights before the chevron; the trigger stays usable. */
    loading?: boolean;
    appearance?: "default" | "compact" | "ghost";
    /** Plays the key press and the chevron turn through this engine. Default: the select's. */
    animationEngine?: AnimationEngine;
    motion?: MotionPreference;
  }) {
  const context = React.useContext(SelectContext);
  const appearance = appearanceProp ?? context?.appearance ?? "default";
  const size = sizeProp ?? (appearance === "compact" ? "sm" : "default");
  const variant = variantProp ?? (appearance === "ghost" ? "ghost" : "default");
  const fieldShell = useFieldInteraction();
  const invalid =
    props["aria-invalid"] === true || props["aria-invalid"] === "true" || fieldShell.invalid;
  const ownRef = React.useCallback(
    (node: HTMLButtonElement | null) => {
      if (context) context.trigger.current = node;
      return () => {
        if (context?.trigger.current === node) context.trigger.current = null;
      };
    },
    [context?.trigger],
  );
  const keyRef = React.useRef<HTMLButtonElement | null>(null);
  const motionChoice = motion ?? context?.motion;
  const engineChoice = animationEngine ?? context?.animationEngine;
  useFieldKeyMotion(keyRef, { self: true, animationEngine: engineChoice, motion: motionChoice });
  const { motionStyle } = useMotion(motionChoice);
  const triggerRef = useMergedRef(ownRef, ref);
  return (
    <SelectPrimitive.SelectTrigger
      ref={useComposedRefs(keyRef, triggerRef)}
      id={id ?? context?.id}
      {...useStaticTrigger(withMotionStyle(motionStyle, style))}
      data-size={size}
      data-variant={variant}
      data-appearance={appearance}
      data-field-surface={variant === "ghost" ? undefined : variant}
      data-invalid={invalid || undefined}
      data-loading={loading || undefined}
      aria-busy={loading || undefined}
      className={cn(
        variant !== "ghost" && fieldSurfaceVariants({ variant }),
        selectTriggerVariants({ variant, size }),
        appearance !== "default" && "min-w-0",
        className,
      )}
      {...(nativeButton ? props : nonNativeButton(props))}
      aria-invalid={invalid || props["aria-invalid"]}
    >
      {children}
      {(readout !== null && readout !== undefined) && (
        <span
          data-slot="select-readout"
          className="shrink-0 font-mono text-2xs text-muted-foreground tabular-nums"
        >
          {readout}
        </span>
      )}
      {loading ? (
        <span
          aria-hidden="true"
          data-slot="select-busy"
          className="size-2 shrink-0 rounded-full bg-signal shadow-[0_0_8px_var(--signal-glow)]"
        />
      ) : null}
      <span className="flex shrink-0">
        <AppIcon
          name="chevron-down"
          data-field-chevron=""
          className="transition-transform duration-(--motion-spring-duration) ease-(--motion-spring) group-data-open/select-trigger:rotate-180 motion-reduce:transition-none"
        />
      </span>
    </SelectPrimitive.SelectTrigger>
  );
}

// The popup, not only the list, holds the available height: the scroll arrows sit inside it, so a
// long list shrinks to make room for them instead of pushing the popup past the viewport.
const SELECT_POPUP_CLASS = `${floatingPopupClass} relative flex max-h-[var(--select-available-height,var(--available-height))] flex-col max-w-(--available-width) min-w-[max(9rem,var(--anchor-width))] origin-(--transform-origin) transform-gpu overflow-hidden [contain:paint] backface-hidden`;
// The list scrolls, not the popup: UI SDK's scroll arrows watch it and stay at the popup's ends.
const SELECT_LIST_CLASS =
  "max-h-[var(--select-available-height,var(--available-height))] min-h-0 shrink overflow-x-hidden overflow-y-auto scroll-py-6 p-1";

function SelectContent({
  className,
  children,
  align = "center",
  side = "bottom",
  sideOffset = 8,
  alignItemWithTrigger = false,
  scrollButtonsKeepMounted = false,
  finalFocus,
  onPointerMoveCapture,
  onPointerOverCapture,
  onKeyDown,
  animationEngine,
  motion,
  ref,
  ...props
}: Omit<React.ComponentProps<typeof SelectPrimitive.SelectContent>, "children"> & {
  children?: React.ReactNode;
  finalFocus?: SelectFinalFocus;
  /** Keeps both scroll arrows in place, dimmed, while the list can't scroll their way. */
  scrollButtonsKeepMounted?: boolean;
  animationEngine?: AnimationEngine;
  /** This instance's motion: a preset name, a partial config, or `false` for none. */
  motion?: MotionPreference;
}) {
  const context = React.useContext(SelectContext);
  React.useLayoutEffect(() => {
    if (context) context.finalFocus.current = finalFocus;
  }, [context?.finalFocus, finalFocus]);
  const entry = usePopupEntry({
    from: alignItemWithTrigger ? popupEntryFrom : anchoredEntryPose,
    animationEngine: animationEngine ?? context?.animationEngine,
    motion: motion ?? context?.motion,
  });
  const popupRef = useMergedRef<HTMLDivElement>(entry.ref, ref);

  // The live content stays mounted beside the frame, closed, so it is placed with the root at once.
  // `items` makes the SDK root draw a default list until a content part has placed itself; a
  // content that mounts only when the root opens left that default list open beside it, and the
  // popup that took its place never showed.
  const frame = useStaticFrame() ? (
    <StaticPopupFrame
      side={side}
      align={align}
      sideOffset={sideOffset}
      matchAnchorWidth
      className="isolate"
    >
      <div
        data-slot="select-content"
        data-side={side}
        data-align={align}
        data-open=""
        data-entry="instant"
        className={cn(SELECT_POPUP_CLASS, floatingAnimatedPanelClass, staticClass(className))}
      >
        <div role="listbox" className={SELECT_LIST_CLASS}>
          {children}
        </div>
      </div>
    </StaticPopupFrame>
  ) : null;

  return (
    <>
      {frame}
      <SelectPrimitive.SelectContent
        align={align}
        side={side}
        sideOffset={sideOffset}
        alignItemWithTrigger={alignItemWithTrigger}
        ref={popupRef}
        data-animation-engine={entry.engine}
        data-entry={entry.mode}
        className={cn(
          nativePopoverResetClass,
          SELECT_POPUP_CLASS,
          "[--select-available-height:var(--available-height)]",
          floatingAnimatedPanelClass,
          className,
        )}
        {...props}
        onPointerMoveCapture={(event) => {
          onPointerMoveCapture?.(event);
          if (context?.highlightItemOnHover === false) event.stopPropagation();
        }}
        onPointerOverCapture={(event) => {
          onPointerOverCapture?.(event);
          if (context?.highlightItemOnHover === false) event.stopPropagation();
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          // With `items`, UI SDK moves the highlight but leaves the list where it was. The list's
          // scroll padding keeps the row clear of the arrows.
          const popup = event.currentTarget;
          requestAnimationFrame(() =>
            popup
              .querySelector("[role=option][data-highlighted]")
              ?.scrollIntoView({ block: "nearest" }),
          );
        }}
        style={withMotionStyle(entry.motionStyle, props.style)}
      >
        <SelectScrollUpButton keepMounted={scrollButtonsKeepMounted} />
        <SelectPrimitive.SelectList className={SELECT_LIST_CLASS}>
          {children}
        </SelectPrimitive.SelectList>
        <SelectScrollDownButton keepMounted={scrollButtonsKeepMounted} />
      </SelectPrimitive.SelectContent>
    </>
  );
}

function SelectLabel({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.SelectGroupLabel>) {
  if (useInStaticPopup()) {
    return (
      <div
        data-slot="select-group-label"
        className={cn(floatingLabelClass, staticClass(className))}
      >
        {props.children as React.ReactNode}
      </div>
    );
  }
  return (
    <SelectPrimitive.SelectGroupLabel className={cn(floatingLabelClass, className)} {...props} />
  );
}

function SelectItem({
  className,
  children,
  value = null,
  label,
  icon,
  description,
  shortcut,
  preview,
  ...props
}: Omit<React.ComponentProps<typeof SelectPrimitive.SelectItem>, "children" | "value"> & {
  children?: React.ReactNode;
  value?: unknown;
  icon?: React.ReactNode;
  description?: React.ReactNode;
  shortcut?: React.ReactNode;
  preview?: React.ReactNode;
}) {
  const rootValue = React.useContext(StaticSelectValueContext);
  const light = (
    <span aria-hidden="true" data-slot="select-item-light" className={SELECT_ITEM_LIGHT_CLASS} />
  );
  const adornment = (
    <>
      {(shortcut !== null && shortcut !== undefined) && (
        <span
          data-slot="select-item-shortcut"
          className="shrink-0 font-mono text-xs text-muted-foreground"
        >
          {shortcut}
        </span>
      )}
      {(preview !== null && preview !== undefined) && (
        <span data-slot="select-item-preview" className="shrink-0" aria-hidden="true">
          {preview}
        </span>
      )}
    </>
  );
  const leading = (icon !== null && icon !== undefined) && (
    <span data-slot="select-item-icon" className="shrink-0" aria-hidden="true">
      {icon}
    </span>
  );
  if (useInStaticPopup()) {
    // The list opens with its chosen row highlighted (UI SDK highlights the selected item).
    const chosen = rootValue !== undefined && rootValue === value;
    return (
      <div
        data-slot="select-item"
        data-selected={chosen ? "" : undefined}
        data-highlighted={chosen ? "" : undefined}
        data-disabled={props.disabled ? "" : undefined}
        className={cn(SELECT_ITEM_CLASS, staticClass(className))}
      >
        {light}
        {leading}
        <div className="min-w-0 flex-1">
          <div className="truncate">{children as React.ReactNode}</div>
          {(description !== null && description !== undefined) && (
            <div
              data-slot="select-item-description"
              className="text-xs font-normal text-muted-foreground"
            >
              {description}
            </div>
          )}
        </div>
        {adornment}
      </div>
    );
  }
  return (
    <SelectPrimitive.SelectItem
      value={value}
      label={
        label ??
        (typeof children === "string" || typeof children === "number"
          ? String(children)
          : undefined)
      }
      className={cn(SELECT_ITEM_CLASS, className)}
      {...props}
    >
      {light}
      {leading}
      <div className="min-w-0 flex-1">
        <SelectPrimitive.SelectItemText className="block truncate">
          {children}
        </SelectPrimitive.SelectItemText>
        {(description !== null && description !== undefined) && (
          <div
            data-slot="select-item-description"
            className="text-xs font-normal text-muted-foreground"
          >
            {description}
          </div>
        )}
      </div>
      {adornment}
    </SelectPrimitive.SelectItem>
  );
}

const SELECT_ITEM_CLASS = `group/item relative flex w-full cursor-default items-center gap-2 rounded-[calc(var(--radius-popup)-(--spacing(1)))] min-h-(--row-height) px-2 py-1 text-ui outline-none has-[[data-slot=select-item-description]]:py-2 select-none data-disabled:pointer-events-none data-disabled:text-muted-foreground data-disabled:opacity-[max(var(--disabled-opacity),0.65)] ${floatingHoverClass} ${floatingPressClass} data-selected:bg-accent-tint data-selected:font-semibold [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground`;
const SELECT_ITEM_LIGHT_CLASS =
  "size-[5px] shrink-0 rounded-full bg-signal opacity-0 transition-[opacity] duration-(--motion-duration-fast) ease-(--motion-ease-out) group-data-selected/item:opacity-100 group-data-selected/item:shadow-[0_0_9px_var(--signal-glow)] motion-reduce:transition-none";

function SelectSeparator({
  className,
  orientation = "horizontal",
  ...props
}: React.ComponentProps<typeof SelectPrimitive.SelectSeparator> & FloatingSeparatorOption) {
  const line = cn("pointer-events-none", floatingSeparatorClass(orientation), "bg-border/50");
  if (useInStaticPopup()) {
    return (
      <div
        data-slot="select-separator"
        data-orientation={orientation}
        className={cn(line, staticClass(className))}
      />
    );
  }
  return (
    <SelectPrimitive.SelectSeparator
      data-orientation={orientation}
      className={cn(line, className)}
      {...props}
    />
  );
}

type SelectScrollButtonOption = {
  /**
   * Keeps the arrow in place, dimmed, while the list can't scroll its way, so the rows never move.
   * Default: false.
   */
  keepMounted?: boolean;
};

// UI SDK shows an arrow only while there is more to scroll. It floats over the end of the
// list: in the flow it would resize the list and clip the option just scrolled to.
const FLOATING_ARROW_CLASS = "absolute inset-x-0 z-(--layer-raised) bg-popover";
// A kept arrow holds its place above or below the list instead, and dims at that end.
const KEPT_ARROW_CLASS = "[&[hidden]]:opacity-(--disabled-opacity)";
/** Inline, because the base layer's `[hidden]` rule is `!important` and beats every utility. */
const keepArrow = (node: HTMLElement | null) => {
  node?.style.setProperty("display", "flex", "important");
  return () => node?.style.removeProperty("display");
};
const leaveArrow = () => {};

function SelectScrollUpButton({
  className,
  keepMounted = false,
  ref,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.SelectScrollUpArrow> & SelectScrollButtonOption) {
  const keptRef = useMergedRef<HTMLDivElement>(keepMounted ? keepArrow : leaveArrow, ref);
  return (
    <SelectPrimitive.SelectScrollUpArrow
      ref={keptRef}
      className={cn(
        "flex cursor-default items-center justify-center py-1 text-muted-foreground",
        keepMounted ? KEPT_ARROW_CLASS : cn(FLOATING_ARROW_CLASS, "top-0"),
        className,
      )}
      {...props}
    >
      <AppIcon name="chevron-up" className="size-4" />
    </SelectPrimitive.SelectScrollUpArrow>
  );
}

function SelectScrollDownButton({
  className,
  keepMounted = false,
  ref,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.SelectScrollDownArrow> & SelectScrollButtonOption) {
  const keptRef = useMergedRef<HTMLDivElement>(keepMounted ? keepArrow : leaveArrow, ref);
  return (
    <SelectPrimitive.SelectScrollDownArrow
      ref={keptRef}
      className={cn(
        "flex cursor-default items-center justify-center py-1 text-muted-foreground",
        keepMounted ? KEPT_ARROW_CLASS : cn(FLOATING_ARROW_CLASS, "bottom-0"),
        className,
      )}
      {...props}
    >
      <AppIcon name="chevron-down" className="size-4" />
    </SelectPrimitive.SelectScrollDownArrow>
  );
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  selectTriggerVariants,
};
