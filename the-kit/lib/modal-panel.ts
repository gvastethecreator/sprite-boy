import * as React from "react";

/**
 * The scrim behind a modal panel (dialog, sheet). A panel with no motion (`data-entry="instant"`)
 * shows it at once too, so a static first frame stays still. Add `fixed` or `absolute` for its place.
 */
export const modalScrimClass =
  "inset-0 bg-(--overlay-color) backdrop-blur-(--overlay-blur) transition-opacity duration-(--motion-duration) ease-(--motion-ease-out) data-ending-style:duration-(--motion-duration-fast) data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none data-[entry=instant]:transition-none data-[entry=instant]:data-starting-style:opacity-100 data-scrim-covered:bg-transparent! data-scrim-covered:backdrop-blur-none!";

// A viewport modal stack contributes one scrim, whichever panels it holds. Keep every native
// backdrop mounted (outside-press and top-layer ownership stay with UI SDK).
const modalScrims = new WeakMap<Document, Set<HTMLElement>>();
function trackModalScrim(node: HTMLElement) {
  const doc = node.ownerDocument;
  let stack = modalScrims.get(doc);
  if (!stack) modalScrims.set(doc, (stack = new Set()));
  const entries = stack;
  const sync = () => {
    let painted = false;
    for (const scrim of entries) {
      const active =
        !scrim.hidden &&
        (scrim.hasAttribute("data-open") || scrim.hasAttribute("data-ending-style"));
      scrim.toggleAttribute(
        "data-scrim-covered",
        active && painted && !scrim.hasAttribute("data-force-render"),
      );
      if (active) painted = true;
    }
  };
  const update = () => {
    if (node.hasAttribute("data-open")) {
      if (!entries.has(node)) entries.add(node);
    } else if (node.hidden || !node.hasAttribute("data-ending-style")) {
      entries.delete(node);
      node.removeAttribute("data-scrim-covered");
    }
    sync();
  };
  const observer = new MutationObserver(update);
  observer.observe(node, {
    attributes: true,
    attributeFilter: ["data-open", "data-ending-style", "hidden"],
  });
  update();
  return () => {
    observer.disconnect();
    entries.delete(node);
    node.removeAttribute("data-scrim-covered");
    sync();
  };
}

/** The ref of a viewport modal's backdrop: only the first open one in the document paints. */
export function useModalScrim(modal: boolean) {
  return React.useCallback(
    (node: HTMLElement | null) => {
      if (node && modal) return trackModalScrim(node);
    },
    [modal],
  );
}

/**
 * `onScroll` of the panel's scroller, a `peer` before the corner close key: the key frosts only what
 * passes under it (`peer-data-scrolled:`), so it shows no tile at rest.
 */
export const markScrolled = ({ currentTarget: body }: React.UIEvent<HTMLElement>) =>
  body.toggleAttribute("data-scrolled", body.scrollTop > 0);
