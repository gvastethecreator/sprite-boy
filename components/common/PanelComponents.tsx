import { ui } from '@/locale/translate';
import { Input } from "@/the-kit/components/ui/input";
import { Checkbox as KitCheckbox } from "@/the-kit/components/ui/checkbox";
import React from "react";

export const SectionHeader = ({
  title,
  icon: Icon,
  colorClass = "text-foreground",
  action,
}: {
  title: string;
  icon?: React.ComponentType<{ size?: number; className?: string; "aria-hidden"?: boolean }>;
  colorClass?: string;
  action?: React.ReactNode;
}) => (
  <div className="sticky top-0 z-10 flex h-10 shrink-0 items-center justify-between gap-2 border-b border-foreground/8 bg-surface-elevated/95 px-3 backdrop-blur-sm">
    <div className="flex min-w-0 items-center gap-2">
      {Icon ? <Icon size={14} className={colorClass} aria-hidden={true} /> : null}
      <span className="truncate text-xs font-semibold tracking-wide text-foreground">
        {ui(title)}
      </span>
    </div>
    {ui(action)}
  </div>
);

export const Section = ({
  children,
  className = "",
}: {
  children?: React.ReactNode;
  className?: string;
}) => (
  <div className={`space-y-3 border-b border-foreground/6 p-3 last:border-0 ${className}`}>
    {children}
  </div>
);

export const PropRow = ({ label, children }: { label: string; children?: React.ReactNode }) => (
  <div className="flex h-8 items-center justify-between gap-3">
    <span className="w-20 shrink-0 truncate text-xs font-medium text-muted-foreground">{ui(label)}</span>
    <div className="min-w-0 flex-1">{children}</div>
  </div>
);

export const TextInput = ({
  value,
  onChange,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "onChange"> & {
  value: string;
  onChange: (v: string) => void;
}) => (
  <Input
    type="text"
    className="min-w-0 w-full"
    value={value}
    onChange={(e) => onChange(e.target.value)}
    onKeyDown={(e) => e.stopPropagation()}
    onFocus={(e) => e.target.select()}
    {...props}
  />
);

export const Checkbox = ({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) => (
  <label className="group -ml-1 flex w-full cursor-pointer select-none items-center gap-2.5 rounded-md px-1.5 py-1.5 transition-colors hover:bg-foreground/5">
    <KitCheckbox

      checked={checked}
      onCheckedChange={(checked) => onChange(checked)}

    />
    <span className="text-xs font-medium text-muted-foreground group-hover:text-foreground">{ui(label)}</span>
  </label>
);

/** Compact field group label used in inspectors. */
export const FieldLabel = ({ children }: { children: React.ReactNode }) => (
  <span className="studio-section-label block">{children}</span>
);
