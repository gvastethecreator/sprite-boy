// A stop or retarget invalidates setFrame's next-frame rewrite.
export const pending = new WeakMap<Element, number>();

// Only a placed element owns its transition and can veto a replay of its pose.
export const activePlacements = new WeakMap<
  Element,
  { stop(): void; canReplay(): boolean; commitTransition(write: () => void): void }
>();
