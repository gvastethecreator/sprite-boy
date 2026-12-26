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
  const [draft, set] = useState<string>();
  const start = useRef<number | undefined>(undefined);
  const fit = (n: number) =>
    Math.max(min, Math.min(max, +(Math.round(n / step) * step).toFixed(5)));
  function commit(n: number) {
    set(undefined);
    if (Number.isFinite(n) && fit(n) !== value) onChange(fit(n));
  }
  return (
    <div className="ed-field">
      <span
        title="Drag to adjust · Double-click to reset"
        onDoubleClick={(e) =>
          !disabled && !e.currentTarget.closest("fieldset:disabled") && commit(reset)
        }
        onPointerDown={(e) => {
          if (disabled || e.button !== 0 || e.currentTarget.closest("fieldset:disabled")) return;
          e.preventDefault();
          start.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (start.current !== undefined)
            set(String(fit(value + Math.trunc((e.clientX - start.current) / 3) * step)));
        }}
        onPointerUp={(e) => {
          if (start.current === undefined) return;
          const dx = e.clientX - start.current;
          start.current = undefined;
          commit(value + Math.trunc(dx / 3) * step);
        }}
        onPointerCancel={() => {
          start.current = undefined;
          set(undefined);
        }}
      >
        <GripVertical size={13} />
        {label}
      </span>
      <input
        className="sb-field"
        aria-label={label}
        type="number"
        disabled={disabled}
        step={step}
        min={min}
        max={max}
        value={draft ?? +value.toFixed(3)}
        onChange={(e) => set(e.target.value)}
        onBlur={(e) => commit(e.target.valueAsNumber)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            set(undefined);
            e.stopPropagation();
          }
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
      {label}
      <input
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
