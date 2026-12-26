import * as React from "react";
import { dispatch } from "@ui-sdk/core";
import { renderElement } from "@ui-sdk/react/primitive";

/** What `actionsRef` exposes on a popup root. */
export type PopupActions = {
  /** Closes the popup, like a Close part. */
  close: () => void;
};

/** The trigger an open or close came from, next to UI SDK's own details. */
export type PopupTriggerDetails = {
  /** The trigger that opened, closed or took over the popup, when one did. */
  trigger?: HTMLElement;
};

export type PopupTriggerOptions = {
  /** `close()` closes the popup from anywhere. */
  actionsRef?: React.Ref<PopupActions>;
  /**
   * The `id` of the trigger the popup belongs to, with `open`: the popup opens beside it with its
   * payload, it shows the open state and focus returns to it. `onOpenChange` reports the trigger
   * a person used in `details.trigger`.
   */
  triggerId?: string | null;
  /** The trigger the popup first belongs to, when `triggerId` is not controlled. */
  defaultTriggerId?: string | null;
};

type TriggerPart = { id?: string; payload?: unknown };
type Attrs = Record<string, unknown>;

/** A part's `render`, with attributes rewritten that UI SDK keeps for itself over the props. */
export function rewriteAttrs<State extends object>(
  tag: "button" | "div" | "hr",
  rewrite: (attrs: Attrs) => Attrs,
  render: unknown,
  patch?: Partial<State>,
) {
  return (attrs: object, state: State) =>
    renderElement(
      tag,
      rewrite(attrs as Attrs) as never,
      render as never,
      { ...state, ...patch } as never,
    ) as React.ReactElement;
}

type PopupTriggerContextValue = {
  activeId: string | null;
  open: boolean;
  triggers: Map<string, unknown>;
  press: (trigger: HTMLElement, event: Event) => boolean;
  takeOver: (trigger: HTMLElement, event: Event, reason: string) => void;
};

/** The trigger a popup belongs to (`triggerId`), and the payload of each trigger with an `id`. */
export const PopupTriggerContext = React.createContext<PopupTriggerContextValue | null>(null);

type Controller = {
  open: (options: never) => unknown;
  close: (options?: never) => unknown;
  getPayload?: () => unknown;
};

type OpenChangeDetails = { reason: string; event?: Event; canceled: boolean };

/**
 * A popup root's trigger association. UI SDK tracks the trigger a person pressed; this adds the one
 * the app names. Until `triggerId` or `defaultTriggerId` is set, UI SDK's own tracking stands.
 */
export function usePopupTriggers<Details extends OpenChangeDetails, SDKController extends object>(
  createController: () => SDKController,
  {
    controller,
    open: openProp,
    defaultOpen = false,
    actionsRef,
    triggerId,
    defaultTriggerId = null,
    onOpenChange,
  }: PopupTriggerOptions & {
    controller?: SDKController;
    open?: boolean;
    defaultOpen?: boolean;
    onOpenChange?: (open: boolean, details: Details & PopupTriggerDetails) => void;
  },
) {
  const [ownController] = React.useState(createController);
  const api = (controller ?? ownController) as Controller;
  usePopupActions(api, actionsRef);
  const [ownOpen, setOwnOpen] = React.useState(defaultOpen);
  const open = openProp ?? ownOpen;
  const [ownId, setOwnId] = React.useState(defaultTriggerId);
  const named = triggerId !== undefined || defaultTriggerId !== null;
  const requested = named ? (triggerId === undefined ? ownId : triggerId) : null;
  // A close that also clears `triggerId` keeps the popup beside its trigger while it leaves.
  const [activeId, setActiveId] = React.useState(requested);
  if (open && activeId !== requested) setActiveId(requested);
  const [triggers] = React.useState(() => new Map<string, unknown>());

  const change = (
    next: boolean,
    details: Details & PopupTriggerDetails,
    notify: typeof onOpenChange = onOpenChange,
  ) => {
    details.trigger ??= details.reason.startsWith("trigger-")
      ? triggerOf(details.event?.target, triggers)
      : undefined;
    notify?.(next, details);
    if (details.canceled) return false;
    setOwnOpen(next);
    if (next && details.trigger) setOwnId(details.trigger.id || null);
    return true;
  };
  const latest = React.useRef({ open, activeId, onOpenChange });
  React.useInsertionEffect(() => {
    latest.current = { open, activeId, onOpenChange };
  });

  const value = React.useMemo<PopupTriggerContextValue>(() => {
    // Another trigger takes the open popup: the app hears it as an open, with that trigger.
    const takeOver = (trigger: HTMLElement, event: Event, reason: string) => {
      const options = () => ({ onOpenChange: latest.current.onOpenChange });
      if (!dispatch({ options }, "onOpenChange", true, { reason, event, trigger }))
        setOwnId(trigger.id);
    };
    return {
      activeId,
      open,
      triggers,
      takeOver,
      press(trigger, event) {
        const now = latest.current;
        if (!now.open || now.activeId === null) return false;
        if (now.activeId === trigger.id) api.close({ reason: "trigger-press", event } as never);
        else takeOver(trigger, event, "trigger-press");
        return true;
      },
    };
  }, [activeId, api, open, triggers]);

  // A popup opened for a trigger nobody pressed shows that trigger's payload.
  React.useEffect(() => {
    if (!open || activeId === null || !triggers.has(activeId)) return;
    const payload = triggers.get(activeId);
    if (api.getPayload?.() !== payload) void api.open({ payload } as never);
  }, [open, activeId, triggers, api]);

  return {
    value,
    change,
    // A root without a controller can wait for its first press to set itself up.
    controller: controller ?? (named || actionsRef ? ownController : undefined),
  };
}

export function usePopupActions(controller: object, ref: React.Ref<PopupActions> | undefined) {
  React.useImperativeHandle(ref, () => ({ close: () => void (controller as Controller).close() }), [
    controller,
  ]);
}

function triggerOf(target: EventTarget | null | undefined, triggers: Map<string, unknown>) {
  if (!(target instanceof Element)) return undefined;
  for (let node: Element | null = target; node; node = node.parentElement)
    if (triggers.has(node.id)) return node as HTMLElement;
  return target.closest<HTMLElement>("[data-slot$=-trigger]") ?? undefined;
}

/**
 * A trigger's side of the association. `associated` is whether the app names the popup's trigger,
 * so this trigger's open state comes from there; `press` answers a press on the open popup.
 */
export function usePopupTriggerPart({ id, payload }: TriggerPart) {
  const context = React.useContext(PopupTriggerContext);
  const triggers = context?.triggers;
  React.useEffect(() => {
    if (!triggers || !id) return;
    triggers.set(id, payload);
    return () => void triggers.delete(id);
  }, [triggers, id, payload]);
  const associated = (context?.activeId !== null && context?.activeId !== undefined) && (id !== null && id !== undefined);
  const expanded = associated && context.open && context.activeId === id;
  return {
    render: (render: unknown) =>
      associated
        ? rewriteAttrs<{ open?: boolean }>(
            "button",
            ({ "data-open": _open, "data-closed": _closed, ...attrs }) => ({
              ...attrs,
              ...("aria-haspopup" in attrs && { "aria-expanded": String(expanded) }),
              ...(expanded ? { "data-open": "" } : { "data-closed": "" }),
            }),
            render,
            { open: expanded },
          )
        : render,
    /** Answers a press itself when the app names the trigger; UI SDK answers the rest. */
    press: (event: React.SyntheticEvent<HTMLElement>) => {
      if (!id || event.defaultPrevented) return;
      if (context?.press(event.currentTarget, event.nativeEvent)) event.preventDefault();
    },
    /** A hover or focus that reaches another trigger while the popup is open. */
    reach: (
      event: React.SyntheticEvent<HTMLElement>,
      reason: "trigger-hover" | "trigger-focus",
    ) => {
      if (associated && context.open && context.activeId !== id)
        context.takeOver(event.currentTarget, event.nativeEvent, reason);
    },
  };
}

export type NativeButtonOption = {
  /**
   * Set to `false` when `render` gives an element that is not a `<button>`: the part then takes
   * focus, answers Enter and Space, and reports its disabled state like a button. Default: true.
   */
  nativeButton?: boolean;
};

const byId = (id: string) => `[id="${id.replace(/["\\]/g, "\\$&")}"]`;

/** Where a popup's content opens and returns focus, when the app names its trigger. */
export function usePopupContentTrigger() {
  const id = React.useContext(PopupTriggerContext)?.activeId;
  return (id === null || id === undefined)
    ? {}
    : { anchor: byId(id), finalFocus: () => document.getElementById(id) ?? undefined };
}

/**
 * Props for a part whose `render` is not a `<button>` (`nativeButton={false}`): the keyboard and
 * the states a native button has on its own. `keys` adds Enter and Space where UI SDK leaves them
 * to the element.
 */
export function nonNativeButton<
  Props extends {
    render?: unknown;
    disabled?: boolean;
    onClick?: React.MouseEventHandler<never>;
    onKeyDown?: React.KeyboardEventHandler<never>;
  },
>(props: Props, keys = false): Props {
  const onKeyDown = props.onKeyDown as React.KeyboardEventHandler | undefined;
  return {
    ...props,
    ...(props.disabled && { onClick: (event: React.MouseEvent) => event.preventDefault() }),
    // Space acts on the way down, as on UI SDK's triggers: the key that opened a popup is still
    // held when focus lands on its Close part, and its release must not press that.
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      onKeyDown?.(event);
      const element = event.currentTarget;
      if (!keys || (event.key !== "Enter" && event.key !== " ")) return;
      if (event.defaultPrevented || event.target !== element || element.matches("a[href]")) return;
      event.preventDefault();
      if (!event.repeat) element.click();
    },
    render: rewriteAttrs<object>(
      "div",
      ({ type: _type, disabled, ...attrs }) => ({
        role: "button",
        ...attrs,
        tabIndex: disabled === undefined || disabled === false ? 0 : -1,
        "aria-disabled": props.disabled || undefined,
      }),
      props.render,
    ),
  } as Props;
}
