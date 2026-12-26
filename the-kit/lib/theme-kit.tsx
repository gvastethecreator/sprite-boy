import * as React from "react";

import type { ControlSkin } from "./control-skin";

/**
 * A theme's default look for each hardware control: what a Knob, Fader, Switch, key, LED, pad,
 * segment display, level meter, piano keybed, computer keyboard, lever, selector switch or silkscreen print draws when its own prop is unset. Every key is optional, and a
 * component's explicit prop always wins over the kit. The unions repeat the components' own
 * (`KnobCapStyle`, `FaderCapStyle`, …) so this file stands alone in the registry.
 */
export interface ThemeKit {
  /** The drag controls' skin, under any `ControlSkinProvider` and a control's own `skin`. */
  skin?: ControlSkin;
  knob?: {
    /** `ring` applies to a Knob that sets no dial-only prop. */
    appearance?: "dial" | "ring";
    /** Dial caps; a ring takes only `sculpted` or `flat`. */
    capStyle?:
      | "sculpted"
      | "flat"
      | "led"
      | "chicken-head"
      | "skirted"
      | "vector"
      | "knurled"
      | "scalloped"
      | "ring";
    indicator?: "line" | "dot" | "notch" | "needle" | "none";
    /** The scale printed round a dial. */
    scale?: "ticks" | "dots" | "segments" | "arc" | "tapered" | "none";
  };
  fader?: {
    capStyle?: "sculpted" | "flat" | "block" | "t-bar" | "line" | "dome" | "clear";
    /** How the ticks print. */
    scale?: "ladder" | "flat" | "pitch";
    /** What holds the track. */
    housing?: "none" | "tray" | "raised" | "plate";
  };
  /** `appearance` applies to a Switch with no custom thumb. */
  switch?: { appearance?: "track" | "lever" | "rocker" | "slide" | "key" };
  /** Under any `ControlSkinProvider` or skin prop that asks for `flat`, `minimal` or `neon`. */
  lever?: { paddleStyle?: "sculpted" | "flat" | "window" };
  /** The rotary and slide cap; it draws on the `instrument` skin only, like the prop. */
  selector?: { capStyle?: "bar" | "chicken-head" | "flat" | "round" };
  /** Hardware keys: a filled Button (default, secondary, destructive) or Toggle that sets no `appearance`. */
  key?: { appearance?: "default" | "tact" | "arcade" | "rubber" | "keycap" };
  led?: { lens?: "tinted" | "matte" | "diffused" | "jewel" | "vfd" | "dot" };
  pad?: { padStyle?: "sculpted" | "flat" | "rgb" | "led" | "glass" | "clip" | "edge" };
  segment?: {
    technology?: "led" | "vfd";
    lens?: "tinted" | "smoked" | "lcd" | "lcd-negative" | "matte";
  };
  meter?: { variant?: "bar" | "led" | "needle" | "dots" | "daw" };
  piano?: { keyStyle?: "classic" | "waterfall" | "flat" | "minimal" | "mini" | "lit" | "roll" };
  /** Under any `ControlSkinProvider` or skin prop that asks for `flat`, `minimal` or `neon`. */
  keyboard?: {
    keyStyle?: "mechanical" | "chiclet" | "low-profile" | "backlit" | "retro" | "outline" | "synth";
  };
  /** Under any `PrintStyleProvider` and a Silkscreen part's own `printStyle`. */
  silkscreen?: { printStyle?: "ink" | "flat" };
}

const EMPTY_KIT: ThemeKit = {};

const ThemeKitContext = React.createContext<ThemeKit>(EMPTY_KIT);

/**
 * Sets the kit of every control in the subtree. `ThemeConfigProvider` and `ThemeScope` provide the
 * theme's own kit; without a provider every control keeps its built-in default.
 */
export function ThemeKitProvider({ kit, children }: { kit: ThemeKit; children?: React.ReactNode }) {
  return <ThemeKitContext.Provider value={kit}>{children}</ThemeKitContext.Provider>;
}

/** The nearest kit, or an empty one. */
export function useThemeKit(): ThemeKit {
  return React.useContext(ThemeKitContext);
}
