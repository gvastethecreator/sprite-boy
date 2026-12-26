import * as React from "react";
import { useLatest } from "./use-latest";

/** Re-place a persistent pose when its local writing direction flips, even without a render. */
export function useInlineDirectionChange(
  ref: React.RefObject<HTMLElement | null>,
  enabled: boolean,
  onChange: (rtl: boolean) => void,
) {
  const change = useLatest(onChange);
  React.useLayoutEffect(() => {
    const element = ref.current;
    if (enabled && element) return observeInlineDirection(element, (rtl) => change.current(rtl));
  }, [ref, enabled, change]);
}

/** For paint that needs a physical transform origin or mirror. Read after hydration. */
export function useInlineRtl(
  ref: React.RefObject<HTMLElement | null>,
  enabled = true,
  onChange?: (rtl: boolean) => void,
) {
  const change = useLatest(onChange);
  const [rtl, setRtl] = React.useState(false);
  React.useLayoutEffect(() => {
    const element = ref.current;
    if (!enabled || !element) return;
    setRtl(getComputedStyle(element).direction === "rtl");
    return observeInlineDirection(element, (next) => {
      change.current?.(next);
      setRtl(next);
    });
  }, [ref, enabled, change]);
  return enabled && rtl;
}

/** For placement functions owned by an existing effect, share its lifetime and cleanup. */
export function observeInlineDirection(element: HTMLElement, onChange: (rtl: boolean) => void) {
  let direction = getComputedStyle(element).direction;
  const observer = new MutationObserver(() => {
    watch();
    const next = getComputedStyle(element).direction;
    if (next === direction) return;
    direction = next;
    onChange(next === "rtl");
  });
  // A nearer override can appear, or the current one can disappear. Watch only this
  // inheritance path, stopping at its boundary. Sibling trees never wake the observer.
  function watch() {
    observer.disconnect();
    for (let node: HTMLElement | null = element; node; node = node.parentElement) {
      observer.observe(node, { attributeFilter: ["dir"] });
      if (node.dir === "ltr" || node.dir === "rtl") break;
    }
  }
  watch();
  return () => observer.disconnect();
}
