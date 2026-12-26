import * as React from "react";

// Bundlers replace `process.env.NODE_ENV`; the local type keeps copied source free of @types/node.
declare const process: { env: { NODE_ENV?: string } };

const useLayoutEffect = typeof document !== "undefined" ? React.useLayoutEffect : React.useEffect;

const useInsertionEffect: typeof useLayoutEffect =
  ((React as never)[" useInsertionEffect ".trim()] as typeof useLayoutEffect | undefined) ||
  useLayoutEffect;

type ChangeHandler<T> = (state: T) => void;
type SetStateFn<T> = React.Dispatch<React.SetStateAction<T>>;

interface UseControllableStateParams<T> {
  prop?: T | undefined;
  defaultProp: T;
  onChange?: ChangeHandler<T>;
  caller?: string;
}

export function useControllableState<T>(params: UseControllableStateParams<T>): [T, SetStateFn<T>] {
  const [value, setValue] = useControllableStateWithImmediateChange(params);
  return [value, setValue];
}

/** The third setter delivers onChange before the caller commits a discrete edit. */
export function useControllableStateWithImmediateChange<T>({
  prop,
  defaultProp,
  onChange = () => {},
  caller,
}: UseControllableStateParams<T>): [T, SetStateFn<T>, (next: T) => void] {
  const [uncontrolledProp, setUncontrolledProp] = React.useState(defaultProp);
  const lastNotified = React.useRef(uncontrolledProp);
  const onChangeRef = React.useRef(onChange);
  useInsertionEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const notifyUncontrolledChange = React.useCallback((next: T) => {
    if (Object.is(lastNotified.current, next)) return;
    lastNotified.current = next;
    onChangeRef.current(next);
  }, []);
  React.useEffect(() => {
    notifyUncontrolledChange(uncontrolledProp);
  }, [uncontrolledProp, notifyUncontrolledChange]);

  const isControlled = prop !== undefined;
  const value = isControlled ? prop : uncontrolledProp;
  const isControlledRef = React.useRef(isControlled);

  React.useEffect(() => {
    if (process.env.NODE_ENV === "production") return;

    const wasControlled = isControlledRef.current;
    if (wasControlled !== isControlled) {
      const from = wasControlled ? "controlled" : "uncontrolled";
      const to = isControlled ? "controlled" : "uncontrolled";
      // eslint-disable-next-line no-console -- Development-only controlled/uncontrolled diagnostic.
      console.warn(
        `${caller || "A component"} changed from ${from} to ${to}. Decide between controlled or uncontrolled usage for the full component lifetime.`,
      );
    }

    isControlledRef.current = isControlled;
  }, [caller, isControlled]);

  const setValue = React.useCallback<SetStateFn<T>>(
    (nextValue) => {
      if (isControlled) {
        const resolvedValue = isFunction(nextValue) ? nextValue(prop) : nextValue;
        if (resolvedValue !== prop) {
          onChangeRef.current?.(resolvedValue);
        }
        return;
      }

      setUncontrolledProp(nextValue);
    },
    [isControlled, onChangeRef, prop, setUncontrolledProp],
  );

  const setValueImmediately = (next: T) => {
    setValue(() => next);
    if (!isControlled) notifyUncontrolledChange(next);
  };

  return [value, setValue, setValueImmediately];
}

function isFunction(value: unknown): value is (...args: never[]) => unknown {
  return typeof value === "function";
}
