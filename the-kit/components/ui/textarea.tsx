"use client";

import * as React from "react";
import { Textarea as SDKTextarea } from "@ui-sdk/react/textarea";
import { useFieldControl } from "@ui-sdk/react/field";
import {
  fieldShellAttributes,
  useFieldInteraction,
  useFieldInteractionAttributes,
  type FieldSurface,
} from "@/the-kit/lib/field-control";

import { inputVariants } from "@/the-kit/components/ui/input";
import { cn } from "@/the-kit/lib/custom-ui-utils";

/**
 * Instrument textarea: the Input well for longer text. It grows with its content
 * (`field-sizing-content`). With `maxLength`, a mono readout counts characters inside the well and
 * turns to the signal color near the limit. It is a UI SDK control, so inside a `Field` the
 * label, description, and error link with no extra wiring.
 */
// On the 4 px grid at density 1: the Input's 8, 12 and 16 px sides, and 8 px over the first line, so
// the first line of text sits where an Input's text sits in the row beside it.
const TEXTAREA_SIZE = {
  sm: "min-h-(--textarea-min) px-[calc(var(--control-padding-x)-0.25rem)] py-2 [--textarea-min:round(calc(5rem*var(--density)),4px)]",
  default:
    "min-h-(--textarea-min) px-(--control-padding-x) py-2 [--textarea-min:round(calc(6rem*var(--density)),4px)]",
  lg: "min-h-(--textarea-min) px-[calc(var(--control-padding-x)+0.25rem)] py-3 [--textarea-min:round(calc(8rem*var(--density)),4px)]",
} as const;

/** What a textarea's own box adds around its lines: the block padding and the two edges. */
const TEXTAREA_BOX = { sm: 4, default: 4, lg: 6 } as const;

/**
 * The height limit of `maxRows`: that many lines, plus the box around them on a bare textarea (a
 * wrapped one has no padding of its own). A short limit also lowers the size's minimum height, so
 * `maxRows={2}` really shows two lines.
 */
function rowLimit(
  maxRows: number,
  size: keyof typeof TEXTAREA_SIZE,
  wrapped: boolean,
): React.CSSProperties {
  const height = wrapped
    ? `${maxRows}lh`
    : `calc(${maxRows}lh + var(--spacing) * ${TEXTAREA_BOX[size]} + 2 * var(--border-size, 1px))`;
  return {
    maxHeight: height,
    ...(wrapped ? null : { minHeight: `min(var(--textarea-min), ${height})` }),
  };
}

const controlClass =
  // Grows with its text; a browser without `field-sizing` gets the resize handle instead.
  "block field-sizing-content resize-none not-supports-[field-sizing:content]:resize-y bg-transparent placeholder:text-muted-foreground disabled:cursor-not-allowed";

/** The readout turns to the signal color from this share of `maxLength`. */
const NEAR_LIMIT = 0.9;

export type TextareaProps = Omit<React.ComponentProps<"textarea">, "size"> & {
  variant?: FieldSurface;
  size?: keyof typeof TEXTAREA_SIZE;
  /** The most lines the textarea grows to before it scrolls. Without it, it grows with its text. */
  maxRows?: number;
  /** Classes for the well when `maxLength` or `loading` wraps it. `className` stays on the textarea. */
  containerClassName?: string;
  /** Work on the text is running: a signal LED lights in the well's footer; the text stays editable. */
  loading?: boolean;
};

function Textarea({
  className,
  containerClassName,
  variant = "default",
  size = "default",
  maxRows,
  maxLength,
  style,
  loading = false,
  onChange,
  onInputCapture,
  onSelect,
  onSubmit,
  ref,
  "aria-invalid": ariaInvalid,
  ...props
}: TextareaProps) {
  const field = useFieldControl();
  const fieldAttrs = useFieldInteractionAttributes();
  const fieldShell = useFieldInteraction();
  const countId = React.useId();
  const counted = (maxLength !== null && maxLength !== undefined);
  const [typed, setTyped] = React.useState(() => String(props.defaultValue ?? "").length);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const count = (props.value !== null && props.value !== undefined) ? String(props.value).length : typed;
  // A form reset puts the text back without an input event; the count follows it. The reset event
  // fires before the form restores its fields, so the count is read a task later.
  React.useEffect(() => {
    const form = textareaRef.current?.form;
    if (!form || !counted) return;
    let timer = 0;
    const reset = () => {
      timer = window.setTimeout(() => setTyped(textareaRef.current?.value.length ?? 0));
    };
    form.addEventListener("reset", reset);
    return () => {
      form.removeEventListener("reset", reset);
      window.clearTimeout(timer);
    };
  }, [counted]);
  const invalid =
    ariaInvalid === true ||
    ariaInvalid === "true" ||
    !!(field?.props({}) as React.AriaAttributes | undefined)?.["aria-invalid"];
  const wrapped = counted || loading;
  const disabled = !!(props.disabled || field?.disabled);
  const shellAttrs = fieldShellAttributes({
    variant,
    readOnly: !!props.readOnly,
    invalid,
    disabled,
  });
  const lastChange = React.useRef<Event | null>(null);
  const change = (event: React.FormEvent<HTMLTextAreaElement>) => {
    if (lastChange.current === event.nativeEvent) return;
    lastChange.current = event.nativeEvent;
    setTyped(event.currentTarget.value.length);
    onChange?.(event as React.ChangeEvent<HTMLTextAreaElement>);
  };

  const control = (
    <SDKTextarea
      {...fieldAttrs}
      ref={(element) => {
        textareaRef.current = element;
        if (typeof ref === "function") return ref(element);
        if (ref) ref.current = element;
      }}
      render={<textarea onSelect={onSelect} onSubmit={onSubmit} />}
      data-name={wrapped ? "textarea-control" : undefined}
      data-field-control={wrapped ? "" : undefined}
      data-variant={wrapped ? undefined : variant}
      data-size={wrapped ? undefined : size}
      {...(wrapped ? {} : shellAttrs)}
      aria-busy={loading || undefined}
      aria-invalid={invalid ? true : ariaInvalid}
      aria-describedby={
        [props["aria-describedby"], counted ? countId : null].filter(Boolean).join(" ") || undefined
      }
      maxLength={maxLength}
      style={maxRows ? { ...rowLimit(maxRows, size, wrapped), ...style } : style}
      className={cn(
        controlClass,
        wrapped
          ? "w-full min-w-0 flex-1 px-0 py-0 outline-none"
          : [inputVariants({ variant, size }), TEXTAREA_SIZE[size]],
        className,
      )}
      {...props}
      required={props.required ?? (fieldShell.required || undefined)}
      name={field?.name ?? props.name}
      onInputCapture={(event) => {
        onInputCapture?.(event);
        change(event);
      }}
      onChange={change}
      value={(props.value === null || props.value === undefined) ? undefined : String(props.value)}
      defaultValue={(props.defaultValue === null || props.defaultValue === undefined) ? undefined : String(props.defaultValue)}
    />
  );

  if (!wrapped) return control;

  const near = counted && count >= maxLength * NEAR_LIMIT;

  return (
    <div
      data-slot="textarea-well"
      data-variant={variant}
      data-size={size}
      {...shellAttrs}
      data-loading={loading || undefined}
      className={cn(
        inputVariants({ variant, size }),
        TEXTAREA_SIZE[size],
        "flex cursor-text flex-col gap-2",
        containerClassName,
      )}
      onPointerDown={(event) => {
        // A press on the well itself, not on the text, focuses the field.
        if (event.target === event.currentTarget) {
          event.preventDefault();
          textareaRef.current?.focus();
        }
      }}
    >
      {control}
      <span className="flex items-center justify-end gap-2">
        {loading ? (
          <span
            aria-hidden="true"
            data-slot="textarea-busy"
            className="me-auto size-2 shrink-0 rounded-full bg-signal shadow-[0_0_8px_var(--signal-glow)]"
          />
        ) : null}
        {counted ? (
          <span
            id={countId}
            data-slot="textarea-count"
            // "12 / 280" reads left to right in a right-to-left form too.
            dir="ltr"
            data-state={near ? "near-limit" : undefined}
            className={cn(
              "font-mono text-xs tabular-nums transition-colors duration-(--motion-duration-fast) ease-(--motion-ease-out) motion-reduce:transition-none",
              near ? "text-signal-text" : "text-muted-foreground",
            )}
          >
            {count} / {maxLength}
          </span>
        ) : null}
      </span>
    </div>
  );
}

export { Textarea };
