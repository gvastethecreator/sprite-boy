import * as React from "react";

/**
 * The look shared by the content components (Badge, Alert, Card, Avatar, Separator, Tabs,
 * Breadcrumb, Pagination, Table, Accordion, Progress, Skeleton, Tooltip, Kbd):
 * - `instrument`: machined panels, lit top edges, recessed wells and a lit signal (the default).
 * - `editorial`: print. Hairline rules instead of boxes, no depth, underlined links, quiet fills.
 * - `flat`: solid tinted fills, no gradients, no shadows; the lightest to render.
 * - `glass`: frosted panels with a subtle backdrop blur and a lit rim, over imagery or patterns.
 * - `console`: dense pro tools. Mono readouts, 4 px tighter rows, recessed wells and LED tones.
 *
 * `instrument` paints from each component's own classes; the other skins are drawn by each
 * component's stylesheet (`styles/<name>.css`), keyed on `data-skin` on each component root.
 */
export type ContentSkin = "instrument" | "editorial" | "flat" | "glass" | "console";

export const CONTENT_SKINS: readonly ContentSkin[] = [
  "instrument",
  "editorial",
  "flat",
  "glass",
  "console",
];

const ContentSkinContext = React.createContext<ContentSkin | undefined>(undefined);

/** Sets the skin of every content component in the subtree; a component's own `skin` prop wins. */
export function ContentSkinProvider({
  skin,
  children,
}: {
  skin: ContentSkin;
  children?: React.ReactNode;
}) {
  return <ContentSkinContext.Provider value={skin}>{children}</ContentSkinContext.Provider>;
}

/** The prop, else the nearest provider, else `instrument`. */
export function useContentSkin(skin?: ContentSkin): ContentSkin {
  const inherited = React.useContext(ContentSkinContext);
  return skin ?? inherited ?? "instrument";
}

/** The root attribute: none for `instrument`, so the default look carries no selector cost. */
export function skinAttr(skin: ContentSkin): ContentSkin | undefined {
  return skin === "instrument" ? undefined : skin;
}
