/**
 * Shared hardware key types across Button, ButtonGroup, Toggle, and ToggleGroup.
 */

/**
 * The key design. `sculpted` (default) and `flat` are the two base looks; the rest are
 * alternative designs: `backlit` (silicone pad lit from below through a light guide), `latch`
 * (latching push switch with a lamp window), `touch` (flush capacitive glass key with a light
 * ring), `membrane` (printed membrane panel with an embossed dome), and the lit DJ keys: `edge`
 * (dark rubber key with a light pipe at its edge) and `ring` (round key with an LED ring around a
 * rubber or spun-metal cap). `light`, `lens` and `tone` set where and how the lit keys glow.
 */
export type KeyStyle =
  | "sculpted"
  | "flat"
  | "backlit"
  | "latch"
  | "touch"
  | "membrane"
  | "edge"
  | "ring";
/**
 * Where a lit key (`edge`, `ring`) shows its light: the `edge` (or ring), the `legend` text, `both`,
 * a `bar` under the legend (hot cue), or a `dot` LED in the center.
 */
export type KeyLight = "edge" | "legend" | "both" | "bar" | "dot";
/** The lit part's lens: `tinted` (glowing light pipe, the hardware look) or `matte` (a flat line). */
export type KeyLens = "tinted" | "matte";
/** The cap inside a `ring` key: black `rubber` or spun `metal`. Same words as Knob `material`. */
export type KeyCapMaterial = "rubber" | "metal";
export type KeyTravel = "none" | "short" | "deep";
export type KeyPressStyle = "darken" | "travel";
export type KeyLabelWeight = "normal" | "medium" | "semibold";
export type KeyRadius = "sm" | "md" | "lg" | "full";
export type KeyLedSize = "sm" | "md" | "lg";

export const KEY_STYLES = [
  "sculpted",
  "flat",
  "backlit",
  "latch",
  "touch",
  "membrane",
  "edge",
  "ring",
] as const satisfies readonly KeyStyle[];

/** Lit key designs: their light follows press, `lit` (Button) and `pressed` (Toggle). */
export const LIT_KEY_STYLES = new Set<KeyStyle>(["edge", "ring"]);
/**
 * Keys that can take a lit style (Button and Toggle with a plain appearance, no puck, one of these
 * variants) carry `data-lit-key`; styles/lit-keys.css keys every rule on it.
 */
export function canLightKey(variant: string, plain: boolean): boolean {
  return (
    plain &&
    (variant === "default" ||
      variant === "secondary" ||
      variant === "destructive" ||
      variant === "group")
  );
}

export function isKeyStyle(value: unknown): value is KeyStyle {
  return typeof value === "string" && (KEY_STYLES as readonly string[]).includes(value);
}

export const KEY_TRAVEL_PX: Record<KeyTravel, number> = {
  none: 0,
  short: 4,
  deep: 6,
};
