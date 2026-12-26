import * as React from "react";

import { useThemeKit } from "./theme-kit";

/**
 * The look shared by the drag controls (Knob dial, Fader, XY Pad): `instrument` machined parts with
 * a lit signal, `flat` solid parts with no depth or glow, `minimal` the track, fill and a small
 * handle only, `hardware` knurled and rubber gear parts, `neon` lit lines on dark with no body fill.
 */
export type ControlSkin = "instrument" | "flat" | "minimal" | "hardware" | "neon";

const ControlSkinContext = React.createContext<ControlSkin | undefined>(undefined);

/** Sets the skin of every drag control in the subtree; a control's own `skin` prop wins. */
export function ControlSkinProvider({
  skin,
  children,
}: {
  skin: ControlSkin;
  children?: React.ReactNode;
}) {
  return <ControlSkinContext.Provider value={skin}>{children}</ControlSkinContext.Provider>;
}

/** The prop, else the nearest provider: a skin chosen for this subtree, not the theme kit's. */
export function useProvidedControlSkin(skin?: ControlSkin): ControlSkin | undefined {
  const inherited = React.useContext(ControlSkinContext);
  return skin ?? inherited;
}

/** The prop, else the nearest provider, else the theme kit's skin, else `instrument`. */
export function useControlSkin(skin?: ControlSkin): ControlSkin {
  const provided = useProvidedControlSkin(skin);
  const kit = useThemeKit();
  return provided ?? kit.skin ?? "instrument";
}
