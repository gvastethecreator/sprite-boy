import { ui } from '@/locale/translate';
import { Children, isValidElement, type ReactNode } from "react";
import { Select, SelectContent, SelectGroup, SelectLabel, SelectItem, SelectTrigger, SelectValue } from "@/the-kit/components/ui/select";

interface ChoiceProps {
  id?: string;
  className?: string;
  disabled?: boolean;
  value: string | number;
  onValueChange: (next: string) => void;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  title?: string;
  children: ReactNode;
}

// The studio declares preset lists and grouped aspect ratios next to their actions.
export function ChoiceField({ value, onValueChange, disabled, children, id, className, ...label }: ChoiceProps) {
  const items: {value: string; label: string}[] = [];
  function choices(nodes: ReactNode): ReactNode {
    return Children.map(nodes, (node) => {
      if (!isValidElement<{ label?: string; children: ReactNode; value?: string | number; disabled?: boolean }>(node)) return null;
      const entry = node.props;
      if (node.type === "optgroup") {
        return <SelectGroup><SelectLabel>{ui(entry.label)}</SelectLabel>{choices(entry.children)}</SelectGroup>;
      }
      const label = Children.toArray(entry.children).join("");
      const key = String(entry.value ?? label);
      items.push({ value: key, label });
      return <SelectItem value={key} disabled={entry.disabled}>{label}</SelectItem>;
    });
  }
  const options = choices(children);
  return (
    <Select id={id} items={items} disabled={disabled} value={String(value)}
      onValueChange={(next) => { if (!disabled && (next !== null && next !== undefined)) onValueChange(next); }}>
      <SelectTrigger {...label} className={["w-full min-w-0", className].filter(Boolean).join(" ")}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>{options}</SelectContent>
    </Select>
  );
}
