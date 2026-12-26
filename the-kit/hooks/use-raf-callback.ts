import * as React from "react";
import { useLatest } from "./use-latest";

export interface RafCallback<Args extends unknown[]> {
  (...args: Args): void;
  /** Runs the latest queued call immediately and clears the pending frame. */
  flush: () => void;
  /** Cancels any scheduled frame and drops queued arguments. */
  cancel: () => void;
}

/**
 * Coalesces high-frequency callbacks (such as `pointermove` or `scroll`) to at most one invocation
 * per animation frame, always delivering the latest arguments. Cancels automatically on unmount.
 */
export function useRafCallback<Args extends unknown[]>(
  callback: (...args: Args) => void,
): RafCallback<Args> {
  const latest = useLatest(callback);
  const frameRef = React.useRef<number | null>(null);
  const pendingRef = React.useRef<Args | null>(null);

  const cancel = React.useCallback(() => {
    if (frameRef.current !== null && typeof cancelAnimationFrame !== "undefined") {
      cancelAnimationFrame(frameRef.current);
    }
    frameRef.current = null;
    pendingRef.current = null;
  }, []);

  const flush = React.useCallback(() => {
    if (frameRef.current !== null && typeof cancelAnimationFrame !== "undefined") {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    const args = pendingRef.current;
    pendingRef.current = null;
    if (args) latest.current(...args);
  }, [latest]);

  const schedule = React.useCallback(
    (...args: Args) => {
      pendingRef.current = args;
      if (typeof requestAnimationFrame === "undefined") {
        flush();
        return;
      }
      if (frameRef.current !== null) return;
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null;
        const queued = pendingRef.current;
        pendingRef.current = null;
        if (queued) latest.current(...queued);
      });
    },
    [flush, latest],
  );

  React.useEffect(() => cancel, [cancel]);

  return React.useMemo(() => {
    const fn = ((...args: Args) => schedule(...args)) as RafCallback<Args>;
    fn.flush = flush;
    fn.cancel = cancel;
    return fn;
  }, [schedule, flush, cancel]);
}
