"use client";

import * as React from "react";
import type { Anchor } from "@ui-sdk/core";
import * as MenuPrimitive from "@ui-sdk/react/menu";
import { Menubar as MenubarPrimitive } from "@ui-sdk/react/menubar";

import { AppIcon } from "@/the-kit/components/theme/icon-library";
import {
  floatingAnimatedPanelClass,
  floatingPopupClass,
  floatingScrollClass,
  nativePopoverResetClass,
  floatingDestructiveItemClass,
  floatingLabelClass,
  floatingMenuItemClass,
  floatingSelectableItemClass,
  floatingSeparatorClass,
  floatingSubTriggerClass,
  type FloatingSeparatorOption,
} from "@/the-kit/components/ui/floating-styles";
import {
  customCollisionClass,
  PopupAnchorContext,
  useCustomCollisionPlacement,
  type CollisionAvoidance,
} from "@/the-kit/components/ui/popup-placement";
import type { AnimationEngine } from "@/the-kit/lib/animation";
import { anchoredEntryPose, useMergedRef, usePopupEntry } from "@/the-kit/lib/animation/popup-entry";
import {
  StaticPopupAnchor,
  StaticPopupFrame,
  staticClass,
  useInStaticPopup,
  useStaticTrigger,
  useStaticFrame,
} from "@/the-kit/components/ui/static-popup";
import {
  PopupTriggerContext,
  rewriteAttrs,
  usePopupActions,
  usePopupContentTrigger,
  usePopupTriggerPart,
  usePopupTriggers,
  type PopupActions,
  type PopupTriggerDetails,
  type PopupTriggerOptions,
} from "@/the-kit/lib/popup-trigger";
import { usePortalContainer } from "@/the-kit/lib/portal-container";
import { Kbd } from "@/the-kit/components/ui/kbd";
import { cn } from "@/the-kit/lib/custom-ui-utils";
import type { MotionPreference } from "@/the-kit/lib/animation/motion";
import { withMotionStyle } from "@/the-kit/lib/animation/motion-style";

type MenuKind = "dropdown" | "context" | "bar";

/** Which UI SDK trigger owns the menu, so the trigger and positioner can follow it. */
const MenuKindContext = React.createContext<MenuKind>("dropdown");
const MenuBarContext = React.createContext(false);
type MenuHighlightDetails = {
  reason: "pointer" | "keyboard" | "none";
  event?: Event;
  label: string | undefined;
};
type MenuBehavior = {
  disabled: boolean;
  highlightItemOnHover: boolean;
  orientation: "horizontal" | "vertical";
  onItemHighlighted?: (item: HTMLElement | undefined, details: MenuHighlightDetails) => void;
};
const MenuBehaviorContext = React.createContext<MenuBehavior>({
  disabled: false,
  highlightItemOnHover: true,
  orientation: "vertical",
});
/** A menu's own engine and motion, which its submenus take unless they set theirs. */
const MenuMotionContext = React.createContext<{
  animationEngine?: AnimationEngine;
  motion?: MotionPreference;
}>({});
const MenuControllerContext = React.createContext<MenuPrimitive.MenuController | null>(null);

type MenuHoverOptions = { openOnHover: boolean; delay?: number; closeDelay?: number };
type MenuHover = {
  config: (options: MenuHoverOptions) => void;
  enter: (
    event: React.PointerEvent<HTMLElement>,
    options: MenuHoverOptions,
    payload?: unknown,
  ) => void;
  leave: (event: React.PointerEvent<HTMLElement>) => void;
  contentEnter: () => void;
  content: React.RefObject<HTMLElement | null>;
  /** `<MenuSub delay>`: its trigger's hover delay, unless the trigger has its own. */
  delay?: number;
};
const MenuHoverContext = React.createContext<MenuHover | null>(null);

function useMenuHover(api: MenuPrimitive.MenuController, submenu: boolean, nativeHover = submenu) {
  const config = React.useRef<MenuHoverOptions>({ openOnHover: submenu });
  const content = React.useRef<HTMLElement | null>(null);
  const trigger = React.useRef<HTMLElement | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const closeTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const openDue = React.useRef<number | null>(null);
  const closeDue = React.useRef<number | null>(null);
  const hovered = React.useRef(false);
  const [hoverMode, setHoverMode] = React.useState(false);
  const [delay, setDelay] = React.useState<number | undefined>(undefined);
  const frame = React.useRef(0);
  const contentEnter = () => {
    clearTimeout(closeTimer.current);
    closeDue.current = null;
  };
  React.useEffect(
    () => () => {
      clearTimeout(timer.current);
      clearTimeout(closeTimer.current);
      cancelAnimationFrame(frame.current);
    },
    [],
  );
  const configure = (options: MenuHoverOptions) => {
    config.current = options;
    setDelay(options.delay);
  };
  const enter = (
    event: React.PointerEvent<HTMLElement>,
    options: MenuHoverOptions,
    payload?: unknown,
  ) => {
    configure(options);
    if (event.pointerType === "touch" || !options.openOnHover) return;
    trigger.current = event.currentTarget;
    contentEnter();
    clearTimeout(timer.current);
    cancelAnimationFrame(frame.current);
    if (api.isOpen() || (submenu && options.delay === undefined)) return;
    const wait = options.delay ?? 100;
    openDue.current = performance.now() + wait;
    const anchor = event.currentTarget;
    const nativeEvent = event.nativeEvent;
    timer.current = setTimeout(() => {
      if (openDue.current === null || !anchor.isConnected || api.isOpen()) return;
      if (!submenu) setHoverMode(true);
      frame.current = requestAnimationFrame(() => {
        if (openDue.current === null) return;
        openDue.current = performance.now();
        void api.open({ reason: "trigger-hover", event: nativeEvent, anchor, payload });
      });
    }, wait);
  };
  const leave = (event: React.PointerEvent<HTMLElement>) => {
    clearTimeout(timer.current);
    cancelAnimationFrame(frame.current);
    openDue.current = null;
    const target = event.relatedTarget;
    if (
      target instanceof Node &&
      (trigger.current?.contains(target) || content.current?.contains(target))
    )
      return;
    if (!hovered.current) {
      setHoverMode(false);
      return;
    }
    if (
      nativeHover &&
      config.current.closeDelay === undefined &&
      (submenu || !config.current.openOnHover)
    )
      return;
    const wait = Math.max(0, config.current.closeDelay ?? 80);
    closeDue.current = performance.now() + wait;
    clearTimeout(closeTimer.current);
    const nativeEvent = event.nativeEvent;
    closeTimer.current = setTimeout(() => {
      closeDue.current = performance.now();
      api.close({ reason: "trigger-hover", event: nativeEvent });
    }, wait);
  };
  const change = (
    next: boolean,
    details: Parameters<NonNullable<MenuPrimitive.MenuOptions["onOpenChange"]>>[1],
  ) => {
    if (details.reason === "trigger-hover") {
      const due = (next ? openDue : closeDue).current;
      if (
        (next && !config.current.openOnHover && !(nativeHover && !submenu)) ||
        (due !== null && performance.now() < due - 1)
      ) {
        details.cancel();
        return false;
      }
    }
    if (next) {
      hovered.current = details.reason === "trigger-hover";
      clearTimeout(timer.current);
      cancelAnimationFrame(frame.current);
    } else {
      hovered.current = false;
      setHoverMode(false);
      contentEnter();
    }
    return true;
  };
  return {
    context: { config: configure, enter, leave, contentEnter, content },
    change,
    hoverMode,
    delay,
  };
}

const sendKey = (target: HTMLElement, key: string) =>
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, composed: true }),
  );

function useMenuContentBehavior() {
  const behavior = React.useContext(MenuBehaviorContext);
  const latest = React.useRef(behavior);
  React.useInsertionEffect(() => {
    latest.current = behavior;
  });
  const eventRef = React.useRef<{ event: Event; at: number } | null>(null);
  const redirected = React.useRef(false);
  const typing = React.useRef({ text: "", at: 0 });
  const observesHighlight = Boolean(behavior.onItemHighlighted);
  const ref = React.useCallback(
    (node: HTMLElement | null) => {
      if (!node || !observesHighlight) return;
      let previous: HTMLElement | undefined;
      const sync = () => {
        const item = node.hasAttribute("data-open")
          ? [...node.querySelectorAll<HTMLElement>("[data-highlighted]")].find(
              (el) => el.closest("[data-slot=menu-content]") === node,
            )
          : undefined;
        if (item === previous) return;
        previous = item;
        const recorded = eventRef.current;
        const event =
          recorded && performance.now() - recorded.at < 100 ? recorded.event : undefined;
        const reason =
          event instanceof KeyboardEvent
            ? "keyboard"
            : event instanceof MouseEvent
              ? "pointer"
              : "none";
        latest.current.onItemHighlighted?.(item, {
          reason,
          event,
          label: item?.dataset.menuItemLabel ?? item?.textContent?.trim(),
        });
      };
      const observer = new MutationObserver(sync);
      observer.observe(node, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["data-highlighted", "data-open", "data-closed"],
      });
      sync();
      return () => observer.disconnect();
    },
    [observesHighlight],
  );
  const pointer = (event: React.PointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("[data-slot=menu-content]") !== event.currentTarget)
      return;
    eventRef.current = { event: event.nativeEvent, at: performance.now() };
    if (!behavior.highlightItemOnHover) event.stopPropagation();
  };
  const key = (event: React.KeyboardEvent<HTMLElement>) => {
    if (
      redirected.current ||
      (event.target as HTMLElement).closest("[data-slot=menu-content]") !== event.currentTarget
    )
      return;
    eventRef.current = { event: event.nativeEvent, at: performance.now() };
    const node = event.currentTarget;
    const target = event.target as HTMLElement;
    if (
      !event.defaultPrevented &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      event.key.length === 1 &&
      event.key !== " " &&
      !target.closest("input,textarea,[contenteditable=true]") &&
      node.querySelector("[data-name=menu-sub-trigger][data-menu-item-label]")
    ) {
      const rows = [
        ...node.querySelectorAll<HTMLElement>(
          "[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio]",
        ),
      ].filter(
        (row) =>
          row.closest("[data-slot=menu-content]") === node &&
          row.getAttribute("aria-disabled") !== "true" &&
          !row.hasAttribute("data-disabled"),
      );
      const now = performance.now();
      const letter = event.key.toLocaleLowerCase();
      const text = (now - typing.current.at < 500 ? typing.current.text : "") + letter;
      typing.current = { text, at: now };
      const repeated =
        text.length % letter.length === 0 && text === letter.repeat(text.length / letter.length);
      const prefix = repeated ? letter : text;
      const active = rows.findIndex(
        (row) => row.hasAttribute("data-highlighted") || row === node.ownerDocument.activeElement,
      );
      const start = repeated ? active + 1 : Math.max(0, active);
      const ordered = [...rows.slice(start), ...rows.slice(0, start)];
      const match = ordered.find((row) =>
        (row.dataset.menuItemLabel ?? row.textContent ?? "")
          .trim()
          .toLocaleLowerCase()
          .startsWith(prefix),
      );
      event.preventDefault();
      event.stopPropagation();
      if (match) {
        const desired = rows.indexOf(match);
        const distance = desired - Math.max(0, active);
        redirected.current = true;
        try {
          if (active < 0) sendKey(target, "Home");
          for (let step = 0; step < Math.abs(distance); step++)
            sendKey(target, distance > 0 ? "ArrowDown" : "ArrowUp");
        } finally {
          redirected.current = false;
        }
      }
      return;
    }
    if (
      behavior.orientation !== "horizontal" ||
      event.defaultPrevented ||
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
    )
      return;
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const onSubTrigger = target.closest("[data-name=menu-sub-trigger]") !== null;
    const mapped =
      event.key === "ArrowLeft"
        ? rtl
          ? "ArrowDown"
          : "ArrowUp"
        : event.key === "ArrowRight"
          ? rtl
            ? "ArrowUp"
            : "ArrowDown"
          : event.key === "ArrowDown" && onSubTrigger
            ? rtl
              ? "ArrowLeft"
              : "ArrowRight"
            : null;
    event.preventDefault();
    event.stopPropagation();
    if (mapped) {
      redirected.current = true;
      try {
        sendKey(target, mapped);
      } finally {
        redirected.current = false;
      }
    }
  };
  return { ...behavior, ref, pointer, key };
}
type InteractionType = "mouse" | "touch" | "pen" | "keyboard" | "";
type MenuInitialFocus =
  | boolean
  | HTMLElement
  | React.RefObject<HTMLElement | null>
  | ((openType: InteractionType) => void | boolean | HTMLElement | null);
const MenuFocusContext = React.createContext<React.RefObject<{
  interaction: InteractionType;
  previous: Element | null;
}> | null>(null);

type MenuSDKProps = React.ComponentProps<typeof MenuPrimitive.Menu>;
type MenuOpenChangeDetails = Parameters<NonNullable<MenuSDKProps["onOpenChange"]>>[1];
type MenuProps = Omit<MenuSDKProps, "onOpenChange"> &
  PopupTriggerOptions & {
    /** Runs when the menu wants to open or close; `details.trigger` is the trigger used. */
    onOpenChange?: (open: boolean, details: MenuOpenChangeDetails & PopupTriggerDetails) => void;
    /**
     * Opens on right-click or long press inside `MenuTrigger`, at the pointer, instead of on a
     * press of the trigger.
     */
    context?: boolean;
    disabled?: boolean;
    highlightItemOnHover?: boolean;
    orientation?: MenuBehavior["orientation"];
    onItemHighlighted?: MenuBehavior["onItemHighlighted"];
    /**
     * Shows the open menu as an inert static first frame in the pre-rendered page, under its
     * trigger, while the root itself stays closed (`static-popup.tsx`; not for `context`, which
     * opens at the pointer). Set it while the page hydrates, then open the root with the content's
     * `motion={false}`: the live menu replaces the frame with no entry.
     */
    staticFrame?: boolean;
  };

/**
 * One menu for every trigger: a button (default), a right-click area (`context`), or an
 * application bar (wrap several menus in `MenuBar`). The parts below are shared.
 */
function Menu({
  context = false,
  staticFrame = false,
  container,
  modal,
  onOpenChange,
  disabled = false,
  highlightItemOnHover = true,
  orientation = "vertical",
  onItemHighlighted,
  controller,
  actionsRef,
  triggerId,
  defaultTriggerId,
  ...props
}: MenuProps) {
  const scopedContainer = usePortalContainer();
  const localController = React.useMemo(() => MenuPrimitive.createMenuController(), []);
  const api = controller ?? localController;
  const triggers = usePopupTriggers<MenuOpenChangeDetails, typeof api>(() => api, {
    controller: api,
    open: props.open,
    defaultOpen: props.defaultOpen,
    actionsRef,
    triggerId,
    defaultTriggerId,
    onOpenChange,
  });
  const inBar = React.useContext(MenuBarContext);
  const hover = useMenuHover(api, false, inBar);
  const popupAnchor = React.useRef<Anchor | null>(null);
  const focus = React.useRef<{ interaction: InteractionType; previous: Element | null }>({
    interaction: "",
    previous: null,
  });
  const kind: MenuKind = context ? "context" : inBar ? "bar" : "dropdown";
  const behavior = React.useMemo(
    () => ({ disabled, highlightItemOnHover, orientation, onItemHighlighted }),
    [disabled, highlightItemOnHover, orientation, onItemHighlighted],
  );
  return (
    <MenuKindContext.Provider value={kind}>
      <MenuBehaviorContext.Provider value={behavior}>
        <MenuControllerContext.Provider value={api}>
          <MenuHoverContext.Provider value={hover.context}>
            <PopupAnchorContext.Provider value={popupAnchor}>
              <MenuFocusContext.Provider value={focus}>
                <StaticPopupAnchor active={staticFrame && kind !== "context"}>
                  <PopupTriggerContext.Provider value={triggers.value}>
                    <MenuPrimitive.Menu
                      container={container ?? scopedContainer}
                      controller={api}
                      modal={
                        hover.hoverMode ? false : (modal ?? (kind === "bar" ? undefined : true))
                      }
                      onOpenChange={(next, details) => {
                        if (next && disabled) {
                          details.cancel();
                          return;
                        }
                        if (!hover.change(next, details)) return;
                        if (next) {
                          const event = details.event;
                          const interaction =
                            event instanceof KeyboardEvent
                              ? "keyboard"
                              : event instanceof PointerEvent
                                ? ["mouse", "pen", "touch"].includes(event.pointerType)
                                  ? (event.pointerType as InteractionType)
                                  : ""
                                : event instanceof MouseEvent
                                  ? "mouse"
                                  : "";
                          focus.current = {
                            interaction,
                            previous:
                              typeof document === "undefined" ? null : document.activeElement,
                          };
                        }
                        triggers.change(next, details);
                      }}
                      {...props}
                    />
                  </PopupTriggerContext.Provider>
                </StaticPopupAnchor>
              </MenuFocusContext.Provider>
            </PopupAnchorContext.Provider>
          </MenuHoverContext.Provider>
        </MenuControllerContext.Provider>
      </MenuBehaviorContext.Provider>
    </MenuKindContext.Provider>
  );
}

/** The value of the radio group a static first frame renders (its items' checked state). */
const StaticRadioValueContext = React.createContext<unknown>(undefined);

/** A horizontal application bar of menus; arrow keys move between them. */
function MenuBar({ className, ...props }: React.ComponentProps<typeof MenubarPrimitive>) {
  return (
    <MenuBarContext.Provider value>
      <MenubarPrimitive
        data-name="menu-bar"
        className={cn(
          "flex flex-wrap items-center gap-1 rounded-lg border border-hardware-edge surface-card p-1 text-card-foreground",
          className,
        )}
        {...props}
      />
    </MenuBarContext.Provider>
  );
}

function MenuTrigger({
  className,
  style,
  ref,
  onContextMenu,
  onPointerDown,
  onPointerEnter,
  onPointerLeave,
  onPointerOverCapture,
  openOnHover = false,
  delay,
  closeDelay,
  render,
  onClick,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuTrigger> & {
  className?: string;
  openOnHover?: boolean;
  delay?: number;
  closeDelay?: number;
}) {
  const kind = React.useContext(MenuKindContext);
  const hover = React.useContext(MenuHoverContext);
  const hoverOptions = { openOnHover, delay, closeDelay };
  const trigger = usePopupTriggerPart(props);
  const disabled = React.useContext(MenuBehaviorContext).disabled || props.disabled;
  const staticTrigger = useStaticTrigger(style);
  const anchor = React.useContext(PopupAnchorContext);
  const setAnchor = React.useCallback(
    (node: HTMLElement | null) => {
      if (anchor) anchor.current = node;
      return () => {
        if (anchor?.current === node) anchor.current = null;
      };
    },
    [anchor],
  );
  const anchorRef = useMergedRef(setAnchor, ref);
  if (kind === "context") {
    return (
      <MenuPrimitive.MenuContextTrigger
        ref={anchorRef as React.Ref<HTMLDivElement>}
        onContextMenu={(event) => {
          if (anchor) anchor.current = { x: event.clientX, y: event.clientY };
          (onContextMenu as React.MouseEventHandler<HTMLDivElement> | undefined)?.(event);
        }}
        onPointerDown={(event) => {
          if (anchor && event.pointerType === "touch")
            anchor.current = { x: event.clientX, y: event.clientY };
          (onPointerDown as React.PointerEventHandler<HTMLDivElement> | undefined)?.(event);
        }}
        className={className}
        style={style as React.CSSProperties}
        render={render as never}
        onClick={onClick as never}
        {...(props as React.ComponentProps<typeof MenuPrimitive.MenuContextTrigger>)}
        disabled={disabled}
      />
    );
  }
  return (
    <MenuPrimitive.MenuTrigger
      ref={anchorRef}
      onContextMenu={onContextMenu}
      onPointerDown={onPointerDown}
      onPointerOverCapture={(event) => {
        hover?.config(hoverOptions);
        onPointerOverCapture?.(event);
      }}
      onPointerEnter={(event) => {
        if (!disabled) hover?.enter(event, hoverOptions, props.payload);
        if (openOnHover && event.pointerType !== "touch") trigger.reach(event, "trigger-hover");
        onPointerEnter?.(event);
      }}
      onPointerLeave={(event) => {
        hover?.leave(event);
        onPointerLeave?.(event);
      }}
      {...staticTrigger}
      className={cn(
        kind === "bar" &&
          "flex h-7 items-center rounded-md px-2 text-ui font-medium transition-[background-color,color] duration-(--motion-duration-fast) ease-(--motion-ease-out) outline-none select-none hover:bg-foreground/6 focus-visible:outline-(length:--focus-ring-width) focus-visible:outline-offset-(--focus-ring-offset) focus-visible:outline-focus-ring focus-visible:outline-solid data-highlighted:bg-foreground/8 data-open:bg-foreground/10",
        className,
      )}
      render={trigger.render(render) as typeof render}
      onClick={(event) => {
        onClick?.(event);
        trigger.press(event);
      }}
      {...props}
      disabled={disabled}
    />
  );
}

/** Inside the viewport: with text spacing on a phone the items wrap instead of running past the edge. */
const MENU_PANEL_CLASS = `${floatingPopupClass} ${floatingAnimatedPanelClass} ${floatingScrollClass} p-1`;

/** The app's handler, then the menu's. */
const both =
  <E,>(own: ((event: E) => void) | undefined, menu: (event: E) => void) =>
  (event: E) => {
    own?.(event);
    menu(event);
  };

/** What a menu's panel and a submenu's answer to. */
const menuPanelEvents = (
  props: React.ComponentProps<typeof MenuPrimitive.MenuContent>,
  behavior: ReturnType<typeof useMenuContentBehavior>,
  hover: MenuHover | null,
): React.ComponentProps<typeof MenuPrimitive.MenuContent> => ({
  "aria-orientation": behavior.orientation,
  onPointerMoveCapture: both(props.onPointerMoveCapture, behavior.pointer),
  onPointerOverCapture: both(props.onPointerOverCapture, behavior.pointer),
  onKeyDownCapture: both(props.onKeyDownCapture, behavior.key),
  onPointerEnter: both(props.onPointerEnter, () => hover?.contentEnter()),
  onPointerLeave: both(props.onPointerLeave, (event) => hover?.leave(event)),
});

type MenuContentProps = React.ComponentProps<typeof MenuPrimitive.MenuContent> & {
  /**
   * Element to focus when the menu opens. Pass `false` to keep focus where it is, for example
   * when the menu renders open on page load.
   */
  initialFocus?: MenuInitialFocus;
  collisionAvoidance?: CollisionAvoidance;
  /** Runs the entry through this engine. Uses the active global engine when omitted. */
  animationEngine?: AnimationEngine;
  /** This instance's motion: a preset name, a partial config, or `false` for none. */
  motion?: MotionPreference;
};

function MenuContent({
  className,
  side,
  align,
  sideOffset,
  alignOffset,
  anchor: anchorProp,
  finalFocus,
  initialFocus,
  collisionAvoidance,
  animationEngine,
  motion,
  ref,
  ...props
}: MenuContentProps) {
  const kind = React.useContext(MenuKindContext);
  const trigger = usePopupContentTrigger();
  const anchor = anchorProp ?? trigger.anchor;
  const menuBehavior = useMenuContentBehavior();
  const hover = React.useContext(MenuHoverContext);
  const hoverContent = hover?.content;
  const placement = {
    side: side ?? "bottom",
    align: align ?? (kind === "dropdown" ? "center" : "start"),
    sideOffset: sideOffset ?? (kind === "context" ? 2 : 6),
    alignOffset: alignOffset ?? (kind === "bar" ? -4 : 0),
  } as const;

  const placementRef = useCustomCollisionPlacement({
    ...placement,
    anchor,
    collisionPadding: props.collisionPadding,
    collisionAvoidance,
  });
  const own = { animationEngine, motion };
  const entry = usePopupEntry({ from: anchoredEntryPose, ...own });
  const focusContext = React.useContext(MenuFocusContext);
  const focusOnOpen = React.useCallback(
    (node: HTMLDivElement | null) => {
      if (!node || initialFocus === undefined || initialFocus === true) return;
      let frame = 0;
      let open = false;
      const sync = () => {
        const nowOpen = node.hasAttribute("data-open");
        if (!nowOpen) {
          open = false;
          cancelAnimationFrame(frame);
          return;
        }
        if (open) return;
        open = true;
        const previous = focusContext?.current.previous ?? node.ownerDocument.activeElement;
        frame = requestAnimationFrame(() => {
          const target =
            typeof initialFocus === "function"
              ? initialFocus(focusContext?.current.interaction ?? "")
              : typeof initialFocus === "object" && "current" in initialFocus
                ? initialFocus.current
                : initialFocus;
          if (target instanceof HTMLElement) target.focus({ preventScroll: true });
          else if (
            (target === false || target === undefined) &&
            node.contains(node.ownerDocument.activeElement)
          ) {
            if (previous instanceof HTMLElement && previous !== node.ownerDocument.body)
              previous.focus({ preventScroll: true });
            else (node.ownerDocument.activeElement as HTMLElement | null)?.blur();
          }
        });
      };
      const observer = new MutationObserver(sync);
      observer.observe(node, { attributes: true, attributeFilter: ["data-open", "data-closed"] });
      sync();
      return () => {
        observer.disconnect();
        cancelAnimationFrame(frame);
      };
    },
    [focusContext, initialFocus],
  );
  const entryRef = entry.ref;
  const ownRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      if (hoverContent) hoverContent.current = node;
      const stopBehavior = menuBehavior.ref(node);
      const stopPlacement = placementRef(node);
      const stopEntry = entryRef(node);
      const stopFocus = focusOnOpen(node);
      return () => {
        stopEntry?.();
        stopFocus?.();
        stopPlacement?.();
        stopBehavior?.();
        if (hoverContent?.current === node) hoverContent.current = null;
      };
    },
    [entryRef, focusOnOpen, placementRef, menuBehavior.ref, hoverContent],
  );
  const setRef = useMergedRef(ownRef, ref);

  if (useStaticFrame()) {
    return (
      <StaticPopupFrame
        side={placement.side}
        align={placement.align}
        sideOffset={typeof placement.sideOffset === "number" ? placement.sideOffset : 0}
        alignOffset={typeof placement.alignOffset === "number" ? placement.alignOffset : 0}
      >
        <div
          data-slot="menu-content"
          data-kind={kind}
          data-side={placement.side}
          data-align={placement.align}
          data-open=""
          data-entry="instant"
          className={cn(MENU_PANEL_CLASS, "min-w-48", staticClass(className))}
        >
          {props.children as React.ReactNode}
        </div>
      </StaticPopupFrame>
    );
  }

  return (
    <MenuMotionContext.Provider value={own}>
      <MenuPrimitive.MenuContent
        {...placement}
        anchor={anchor}
        finalFocus={finalFocus ?? trigger.finalFocus}
        ref={setRef}
        data-kind={kind}
        data-animation-engine={entry.engine}
        data-entry={entry.mode}
        className={cn(
          nativePopoverResetClass,
          MENU_PANEL_CLASS,
          "min-w-48",
          collisionAvoidance && customCollisionClass,
          className,
        )}
        {...props}
        {...menuPanelEvents(props, menuBehavior, hover)}
        style={withMotionStyle(entry.motionStyle, props.style)}
      />
    </MenuMotionContext.Provider>
  );
}

/** Inside a group, a `MenuLabel` gives the group its name. */
const MenuGroupContext = React.createContext(false);

function MenuGroup(props: React.ComponentProps<typeof MenuPrimitive.MenuGroup>) {
  if (useInStaticPopup()) {
    return (
      <div data-slot="menu-group" className={staticClass(props.className)}>
        {props.children as React.ReactNode}
      </div>
    );
  }
  return (
    <MenuGroupContext.Provider value>
      <MenuPrimitive.MenuGroup {...props} />
    </MenuGroupContext.Provider>
  );
}

/**
 * A section label: a sentence-case caption (`floatingLabelClass`). Inside `MenuGroup` or
 * `MenuRadioGroup` a screen reader reads it as the group's name; alone it is text over the rows.
 */
function MenuLabel({
  className,
  inset,
  ...props
}: React.ComponentProps<"div"> & { inset?: boolean }) {
  const Part = React.useContext(MenuGroupContext) ? MenuPrimitive.MenuGroupLabel : "div";
  return (
    <Part
      data-slot="menu-label"
      data-name="menu-label"
      data-inset={inset || undefined}
      className={cn(floatingLabelClass, className)}
      {...props}
    />
  );
}

/** A pressed row takes its veil at the press speed, not the hover one. */
const PRESS_CLASS = "active:duration-(--motion-press-duration)";

function MenuItem({
  className,
  inset,
  variant = "default",
  shortcut,
  children,
  ...props
}: Omit<React.ComponentProps<typeof MenuPrimitive.MenuItem>, "shortcut" | "children"> & {
  children?: React.ReactNode;
  inset?: boolean;
  variant?: "default" | "destructive";
  /** A key hint, shown in mono at the end of the row. */
  shortcut?: React.ReactNode;
}) {
  if (useInStaticPopup()) {
    return (
      <div
        data-slot="menu-item"
        data-inset={inset || undefined}
        data-variant={variant}
        data-disabled={props.disabled ? "" : undefined}
        className={cn(floatingMenuItemClass, floatingDestructiveItemClass, staticClass(className))}
      >
        {children as React.ReactNode}
        {shortcut ? <MenuShortcut>{shortcut}</MenuShortcut> : null}
      </div>
    );
  }
  return (
    <MenuPrimitive.MenuItem
      data-menu-item-label={props.label}
      data-inset={inset || undefined}
      data-variant={variant}
      className={cn(floatingMenuItemClass, floatingDestructiveItemClass, PRESS_CLASS, className)}
      {...props}
    >
      {children}
      {shortcut ? <MenuShortcut>{shortcut}</MenuShortcut> : null}
    </MenuPrimitive.MenuItem>
  );
}

/** A checked row's mark. In forced colors the row fills with Highlight, so the mark inks in its text. */
const INDICATOR_CLASS =
  "pointer-events-none absolute start-2 flex size-4 items-center justify-center";
const CHECK_CLASS = "size-3.5 text-signal forced-colors:text-[HighlightText]";
const DOT_CLASS =
  "size-1.5 rounded-full bg-signal shadow-[0_0_6px_var(--signal-glow)] forced-colors:bg-[HighlightText]!";

function MenuCheckboxItem({
  className,
  children,
  shortcut,
  ...props
}: Omit<React.ComponentProps<typeof MenuPrimitive.MenuCheckboxItem>, "children" | "value"> & {
  children?: React.ReactNode;
  shortcut?: React.ReactNode;
  value?: string;
}) {
  const id = React.useId();
  if (useInStaticPopup()) {
    const checked = props.checked ?? props.defaultChecked ?? false;
    return (
      <div
        data-slot="menu-checkbox-item"
        data-checked={checked ? "" : undefined}
        data-unchecked={checked ? undefined : ""}
        className={cn(floatingSelectableItemClass, staticClass(className))}
      >
        <span className={INDICATOR_CLASS}>
          {checked ? (
            <span data-checked="">
              <AppIcon name="check" className={CHECK_CLASS} />
            </span>
          ) : null}
        </span>
        {children as React.ReactNode}
        {shortcut ? <MenuShortcut>{shortcut}</MenuShortcut> : null}
      </div>
    );
  }
  return (
    <MenuPrimitive.MenuCheckboxItem
      data-menu-item-label={props.label}
      value={props.value ?? id}
      className={cn(floatingSelectableItemClass, PRESS_CLASS, className)}
      {...props}
    >
      <span className={INDICATOR_CLASS}>
        <MenuPrimitive.MenuItemIndicator>
          <AppIcon name="check" className={CHECK_CLASS} />
        </MenuPrimitive.MenuItemIndicator>
      </span>
      {children}
      {shortcut ? <MenuShortcut>{shortcut}</MenuShortcut> : null}
    </MenuPrimitive.MenuCheckboxItem>
  );
}

const MenuRadioDisabledContext = React.createContext(false);

function MenuRadioGroup({
  disabled = false,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuRadioGroup> & {
  /** Turns every item of the group off; the choice stays visible. */
  disabled?: boolean;
}) {
  const inStatic = useInStaticPopup();
  return (
    <MenuRadioDisabledContext.Provider value={disabled}>
      {inStatic ? (
        <StaticRadioValueContext.Provider value={props.value ?? props.defaultValue}>
          <div data-slot="menu-radio-group" className={staticClass(props.className)}>
            {props.children as React.ReactNode}
          </div>
        </StaticRadioValueContext.Provider>
      ) : (
        <MenuGroupContext.Provider value>
          <MenuPrimitive.MenuRadioGroup
            aria-disabled={disabled || undefined}
            data-disabled={disabled ? "" : undefined}
            {...props}
          />
        </MenuGroupContext.Provider>
      )}
    </MenuRadioDisabledContext.Provider>
  );
}

function MenuRadioItem({
  className,
  children,
  shortcut,
  disabled: disabledProp,
  ...props
}: Omit<React.ComponentProps<typeof MenuPrimitive.MenuRadioItem>, "children" | "shortcut"> & {
  children?: React.ReactNode;
  shortcut?: React.ReactNode;
}) {
  const groupDisabled = React.useContext(MenuRadioDisabledContext);
  const disabled = groupDisabled || disabledProp;
  const groupValue = React.useContext(StaticRadioValueContext);
  if (useInStaticPopup()) {
    const checked = groupValue !== undefined && groupValue === props.value;
    return (
      <div
        data-slot="menu-radio-item"
        data-checked={checked ? "" : undefined}
        data-unchecked={checked ? undefined : ""}
        data-disabled={disabled ? "" : undefined}
        className={cn(floatingSelectableItemClass, staticClass(className))}
      >
        <span className={INDICATOR_CLASS}>
          {checked ? <span data-checked="" className={DOT_CLASS} /> : null}
        </span>
        {children as React.ReactNode}
        {shortcut ? <MenuShortcut>{shortcut}</MenuShortcut> : null}
      </div>
    );
  }
  return (
    <MenuPrimitive.MenuRadioItem
      className={cn(floatingSelectableItemClass, PRESS_CLASS, className)}
      {...props}
      disabled={disabled}
    >
      <span className={INDICATOR_CLASS}>
        <MenuPrimitive.MenuItemIndicator className={DOT_CLASS} />
      </span>
      {children}
      {shortcut ? <MenuShortcut>{shortcut}</MenuShortcut> : null}
    </MenuPrimitive.MenuRadioItem>
  );
}

function MenuSeparator({
  className,
  orientation = "horizontal",
  render,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuSeparator> & FloatingSeparatorOption) {
  if (useInStaticPopup()) {
    return (
      <div
        data-slot="menu-separator"
        data-orientation={orientation}
        className={cn(floatingSeparatorClass(orientation), "bg-border/60", staticClass(className))}
      />
    );
  }
  return (
    <MenuPrimitive.MenuSeparator
      className={cn(floatingSeparatorClass(orientation), "bg-border/60", className)}
      data-orientation={orientation}
      render={rewriteAttrs(
        "div",
        (attrs) => ({ ...attrs, "aria-orientation": orientation }),
        render,
      )}
      {...props}
    />
  );
}

function MenuShortcut({ className, children, ...props }: React.ComponentProps<"span">) {
  return (
    <Kbd
      data-slot="menu-shortcut"
      size="sm"
      variant="outline"
      className={cn("ms-auto shrink-0 text-muted-foreground", className)}
      {...props}
    >
      {/* Keys read ⌘ ⇧ D in right to left too. */}
      <bdi dir="ltr" className="flex items-center gap-1">
        {children}
      </bdi>
    </Kbd>
  );
}

function MenuSub({
  closeParentOnEsc = false,
  orientation = "vertical",
  onItemHighlighted,
  highlightItemOnHover,
  disabled,
  onOpenChange,
  controller,
  delay,
  actionsRef,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuSub> & {
  /** `close()` closes the submenu from anywhere. */
  actionsRef?: React.Ref<PopupActions>;
  closeParentOnEsc?: boolean;
  orientation?: MenuBehavior["orientation"];
  onItemHighlighted?: MenuBehavior["onItemHighlighted"];
  highlightItemOnHover?: boolean;
  disabled?: boolean;
}) {
  const parent = React.useContext(MenuControllerContext);
  const localController = React.useMemo(() => MenuPrimitive.createMenuController(), []);
  const api = controller ?? localController;
  usePopupActions(api, actionsRef);
  const hover = useMenuHover(api, true);
  const inherited = React.useContext(MenuBehaviorContext);
  const off = disabled || inherited.disabled;
  const behavior = React.useMemo(
    () => ({
      disabled: off,
      highlightItemOnHover: highlightItemOnHover ?? inherited.highlightItemOnHover,
      orientation,
      onItemHighlighted,
    }),
    [off, highlightItemOnHover, inherited.highlightItemOnHover, orientation, onItemHighlighted],
  );
  if (useInStaticPopup()) return <>{props.children}</>;
  return (
    <MenuBehaviorContext.Provider value={behavior}>
      <MenuHoverContext.Provider value={{ ...hover.context, delay }}>
        <MenuPrimitive.MenuSub
          {...props}
          controller={api}
          delay={hover.delay ?? delay}
          onOpenChange={(next, details) => {
            if (next && off) {
              details.cancel();
              return;
            }
            if (!hover.change(next, details)) return;
            onOpenChange?.(next, details);
            if (!next && closeParentOnEsc && details.reason === "escape-key" && !details.canceled)
              queueMicrotask(() => parent?.close({ reason: "escape-key", event: details.event }));
          }}
        />
      </MenuHoverContext.Provider>
    </MenuBehaviorContext.Provider>
  );
}

/** Points the way the submenu opens, also in right to left. */
const SUB_CHEVRON_CLASS = "ms-auto size-3.5 in-[[dir=rtl]]:-scale-x-100";

function MenuSubTrigger({
  className,
  inset,
  children,
  label,
  openOnHover = true,
  delay,
  closeDelay,
  onPointerEnter,
  onPointerLeave,
  onPointerOverCapture,
  ...props
}: Omit<React.ComponentProps<typeof MenuPrimitive.MenuSubTrigger>, "children"> & {
  inset?: boolean;
  children?: React.ReactNode;
  label?: string;
  openOnHover?: boolean;
  delay?: number;
  closeDelay?: number;
}) {
  const hover = React.useContext(MenuHoverContext);
  const hoverOptions = { openOnHover, delay: delay ?? hover?.delay, closeDelay };
  const disabled = React.useContext(MenuBehaviorContext).disabled || props.disabled;
  if (useInStaticPopup()) {
    return (
      <div
        data-slot="menu-sub-trigger"
        data-inset={inset || undefined}
        className={cn(floatingSubTriggerClass, staticClass(className))}
      >
        {children as React.ReactNode}
        <AppIcon name="chevron-right" className={SUB_CHEVRON_CLASS} />
      </div>
    );
  }
  return (
    <MenuPrimitive.MenuSubTrigger
      data-name="menu-sub-trigger"
      data-menu-item-label={label}
      data-inset={inset || undefined}
      className={cn(floatingSubTriggerClass, className)}
      {...props}
      disabled={disabled}
      onPointerOverCapture={(event) => {
        hover?.config(hoverOptions);
        onPointerOverCapture?.(event);
      }}
      onPointerEnter={(event) => {
        if (!disabled) hover?.enter(event, hoverOptions);
        onPointerEnter?.(event);
      }}
      onPointerLeave={(event) => {
        hover?.leave(event);
        onPointerLeave?.(event);
      }}
    >
      {children}
      <AppIcon name="chevron-right" className={SUB_CHEVRON_CLASS} />
    </MenuPrimitive.MenuSubTrigger>
  );
}

function MenuSubContent({
  className,
  animationEngine,
  motion,
  ref,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuContent> & {
  animationEngine?: AnimationEngine;
  /** This instance's motion: a preset name, a partial config, or `false` for none. */
  motion?: MotionPreference;
}) {
  const menu = React.useContext(MenuMotionContext);
  const own = {
    animationEngine: animationEngine ?? menu.animationEngine,
    motion: motion ?? menu.motion,
  };
  const entry = usePopupEntry({ from: anchoredEntryPose, ...own });
  const behavior = useMenuContentBehavior();
  const hover = React.useContext(MenuHoverContext);
  const hoverContent = hover?.content;
  const entryRef = entry.ref;
  const ownRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      if (hoverContent) hoverContent.current = node;
      const stopEntry = entryRef(node);
      const stopBehavior = behavior.ref(node);
      return () => {
        stopEntry?.();
        stopBehavior?.();
        if (hoverContent?.current === node) hoverContent.current = null;
      };
    },
    [entryRef, behavior.ref, hoverContent],
  );
  const setRef = useMergedRef(ownRef, ref);
  // A submenu is closed in a static first frame.
  if (useInStaticPopup()) return null;
  return (
    <MenuMotionContext.Provider value={own}>
      <MenuGroupContext.Provider value={false}>
        <MenuPrimitive.MenuSubContent
          sideOffset={4}
          alignOffset={-4}
          ref={setRef}
          data-name="menu-sub-content"
          data-animation-engine={entry.engine}
          data-entry={entry.mode}
          className={cn(nativePopoverResetClass, MENU_PANEL_CLASS, "min-w-40", className)}
          {...props}
          {...menuPanelEvents(props, behavior, hover)}
          style={withMotionStyle(entry.motionStyle, props.style)}
        />
      </MenuGroupContext.Provider>
    </MenuMotionContext.Provider>
  );
}

export {
  Menu,
  MenuBar,
  MenuCheckboxItem,
  MenuContent,
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuShortcut,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
};
