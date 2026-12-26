import type * as React from "react";
import { AlertCircle, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Copy, Eye, EyeOff, Lock, LockOpen, Minus, Plus, X } from "lucide-react";

export type SharedIconProps = {
  className?: string;
  size?: number;
  "data-icon"?: "inline-start" | "inline-end";
};

type ComponentIcon = React.ComponentType<Record<string, unknown>>;
const LUCIDE_APP_ICONS = {
  "alert-circle": AlertCircle,
  check: Check,
  "chevron-down": ChevronDown,
  "chevron-left": ChevronLeft,
  "chevron-right": ChevronRight,
  "chevron-up": ChevronUp,
  copy: Copy,
  eye: Eye,
  "eye-off": EyeOff,
  lock: Lock,
  "lock-open": LockOpen,
  minus: Minus,
  plus: Plus,
  x: X,
};
export type AppIconName = keyof typeof LUCIDE_APP_ICONS;

function renderComponentIcon(
  Icon: ComponentIcon,
  { className, size = 16, ...iconProps }: SharedIconProps,
) {
  return (
    <Icon
      aria-hidden="true"
      className={className}
      size={size}
      strokeWidth={1.8}
      weight="regular"
      {...iconProps}
    />
  );
}

export function AppIcon({name, ...props}: SharedIconProps & {name: AppIconName}) {
  return renderComponentIcon(LUCIDE_APP_ICONS[name], props);
}
