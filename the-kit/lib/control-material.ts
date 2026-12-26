/**
 * Surfaces of lit control parts (a knob body, a fader cap, a thumb). The preset's control material
 * sets the fill and the specular (`--mat-control-*`), its finish adds the sheen and bevel
 * (`--control-finish-*`), and the light angle is shared, so a part reads as metal, plastic, rubber
 * or glass without a local gradient. Add the pressed shadow, edge, and hover classes at the call
 * site. Use them on parts that do not rotate: a rotating part would turn its own light.
 *
 * Each class is written out whole so Tailwind finds it; do not build them from parts.
 */

/** Fill, finish and tone, without the specular: pair with `CONTROL_SPECULAR` on a fixed layer above. */
export const CONTROL_BODY =
  "bg-(--mat-control-fill) bg-[image:var(--control-finish-gradient),linear-gradient(var(--light-angle),color-mix(in_oklab,var(--control-top)_20%,transparent),color-mix(in_oklab,var(--control-bottom)_20%,transparent))] shadow-[var(--control-shadow),var(--control-finish-shadow)]";

/** The material's specular alone, for a fixed layer above a part that turns underneath it. */
export const CONTROL_SPECULAR = "bg-[image:var(--mat-control-specular)]";

/** Fill, specular, finish and tone together, for a cap that does not turn. */
export const CONTROL_CAP =
  "bg-(--mat-control-fill) bg-[image:var(--mat-control-specular),var(--control-finish-gradient),linear-gradient(var(--light-angle),color-mix(in_oklab,var(--control-top)_20%,transparent),color-mix(in_oklab,var(--control-bottom)_20%,transparent))] shadow-[var(--control-shadow),var(--control-finish-shadow)]";

/** `CONTROL_CAP` without a shadow, for parts that set their own. */
export const CONTROL_CAP_FACE =
  "bg-(--mat-control-fill) bg-[image:var(--mat-control-specular),var(--control-finish-gradient),linear-gradient(var(--light-angle),color-mix(in_oklab,var(--control-top)_20%,transparent),color-mix(in_oklab,var(--control-bottom)_20%,transparent))]";
