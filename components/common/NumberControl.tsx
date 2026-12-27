import { phrase, ui } from '@/locale/translate';
import { NumberField } from "@/the-kit/components/ui/number-field";
import React, { useRef } from "react";
import { SliderControl } from "../toolcraft/SliderControl";

interface NumberControlProps {
  label?: string;
  icon?: any;
  value: number;
  onChange: (val: number) => void;
  onAfterChange?: (val: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  slider?: boolean;
  unit?: string;
  className?: string;
  labelClassName?: string;
  defaultValue?: number;
}

const NumberControl: React.FC<NumberControlProps> = ({
  label,
  icon: Icon,
  value,
  onChange,
  onAfterChange,
  min,
  max,
  step = 1,
  disabled,
  slider,
  unit,
  className = "",
  labelClassName,
  defaultValue,
}) => {
  const initial = useRef(value);
  const reset = () => {
    if (disabled) return;
    const next = defaultValue ?? initial.current;
    onChange(next);
    onAfterChange?.(next);
  };
  return (
    <div className={`grid min-w-0 gap-1.5 ${className}`}>
      {(label || Icon) && <span title={phrase("Double-click to reset")} onDoubleClick={reset}
        className={labelClassName ?? "flex items-center gap-1 text-ui text-muted-foreground"}>
        {Icon && <Icon size={14} />}{ui(label)}
      </span>}
      <NumberField scrub size="sm" meter="none" aria-label={ui(label || "Numeric value")}
        value={value} disabled={disabled} step={step} min={min} max={max} suffix={unit}
        onValueChange={onChange} onValueCommit={onAfterChange}
        decrementAriaLabel={phrase("Decrement")} incrementAriaLabel={phrase("Increment")} />
      {slider && min !== undefined && max !== undefined && (
        <div className="px-1 pt-1">
          <SliderControl
            name={label ? `${label} slider` : "Slider"}
            min={min}
            max={max}
            step={step}
            value={value}
            unit={unit}
            disabled={disabled}
            baseValue={defaultValue}
            showHeader={false}
            onValueChange={onChange}
            onValueCommit={onAfterChange}
          />
        </div>
      )}
    </div>
  );
};

export default NumberControl;
