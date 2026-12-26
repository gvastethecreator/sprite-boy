import type { ControlSkin } from "@/the-kit/lib/control-skin";
import type { HardwareLedPosition } from "@/the-kit/lib/led-light";
import { cn } from "@/the-kit/lib/custom-ui-utils";

export type HardwareAppearance = "default" | "tact" | "arcade" | "rubber" | "keycap";

const HARDWARE_SIZE_MAP = {
  tact: {
    xs: "min-h-8 min-w-8 px-2 py-1 text-xs",
    sm: "min-h-9 min-w-9 px-2 py-1 text-xs",
    default: "min-h-10 min-w-10 px-3 py-2 text-sm",
    lg: "min-h-11 min-w-11 px-4 py-2 text-sm",
    icon: "size-10 p-0",
    "icon-xs": "size-8 p-0",
    "icon-sm": "size-9 p-0",
    "icon-lg": "size-11 p-0",
  },
  arcade: {
    xs: "min-h-8 min-w-8 px-3 py-1 text-xs",
    sm: "min-h-10 min-w-10 px-3 py-1 text-xs",
    default: "min-h-12 min-w-12 px-4 py-2 text-sm",
    lg: "min-h-14 min-w-14 px-5 py-2 text-sm",
    icon: "size-12 p-0",
    "icon-xs": "size-8 p-0",
    "icon-sm": "size-10 p-0",
    "icon-lg": "size-14 p-0",
  },
  rubber: {
    xs: "min-h-8 min-w-8 px-2 py-1 text-xs",
    sm: "min-h-10 min-w-10 px-3 py-1 text-xs",
    default: "min-h-12 min-w-12 px-4 py-2 text-sm",
    lg: "min-h-14 min-w-14 px-5 py-2 text-sm",
    icon: "size-12 p-0",
    "icon-xs": "size-8 p-0",
    "icon-sm": "size-10 p-0",
    "icon-lg": "size-14 p-0",
  },
  keycap: {
    xs: "min-h-8 min-w-8 p-1 pb-2 text-xs",
    sm: "min-h-10 min-w-10 p-1 pb-2 text-xs",
    default: "min-h-12 min-w-12 p-1 pb-2 text-sm",
    lg: "min-h-14 min-w-14 p-1 pb-2 text-sm",
    icon: "size-12 p-1 pb-2",
    "icon-xs": "size-8 p-1 pb-2",
    "icon-sm": "size-10 p-1 pb-2",
    "icon-lg": "size-14 p-1 pb-2",
  },
} as const;

export type HardwareButtonSize = keyof (typeof HARDWARE_SIZE_MAP)["tact"];

function hardwareSurfacePalette(
  skin: ControlSkin,
  variant: string,
  role: "button" | "toggle",
): {
  rest: string;
  active: string;
  plinth: string;
} {
  const isDestructive = variant === "destructive";
  const isPrimary = role === "button" && variant === "default";
  const isOutline = variant === "outline";
  const isGhost = variant === "ghost" || variant === "link";

  if (skin === "flat") {
    if (isDestructive) {
      return {
        rest: "bg-destructive text-destructive-foreground border border-destructive",
        active: "bg-destructive/90 data-pressed:bg-destructive/90",
        plinth: "shadow-none",
      };
    }
    if (isPrimary) {
      return {
        rest: "bg-primary text-primary-foreground border border-primary",
        active: "bg-primary/90 data-pressed:bg-primary/90",
        plinth: "shadow-none",
      };
    }
    if (isGhost) {
      return {
        rest: "bg-transparent text-foreground border border-border/60 hover:bg-foreground/5",
        active:
          "bg-accent-tint data-pressed:bg-accent-tint data-pressed:inset-ring-(length:--border-size) data-pressed:inset-ring-control-edge",
        plinth: "shadow-none",
      };
    }
    return {
      rest: isOutline
        ? "bg-transparent text-foreground border border-control-edge hover:bg-foreground/5"
        : "bg-card text-foreground border border-control-edge",
      active:
        "data-pressed:bg-accent-tint data-pressed:inset-ring-(length:--border-size) data-pressed:inset-ring-control-edge",
      plinth: "shadow-none",
    };
  }

  if (skin === "minimal") {
    const toneRing = isDestructive
      ? "inset-ring-(length:--border-size) inset-ring-destructive text-destructive-text"
      : isPrimary
        ? "inset-ring-(length:--border-size) inset-ring-primary text-foreground"
        : "inset-ring-(length:--border-size) inset-ring-control-edge text-foreground";
    return {
      rest: cn("bg-transparent hover:bg-foreground/5", toneRing),
      active:
        "active:bg-foreground/8 data-pressed:bg-accent-tint data-pressed:inset-ring-2 data-pressed:inset-ring-signal",
      plinth: "shadow-none",
    };
  }

  if (skin === "neon") {
    const glowToken = isDestructive
      ? "[--hw-glow:var(--destructive-glow)]"
      : "[--hw-glow:var(--signal-glow)]";
    const ringColor = isDestructive ? "inset-ring-destructive" : "inset-ring-signal";
    return {
      rest: cn(
        glowToken,
        "bg-[color-mix(in_oklab,var(--well-solid)_65%,transparent)] text-foreground inset-ring-(length:--border-size)",
        isOutline || isGhost ? "inset-ring-signal/60" : ringColor,
      ),
      active:
        "data-pressed:bg-[color-mix(in_oklab,var(--signal)_18%,transparent)] data-pressed:shadow-[0_0_14px_var(--hw-glow),inset_0_0_10px_var(--hw-glow)]",
      plinth:
        "shadow-[0_0_10px_var(--hw-glow),inset_0_0_6px_var(--hw-glow)] active:shadow-[0_0_16px_var(--hw-glow),inset_0_0_10px_var(--hw-glow)]",
    };
  }

  if (skin === "hardware") {
    if (isDestructive) {
      return {
        rest: "bg-destructive bg-[linear-gradient(var(--light-angle),color-mix(in_oklab,var(--destructive)_88%,var(--highlight-color)_12%),color-mix(in_oklab,var(--destructive),var(--shadow-color)_28%))] text-destructive-foreground border border-hardware-edge",
        active: "data-pressed:brightness-110",
        plinth:
          "shadow-[inset_0_1px_0_color-mix(in_oklab,var(--highlight-color)_24%,transparent),0_var(--key-plinth)_0_color-mix(in_oklab,var(--destructive),var(--shadow-color)_65%),0_6px_12px_-3px_color-mix(in_oklab,var(--shadow-color)_55%,transparent)] active:shadow-[inset_0_2px_4px_color-mix(in_oklab,var(--shadow-color)_45%,transparent),0_var(--key-plinth-down)_0_color-mix(in_oklab,var(--destructive),var(--shadow-color)_65%)] data-pressed:shadow-[inset_0_2px_4px_color-mix(in_oklab,var(--shadow-color)_45%,transparent),0_var(--key-plinth-down)_0_color-mix(in_oklab,var(--destructive),var(--shadow-color)_65%)]",
      };
    }
    if (isPrimary) {
      return {
        rest: "bg-primary bg-[linear-gradient(var(--light-angle),color-mix(in_oklab,var(--primary)_90%,var(--highlight-color)_14%),color-mix(in_oklab,var(--primary),var(--shadow-color)_26%))] text-primary-foreground border border-hardware-edge",
        active: "",
        plinth:
          "shadow-[inset_0_1px_0_color-mix(in_oklab,var(--highlight-color)_28%,transparent),0_var(--key-plinth)_0_color-mix(in_oklab,var(--primary),var(--shadow-color)_65%),0_6px_12px_-3px_color-mix(in_oklab,var(--shadow-color)_55%,transparent)] active:shadow-[inset_0_2px_4px_color-mix(in_oklab,var(--shadow-color)_45%,transparent),0_var(--key-plinth-down)_0_color-mix(in_oklab,var(--primary),var(--shadow-color)_65%)]",
      };
    }
    return {
      rest: "bg-(--control-bottom) bg-[linear-gradient(var(--light-angle),color-mix(in_oklab,var(--control-top)_76%,var(--well-solid)),color-mix(in_oklab,var(--control-bottom)_60%,var(--well-solid)))] text-foreground border border-hardware-edge",
      active:
        "data-pressed:bg-[color-mix(in_oklab,var(--signal)_20%,var(--well-solid))] data-pressed:inset-ring-(length:--border-size) data-pressed:inset-ring-hardware-edge",
      plinth:
        "shadow-[inset_0_1px_0_color-mix(in_oklab,var(--highlight-color)_18%,transparent),0_var(--key-plinth)_0_color-mix(in_oklab,var(--shadow-color)_58%,var(--control-bottom)),0_6px_12px_-3px_color-mix(in_oklab,var(--shadow-color)_55%,transparent)] active:shadow-[inset_0_2px_4px_color-mix(in_oklab,var(--shadow-color)_50%,transparent),0_var(--key-plinth-down)_0_color-mix(in_oklab,var(--shadow-color)_58%,var(--control-bottom))] data-pressed:shadow-[inset_0_2px_4px_color-mix(in_oklab,var(--shadow-color)_50%,transparent),0_var(--key-plinth-down)_0_color-mix(in_oklab,var(--shadow-color)_58%,var(--control-bottom))]",
    };
  }

  // "instrument" (default machined look)
  if (isDestructive) {
    return {
      rest: "bg-destructive bg-[linear-gradient(var(--light-angle),color-mix(in_oklab,var(--destructive),var(--highlight-color)_16%),var(--destructive))] text-destructive-foreground border border-hardware-edge",
      active: "",
      plinth:
        "shadow-[inset_0_1px_0_color-mix(in_oklab,var(--highlight-color)_24%,transparent),0_var(--key-plinth)_0_color-mix(in_oklab,var(--destructive),var(--shadow-color)_52%),0_6px_12px_-4px_oklch(from_var(--destructive-drop)_l_c_h/calc(alpha*var(--drop-alpha)))] active:shadow-[inset_0_1px_3px_color-mix(in_oklab,var(--shadow-color)_35%,transparent),0_var(--key-plinth-down)_0_color-mix(in_oklab,var(--destructive),var(--shadow-color)_52%)]",
    };
  }
  if (isPrimary) {
    return {
      rest: "bg-primary bg-[linear-gradient(var(--light-angle),color-mix(in_oklab,var(--primary),var(--highlight-color)_20%),var(--primary))] text-primary-foreground border border-hardware-edge",
      active: "",
      plinth:
        "shadow-[inset_0_1px_0_color-mix(in_oklab,var(--highlight-color)_30%,transparent),0_var(--key-plinth)_0_color-mix(in_oklab,var(--primary),var(--shadow-color)_52%),0_6px_14px_-4px_oklch(from_var(--primary-drop)_l_c_h/calc(alpha*var(--drop-alpha)))] active:shadow-[inset_0_1px_3px_color-mix(in_oklab,var(--shadow-color)_35%,transparent),0_var(--key-plinth-down)_0_color-mix(in_oklab,var(--primary),var(--shadow-color)_52%)]",
    };
  }
  if (isGhost) {
    return {
      rest: "bg-transparent text-foreground hover:bg-foreground/7 border border-transparent",
      active:
        "active:bg-foreground/10 data-pressed:bg-accent-tint data-pressed:inset-ring-(length:--border-size) data-pressed:inset-ring-hardware-edge",
      plinth:
        "shadow-(--control-shadow) active:shadow-(--control-shadow-press) data-pressed:shadow-(--control-shadow-press)",
    };
  }
  return {
    rest: isOutline
      ? "bg-transparent text-foreground border border-border hover:bg-foreground/5"
      : "bg-(--control-bottom) bg-[linear-gradient(var(--control-top),var(--control-bottom))] text-foreground border border-hardware-edge",
    active:
      "data-pressed:bg-accent-tint data-pressed:bg-none data-pressed:inset-ring-(length:--border-size) data-pressed:inset-ring-hardware-edge",
    plinth:
      "shadow-[var(--edge-highlight),0_var(--key-plinth)_0_color-mix(in_oklab,var(--shadow-color)_42%,var(--control-bottom)),var(--control-shadow)] active:shadow-[var(--control-shadow-press),0_var(--key-plinth-down)_0_color-mix(in_oklab,var(--shadow-color)_42%,var(--control-bottom))] data-pressed:shadow-[var(--control-shadow-press),0_var(--key-plinth-down)_0_color-mix(in_oklab,var(--shadow-color)_42%,var(--control-bottom))]",
  };
}

/** Plinth depth follows `--key-depth`: rest is full depth, pressed leaves 1 px. */
const KEY_DEPTH_VARS =
  "[--key-plinth:var(--key-depth,3px)] [--key-plinth-down:min(1px,var(--key-depth,3px))]";
const KEY_PRESS_TRAVEL =
  "motion-safe:active:translate-y-[max(0px,calc(var(--key-depth,3px)-1px))] motion-safe:data-pressed:translate-y-[calc(var(--key-depth,3px)*var(--key-latch,0.5))]";
/**
 * A press shows on the whole key, as on Button and Toggle keys (keys.css): where the key travels
 * under 1 px (a flat theme, `--key-depth` 0–1 px) it takes a ring in its ink while held, 2 px at no
 * travel and none from 1 px. Slate keycap, arcade and rubber presses read 1.0:1 without it.
 */
const KEY_PRESS_RING =
  "[--hw-press-ring:clamp(0px,calc((1px_-_max(0px,var(--key-depth,3px)_-_1px))_*_4),2px)] active:inset-ring-(length:--hw-press-ring) active:inset-ring-current";
/** Rubber travels half its depth. */
const RUBBER_PRESS_RING =
  "[--hw-press-ring:clamp(0px,calc((1px_-_var(--key-depth,3px)_*_0.5)_*_4),2px)] active:inset-ring-(length:--hw-press-ring) active:inset-ring-current";

/**
 * Shared Tailwind classes for hardware button/toggle appearances (`tact`, `arcade`, `rubber`, `keycap`).
 * Keeps press sink in `--motion-press-duration` and spring return in `--motion-spring-duration`.
 */
export function hardwareKeyRootClasses({
  appearance,
  size = "default",
  variant = "default",
  skin = "instrument",
  role,
}: {
  appearance: Exclude<HardwareAppearance, "default">;
  size?: HardwareButtonSize;
  variant?: string;
  skin?: ControlSkin;
  role: "button" | "toggle";
}): string {
  const palette = hardwareSurfacePalette(skin, variant, role);
  const sizeClass = HARDWARE_SIZE_MAP[appearance][size] ?? HARDWARE_SIZE_MAP[appearance].default;

  if (appearance === "keycap") {
    // Keycap housing: outer sculpted skirt; the top face inside (`hardwareKeycapFaceClasses`) travels!
    const housingSkin =
      skin === "minimal"
        ? "bg-transparent inset-ring-(length:--border-size) inset-ring-control-edge"
        : skin === "neon"
          ? "bg-[color-mix(in_oklab,var(--well-solid)_75%,transparent)] inset-ring-(length:--border-size) inset-ring-signal/60 shadow-[0_0_10px_var(--signal-glow)]"
          : skin === "flat"
            ? "bg-muted border border-control-edge"
            : "bg-(--control-bottom) bg-[linear-gradient(var(--light-angle),color-mix(in_oklab,var(--control-bottom)_82%,var(--shadow-color)_18%),color-mix(in_oklab,var(--shadow-color)_42%,var(--control-bottom)))] border border-hardware-edge shadow-[0_var(--key-plinth)_0_color-mix(in_oklab,var(--shadow-color)_55%,var(--control-bottom)),var(--control-shadow)]";

    return cn(
      KEY_DEPTH_VARS,
      "group/keycap relative isolate inline-flex items-stretch justify-center rounded-(--key-radius)",
      // Disable root translate/scale so physical travel lives strictly on the keycap top face.
      "motion-safe:active:translate-y-0 motion-safe:active:scale-100 motion-safe:data-pressed:translate-y-0",
      housingSkin,
      sizeClass,
    );
  }

  if (appearance === "tact") {
    return cn(
      KEY_DEPTH_VARS,
      "isolate rounded-(--key-radius)",
      palette.rest,
      palette.plinth,
      palette.active,
      KEY_PRESS_TRAVEL,
      KEY_PRESS_RING,
      "motion-safe:active:scale-100",
      sizeClass,
    );
  }

  if (appearance === "arcade") {
    const domeOverlay =
      skin === "flat" || skin === "minimal"
        ? ""
        : "after:pointer-events-none after:absolute after:inset-0 after:z-(--layer-below) after:rounded-full after:bg-[radial-gradient(circle_at_var(--specular-x)_var(--specular-y),color-mix(in_oklab,var(--highlight-color)_calc(38%*var(--key-highlight,1)),transparent)_0%,transparent_58%)]";
    const collarRing = skin === "minimal" ? "" : "ring-(length:--border-size) ring-well";
    return cn(
      KEY_DEPTH_VARS,
      "isolate overflow-hidden rounded-(--key-radius,9999px)",
      palette.rest,
      palette.plinth,
      palette.active,
      domeOverlay,
      collarRing,
      KEY_PRESS_TRAVEL,
      KEY_PRESS_RING,
      "motion-safe:active:scale-(--interaction-press-scale) motion-safe:data-pressed:scale-(--interaction-press-scale)",
      sizeClass,
    );
  }

  // "rubber" soft drum-machine silicone pad (low highlight 0.5 by default for matte rubber)
  const rubberSurface =
    skin === "minimal" || skin === "neon"
      ? palette.rest
      : skin === "flat"
        ? palette.rest
        : variant === "destructive"
          ? "bg-[color-mix(in_oklab,var(--destructive)_82%,var(--well-solid))] text-destructive-foreground border border-hardware-edge shadow-[inset_0_1px_2px_color-mix(in_oklab,var(--highlight-color)_calc(18%*var(--key-highlight,0.5)),transparent),inset_0_-2px_4px_color-mix(in_oklab,var(--shadow-color)_35%,transparent),var(--control-shadow)]"
          : role === "button" && variant === "default"
            ? // Rubber is dark silicone in dark themes: the primary tints the face and the legend
              // (--key-rubber-face, --key-rubber-ink), so a pale primary no longer reads as a grey office key.
              "bg-(--key-rubber-face) text-(--key-rubber-ink) border border-hardware-edge shadow-[inset_0_1px_2px_color-mix(in_oklab,var(--highlight-color)_calc(18%*var(--key-highlight,0.5)),transparent),inset_0_-2px_4px_color-mix(in_oklab,var(--shadow-color)_35%,transparent),var(--control-shadow)]"
            : "bg-[color-mix(in_oklab,var(--control-bottom)_80%,var(--well-solid))] text-foreground border border-hardware-edge shadow-[inset_0_1px_2px_color-mix(in_oklab,var(--highlight-color)_calc(14%*var(--key-highlight,0.5)),transparent),inset_0_-2px_4px_color-mix(in_oklab,var(--shadow-color)_32%,transparent),var(--control-shadow)]";

  return cn(
    "isolate rounded-(--key-radius)",
    rubberSurface,
    skin !== "flat" && skin !== "minimal" && "bg-(image:--mat-rubber-specular)",
    palette.active,
    skin === "flat" || skin === "minimal"
      ? "shadow-none active:shadow-none data-pressed:shadow-none"
      : "active:shadow-(--control-shadow-press) data-pressed:shadow-[var(--control-shadow-press),0_0_10px_var(--signal-glow)]",
    "motion-safe:active:translate-y-[calc(var(--key-depth,3px)*0.5)] motion-safe:active:scale-(--interaction-press-scale-rubber) motion-safe:data-pressed:scale-(--interaction-press-scale-rubber)",
    RUBBER_PRESS_RING,
    sizeClass,
  );
}

/**
 * Top face classes for `appearance="keycap"`: shows physical downward travel inside its skirt housing.
 */
export function hardwareKeycapFaceClasses({
  variant = "default",
  skin = "instrument",
  role,
  size = "default",
  ledPosition,
}: {
  variant?: string;
  skin?: ControlSkin;
  role: "button" | "toggle";
  size?: HardwareButtonSize;
  ledPosition?: HardwareLedPosition;
}): string {
  const palette = hardwareSurfacePalette(skin, variant, role);
  const pad = size === "xs" || size === "icon-xs" ? "px-2 py-1" : "px-3 py-1";
  return cn(
    "relative isolate flex w-full flex-1 items-center justify-center gap-2 rounded-[calc(var(--key-radius)-2px)] border-0",
    ledPosition === "top" && "flex-col gap-1",
    pad,
    palette.rest,
    palette.active,
    skin !== "flat" &&
      skin !== "minimal" &&
      "shadow-[inset_0_1px_0_color-mix(in_oklab,var(--highlight-color)_calc(18%*var(--key-highlight,1)),transparent),inset_0_-1px_1px_color-mix(in_oklab,var(--shadow-color)_32%,transparent),0_1px_2px_color-mix(in_oklab,var(--shadow-color)_38%,transparent)]",
    "transition-[translate,scale,background-color] duration-(--motion-spring-duration) ease-(--motion-spring)",
    "group-active/keycap:duration-(--motion-press-duration) group-active/keycap:ease-(--motion-ease-out) motion-safe:group-active/keycap:translate-y-[max(0px,calc(var(--key-depth,4px)-1px))]",
    "motion-safe:group-data-pressed/keycap:translate-y-[calc(var(--key-depth,4px)*var(--key-latch,0.5))]",
    // The face shows the press where it travels under 1 px (KEY_PRESS_RING).
    "[--hw-press-ring:clamp(0px,calc((1px_-_max(0px,var(--key-depth,4px)_-_1px))_*_4),2px)] group-active/keycap:inset-ring-(length:--hw-press-ring) group-active/keycap:inset-ring-current",
    "motion-reduce:translate-none motion-reduce:scale-none motion-reduce:transform-none motion-reduce:transition-none",
  );
}
