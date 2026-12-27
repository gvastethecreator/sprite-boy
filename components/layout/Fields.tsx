import { phrase, ui } from '@/locale/translate';
import { Input } from "@/the-kit/components/ui/input";
import { NumberField } from "@/the-kit/components/ui/number-field";
import React, { useRef, useState } from "react";
import { GripVertical } from "lucide-react";
export function Field({
  label,
  value,
  onChange,
  min = -100000,
  max = 100000,
  step = 1,
  disabled = false,
  reset = value,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  reset?: number;
}) {
  const [draft, setDraft] = useState<number>();
  const origin = useRef<number | null>(null);
  function valueAt(x: number) {
    const steps = Math.trunc((x - (origin.current ?? x)) / 3);
    return Math.min(max, Math.max(min, +(value + steps * step).toFixed(5)));
  }
  return (
    <div className="ed-field">
      <span title={phrase("Drag to adjust · Double-click to reset")}
        onPointerDown={(event) => {
          if (disabled || event.button !== 0 || event.currentTarget.closest("fieldset:disabled")) return;
          event.preventDefault();
          origin.current = event.clientX;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (origin.current !== null) setDraft(valueAt(event.clientX));
        }}
        onPointerUp={(event) => {
          if (origin.current === null) return;
          const next = valueAt(event.clientX);
          origin.current = null;
          setDraft(undefined);
          if (next !== value) onChange(next);
        }}
        onLostPointerCapture={() => {
          origin.current = null;
          setDraft(undefined);
        }}
        onDoubleClick={(event) => {
          if (!disabled && !event.currentTarget.closest("fieldset:disabled")) {
            setDraft(undefined);
            if (reset !== value) onChange(reset);
          }
        }}>
        <GripVertical size={13} />{ui(label)}
      </span>
      <NumberField aria-label={ui(label)} disabled={disabled} scrub scrubSensitivity={3}
        min={min} max={max} step={step} value={draft ?? +value.toFixed(3)} meter="none"
        decrementAriaLabel={ui("Decrease " + label)} incrementAriaLabel={ui("Increase " + label)}
        onValueChange={setDraft}
        onValueCommit={(n) => {
          setDraft(undefined);
          if (Number.isFinite(n) && n !== value) onChange(n);
        }}
      />
    </div>
  );
}
export function NameField({
  label,
  value,
  change,
}: {
  label: string;
  value: string;
  change: (s: string) => void;
}) {
  return (
    <label>
      {ui(label)}
      <Input
        className="sb-field"
        key={value}
        defaultValue={value}
        maxLength={100}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const next = e.target.value.trim();
          if (next && next !== value) change(next);
          else e.target.value = value;
        }}
      />
    </label>
  );
}
