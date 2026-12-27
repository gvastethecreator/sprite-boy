import { phrase, ui } from '@/locale/translate';
import { ChoiceField } from "@/components/common/ChoiceField";
import { useId } from "react";
import type { ControlOption } from "./controlTypes";

export interface SelectControlProps {
  readonly className?: string;
  readonly disabled?: boolean;
  readonly name: string;
  readonly onValueChange?: (value: string) => void;
  readonly options: readonly ControlOption[];
  readonly showLabel?: boolean;
  readonly value: string;
}

function resolveSelectValue(value: string, options: readonly ControlOption[]): string {
  if (options.some((option) => option.value === value && !option.disabled)) {
    return value;
  }
  return options.find((option) => !option.disabled)?.value ?? "";
}

export function SelectControl({
  className = "",
  disabled = false,
  name,
  onValueChange,
  options,
  showLabel = true,
  value,
}: SelectControlProps) {
  const id = useId();
  const selectedValue = resolveSelectValue(value, options);

  return (
    <div className={`min-w-0 space-y-2 ${className}`} data-disabled={disabled ? "true" : undefined}>
      {showLabel ? (
        <label htmlFor={id} className="block text-ui font-medium text-muted-foreground">
          {ui(name)}
        </label>
      ) : null}
      <ChoiceField
        id={id}
        aria-label={ui(showLabel ? undefined : name)}
        disabled={disabled}
        value={selectedValue}

        onValueChange={(nextValue) => {
          if (!disabled) onValueChange?.(nextValue);
        }}
      >
        {options.length === 0 ? <option value="" disabled>{phrase("No options")}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {ui(option.label)}
          </option>
        ))}
      </ChoiceField>
    </div>
  );
}
