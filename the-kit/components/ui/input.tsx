"use client";

import * as React from "react";
import { Input as InputPrimitive } from "@ui-sdk/react/input";
import { useFieldControl } from "@ui-sdk/react/field";
import {
  fieldShellAttributes,
  fieldSurfaceVariants,
  useFieldInteraction,
  useFieldInteractionAttributes,
  useFieldKeyMotion,
  type FieldSurface,
} from "@/the-kit/lib/field-control";

import { AppIcon } from "@/the-kit/components/theme/icon-library";
import type { AnimationEngine } from "@/the-kit/lib/animation";
import { SelectionFeedback } from "@/the-kit/lib/animation/selection-feedback";
import { cn } from "@/the-kit/lib/custom-ui-utils";
import type { MotionPreference } from "@/the-kit/lib/animation/motion";
import { withMotionStyle } from "@/the-kit/lib/animation/motion-style";
import { useMotion } from "@/the-kit/lib/animation/runtime";

/**
 * Instrument input: a recessed well with a `--control-edge` boundary (3:1 against the surface in
 * every preset); the machined seam lives in the inner well shadow.
 * Focus draws the theme's outline at once; an error turns the edge destructive. Addons sit inside
 * the same well, so a search field, a prefixed URL, and a copyable token are one component.
 */
type InputSize = "sm" | "default" | "lg";

const INPUT_SIZE = {
  // A compact small field is 28 px: its keys step down to 24 so the box stays on the grid.
  sm: "min-h-(--control-height-sm) text-ui [--field-key:min(1.75rem,calc(var(--control-height-sm)-0.25rem))]",
  default: "min-h-(--control-height) text-sm",
  lg: "min-h-(--control-height-lg) text-base",
} as const;

/** The field surface at a size: the Input box, which Textarea shares. */
function inputVariants({
  variant,
  size,
}: { variant?: FieldSurface | null; size?: InputSize | null } = {}) {
  return cn(
    fieldSurfaceVariants({ variant }),
    "w-full min-w-0 outline-none",
    INPUT_SIZE[size ?? "default"],
  );
}

// The well draws its own clear action (`onClear`), so the browser's search decorations stay hidden.
const controlClass =
  "bg-transparent placeholder:text-muted-foreground file:me-3 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground tabular-nums [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden";

// On the 4 px grid at density 1: 8, 12 and 16 px (S55).
const PADDING = {
  sm: "px-[calc(var(--control-padding-x)-0.25rem)]",
  default: "px-(--control-padding-x)",
  lg: "px-[calc(var(--control-padding-x)+0.25rem)]",
} as const;

/** A small machined action inside the well: clear, copy, or a caller's trailing button. It is
 * nearly as tall as the well, so its ring draws inside it, clear of the well's own edge. */
const inputActionClass =
  "inline-flex size-(--field-key,1.75rem) shrink-0 items-center justify-center rounded-control-sm text-muted-foreground outline-none transition-[translate,scale,color,background-color] duration-(--motion-spring-duration) ease-(--motion-spring) hover:bg-foreground/7 hover:text-foreground focus-visible:outline-(length:--focus-ring-width) focus-visible:outline-solid focus-visible:-outline-offset-(--focus-ring-width) focus-visible:outline-focus-ring motion-safe:active:translate-y-(--interaction-press-translate) motion-safe:active:scale-(--interaction-press-scale) active:bg-foreground/10 active:duration-(--motion-press-duration) active:ease-(--motion-ease-out) disabled:pointer-events-none disabled:opacity-(--disabled-opacity) motion-reduce:transform-none motion-reduce:translate-none motion-reduce:scale-none motion-reduce:transition-none [&_svg]:size-4";

type CopyState = "idle" | "copied" | "error";

export type InputProps = Omit<
  React.ComponentProps<typeof InputPrimitive>,
  "size" | "value" | "defaultValue"
> & {
  /**
   * The field surface: `default` (the recessed well), `outline`, `ghost`, `raised` (a lit plate
   * over the page), `display` (a dark readout window) or `glass` (frosted, over images).
   */
  variant?: FieldSurface;
  size?: InputSize;
  /** Content at the start of the well: an icon, a prefix such as `https://`, or a unit. */
  appearance?: "default" | "inline" | "terminal";
  editOnDoubleClick?: boolean;
  onValueCommit?: (value: string) => void;
  value?: React.ComponentProps<"input">["value"];
  defaultValue?: React.ComponentProps<"input">["defaultValue"];
  onSelect?: React.ReactEventHandler<HTMLInputElement>;
  leading?: React.ReactNode;
  /** Content at the end of the well: a unit, a shortcut, or an action button. */
  trailing?: React.ReactNode;
  /** Adds a copy button that copies the current value and confirms with the signal light. */
  copy?: boolean;
  copyLabel?: string;
  copiedLabel?: string;
  onCopy?: (value: string) => void;
  onCopyError?: (error: unknown) => void;
  /** Shows a clear button while the value is not empty. The owner clears `value` here. */
  onClear?: () => void;
  /**
   * With `type="password"`, adds a key that shows or hides the password. The key keeps one name
   * (`revealLabel`) and reports its state with `aria-pressed`.
   */
  reveal?: boolean;
  revealLabel?: string;
  clearLabel?: string;
  /** Work is in progress, such as a search. The input stays editable. */
  loading?: boolean;
  loadingLabel?: React.ReactNode;
  /** A message under the well that marks the input invalid. Inside a Field, use FieldError. */
  error?: React.ReactNode;
  /** Classes for the well when addons turn it into a wrapper. `className` stays on the input. */
  containerClassName?: string;
  animationEngine?: AnimationEngine;
  /** This instance's motion: a preset name, a partial config, or `false` for none. */
  motion?: MotionPreference;
};

function Input({
  className,
  containerClassName,
  variant: variantProp,
  appearance = "default",
  editOnDoubleClick = false,
  onValueCommit,
  size = "default",
  type,
  leading,
  trailing,
  copy = false,
  copyLabel = "Copy",
  copiedLabel = "Copied",
  onCopy,
  onCopyError,
  onClear,
  clearLabel = "Clear",
  reveal = false,
  revealLabel = "Show password",
  loading = false,
  loadingLabel = "Loading…",
  error,
  animationEngine,
  motion,
  ref,
  value,
  defaultValue,
  onSelect,
  onChange,
  onDoubleClick,
  onKeyDown,
  onBlur,
  onInputCapture,
  render,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
  ...props
}: InputProps) {
  const variant = variantProp ?? (appearance === "inline" ? "ghost" : "default");
  const appearanceClass = appearance === "terminal" ? "font-mono" : undefined;
  const { motionStyle } = useMotion(motion);
  const field = useFieldControl();
  const fieldAttrs = useFieldInteractionAttributes();
  const fieldShell = useFieldInteraction();
  const fieldInvalid = !!(field?.props({}) as React.AriaAttributes | undefined)?.["aria-invalid"];
  const disabled = props.disabled || field?.disabled;
  const [localName, setLocalName] = React.useState(() => String(defaultValue ?? ""));
  const [draft, setDraft] = React.useState<string | null>(null);
  const draftRef = React.useRef<string | null>(null);
  const renameValue = String(value ?? localName);
  const editing = draft !== null;
  React.useLayoutEffect(() => {
    draftRef.current = null;
    setDraft(null);
  }, [value, editOnDoubleClick, disabled, props.readOnly]);
  const lastChange = React.useRef<Event | null>(null);
  const change = (event: React.FormEvent<HTMLInputElement>) => {
    if (lastChange.current === event.nativeEvent) return;
    lastChange.current = event.nativeEvent;
    if (editOnDoubleClick) {
      if (draftRef.current !== null) {
        draftRef.current = event.currentTarget.value;
        setDraft(event.currentTarget.value);
      }
    } else onChange?.(event as React.ChangeEvent<HTMLInputElement>);
  };
  const messageId = React.useId();
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const startRename = () => {
    if (!editOnDoubleClick || disabled || props.readOnly || draftRef.current !== null) return;
    draftRef.current = renameValue;
    setDraft(renameValue);
    inputRef.current?.focus();
  };
  const finishRename = (commit: boolean) => {
    const next = draftRef.current;
    if (next === null) return;
    draftRef.current = null;
    setDraft(null);
    if (commit && next !== renameValue) {
      if (value === undefined) setLocalName(next);
      onValueCommit?.(next);
    }
  };
  const [copyState, setCopyState] = React.useState<CopyState>("idle");
  const resetRef = React.useRef<number | null>(null);
  const setRefs = React.useCallback(
    (element: HTMLInputElement | null) => {
      inputRef.current = element;
      if (typeof ref === "function") return ref(element);
      if (ref) ref.current = element;
    },
    [ref],
  );

  React.useEffect(
    () => () => {
      if (resetRef.current !== null) window.clearTimeout(resetRef.current);
    },
    [],
  );

  const resolvedSize = size ?? "default";
  const message = loading ? loadingLabel : error;
  const invalid = Boolean(error) || ariaInvalid === true || ariaInvalid === "true" || fieldInvalid;
  const describedBy =
    [ariaDescribedBy, message ? messageId : null].filter(Boolean).join(" ") || undefined;
  const controlledValue = value ?? defaultValue;
  const hasValue = (controlledValue === null || controlledValue === undefined) || String(controlledValue).length > 0;
  const showClear = (onClear !== null && onClear !== undefined) && (value !== null && value !== undefined) && hasValue && !props.readOnly;
  const [revealed, setRevealed] = React.useState(false);
  const wellRef = React.useRef<HTMLDivElement>(null);
  const canReveal = reveal && type === "password";
  const hasTrailing = (trailing !== null && trailing !== undefined) || copy || showClear || loading || canReveal;
  const wrapped = (leading !== null && leading !== undefined) || hasTrailing || (onClear !== null && onClear !== undefined) || (error !== null && error !== undefined);
  const readOnly = !!props.readOnly && !editOnDoubleClick;
  useFieldKeyMotion(wellRef, { animationEngine, motion, enabled: wrapped });
  const shellAttrs = fieldShellAttributes({
    variant,
    readOnly,
    invalid,
    loading,
    disabled: !!disabled,
  });

  const copyValue = async () => {
    const text = inputRef.current?.value ?? String(value ?? "");
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopyState("copied");
      onCopy?.(text);
    } catch (copyError) {
      setCopyState("error");
      onCopyError?.(copyError);
    }
    if (resetRef.current !== null) window.clearTimeout(resetRef.current);
    resetRef.current = window.setTimeout(() => setCopyState("idle"), 1600);
  };

  const control = (
    <InputPrimitive
      {...fieldAttrs}
      ref={setRefs}
      type={canReveal && revealed ? "text" : type}
      aria-describedby={describedBy}
      aria-invalid={invalid ? true : ariaInvalid}
      aria-busy={loading || undefined}
      data-name={wrapped ? "input-control" : undefined}
      value={editOnDoubleClick ? (draft ?? renameValue) : (value === null || value === undefined) ? undefined : String(value)}
      defaultValue={editOnDoubleClick || (defaultValue === null || defaultValue === undefined) ? undefined : String(defaultValue)}
      render={
        onSelect
          ? (partProps, state) =>
              typeof render === "function" ? (
                render({ ...partProps, onSelect }, state)
              ) : React.isValidElement<React.ComponentProps<"input">>(render) ? (
                React.cloneElement(render, { ...partProps, onSelect })
              ) : (
                <input {...partProps} onSelect={onSelect} />
              )
          : render
      }
      data-appearance={appearance}
      data-editing={editing || undefined}
      data-variant={wrapped ? undefined : variant}
      data-size={wrapped ? undefined : resolvedSize}
      data-field-control={wrapped ? "" : undefined}
      {...(wrapped ? {} : shellAttrs)}
      className={cn(
        controlClass,
        appearanceClass,
        wrapped
          ? // The text keeps at least 4 rem however many keys share the well; a long leading
            // affix is what gives way.
            "min-w-16 flex-1 self-stretch outline-none"
          : [inputVariants({ variant, size }), PADDING[resolvedSize]],
        className,
      )}
      {...props}
      style={withMotionStyle(wrapped ? undefined : motionStyle, props.style)}
      required={props.required ?? (fieldShell.required || undefined)}
      name={field?.name ?? props.name}
      readOnly={props.readOnly || (editOnDoubleClick && !editing)}
      onDoubleClick={(event) => {
        onDoubleClick?.(event);
        if (!event.defaultPrevented) startRename();
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.defaultPrevented || !editOnDoubleClick || event.nativeEvent.isComposing) return;
        if (event.key === "Enter" || event.key === "F2") {
          event.preventDefault();
          if (editing) finishRename(true);
          else startRename();
        } else if (event.key === "Escape" && editing) {
          event.preventDefault();
          event.stopPropagation();
          finishRename(false);
        }
      }}
      onBlur={(event) => {
        onBlur?.(event);
        if (editOnDoubleClick && !event.defaultPrevented) finishRename(true);
      }}
      onInputCapture={(event) => {
        onInputCapture?.(event);
        change(event);
      }}
      onChange={change}
    />
  );

  if (!wrapped) return control;

  return (
    <>
      <div
        ref={wellRef}
        data-slot="input-well"
        data-appearance={appearance}
        data-editing={editing || undefined}
        data-variant={variant}
        data-size={resolvedSize}
        data-state={loading ? "loading" : error ? "error" : undefined}
        {...shellAttrs}
        dir={props.dir}
        className={cn(
          inputVariants({ variant, size }),
          appearanceClass,
          "flex cursor-text items-center gap-2",
          PADDING[resolvedSize],
          hasTrailing && "pe-1",
          containerClassName,
        )}
        onPointerDown={(event) => {
          // A press on the well itself, not on a part inside it, focuses the field.
          if (event.target === event.currentTarget) {
            event.preventDefault();
            inputRef.current?.focus();
          }
        }}
        style={withMotionStyle(motionStyle, undefined)}
      >
        {(leading !== null && leading !== undefined) && (
          <span
            data-slot="input-leading"
            // Affixes such as `https://` take their direction from their own text, so a prefix in a
            // right-to-left form keeps its punctuation in place.
            className="flex min-w-0 shrink items-center gap-2 overflow-hidden whitespace-nowrap text-muted-foreground [unicode-bidi:plaintext] *:min-w-0 *:truncate *:[unicode-bidi:plaintext] [&_svg]:size-4 [&_svg]:shrink-0"
          >
            {leading}
          </span>
        )}
        {control}
        {hasTrailing && (
          <span
            data-slot="input-trailing"
            className="flex shrink-0 items-center gap-1 [unicode-bidi:plaintext] *:[unicode-bidi:plaintext]"
          >
            {loading && (
              <SelectionFeedback
                active
                animationEngine={animationEngine}
                motion={motion}
                className="mx-2 block size-2 rounded-full bg-signal shadow-[0_0_8px_var(--signal-glow)]"
              />
            )}
            {trailing}
            {showClear && (
              <button
                type="button"
                data-slot="input-clear"
                data-field-key=""
                aria-label={clearLabel}
                disabled={disabled}
                className={inputActionClass}
                onClick={() => {
                  onClear?.();
                  inputRef.current?.focus();
                }}
              >
                <AppIcon name="x" />
              </button>
            )}
            {canReveal && (
              <button
                type="button"
                data-slot="input-reveal"
                data-field-key=""
                aria-label={revealLabel}
                aria-pressed={revealed}
                disabled={disabled}
                className={inputActionClass}
                // The caret stays in the field while a pointer toggles the key.
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => setRevealed((shown) => !shown)}
              >
                <AppIcon name={revealed ? "eye-off" : "eye"} />
              </button>
            )}
            {copy && (
              <button
                type="button"
                data-slot="input-copy"
                data-field-key=""
                data-state={copyState}
                aria-label={copyState === "copied" ? copiedLabel : copyLabel}
                disabled={disabled || !hasValue}
                className={cn(
                  inputActionClass,
                  "relative",
                  copyState === "copied" && "text-signal hover:text-signal",
                  copyState === "error" && "text-destructive-text",
                )}
                onClick={copyValue}
              >
                <span className="absolute inset-0 grid place-items-center">
                  <SelectionFeedback
                    active={copyState !== "copied"}
                    animationEngine={animationEngine}
                    motion={motion}
                    className="grid place-items-center"
                  >
                    <AppIcon name="copy" />
                  </SelectionFeedback>
                </span>
                <span className="absolute inset-0 grid place-items-center">
                  <SelectionFeedback
                    active={copyState === "copied"}
                    animationEngine={animationEngine}
                    motion={motion}
                    className="grid place-items-center"
                  >
                    <AppIcon name="check" />
                  </SelectionFeedback>
                </span>
                <span className="sr-only" aria-live="polite">
                  {copyState === "copied" ? copiedLabel : ""}
                </span>
              </button>
            )}
          </span>
        )}
      </div>
      {message ? (
        <p
          id={messageId}
          dir={props.dir}
          data-slot="input-message"
          role={loading ? "status" : "alert"}
          className={cn(
            "mt-2",
            loading ? "text-xs font-medium text-signal-text" : "text-xs text-destructive-text",
          )}
        >
          {message}
        </p>
      ) : null}
    </>
  );
}

export { Input, inputActionClass, inputVariants };
