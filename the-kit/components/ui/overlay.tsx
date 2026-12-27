import { phrase } from "@/locale/translate";
import * as React from "react";
import * as DialogPrimitive from "@ui-sdk/react/dialog";
import * as AlertPrimitive from "@ui-sdk/react/alert-dialog";
import { createPortal } from "react-dom";

import { AppIcon } from "@/the-kit/components/theme/icon-library";
import {
  nonNativeButton,
  PopupTriggerContext,
  usePopupContentTrigger,
  usePopupTriggerPart,
  usePopupTriggers,
  type NativeButtonOption,
  type PopupActions,
  type PopupTriggerDetails,
  type PopupTriggerOptions,
} from "@/the-kit/lib/popup-trigger";
import { usePortalContainer } from "@/the-kit/lib/portal-container";
import { cn } from "@/the-kit/lib/custom-ui-utils";
import { Button } from "@/the-kit/components/ui/button";
import { overlayCloseClass, panelTextClass } from "@/the-kit/components/ui/floating-styles";
import type { AnimationEngine } from "@/the-kit/lib/animation";
import { useMergedRef, usePopupEntry } from "@/the-kit/lib/animation/popup-entry";
import type { Motion, MotionPreference } from "@/the-kit/lib/animation/motion";
import { withMotionStyle } from "@/the-kit/lib/animation/motion-style";
import { markScrolled, modalScrimClass, useModalScrim } from "@/the-kit/lib/modal-panel";

export interface OverlayContentProps extends React.ComponentProps<
  typeof DialogPrimitive.DialogContent
> {
  /** Shows the corner close button. Default: true for a dialog, false for an alert dialog. */
  showCloseButton?: boolean;
  /** Keeps the content mounted while closed. */
  keepMounted?: boolean;
  /** Use container placement for an inline dialog in a positioned scene. */
  placement?: "viewport" | "container";
  /**
   * Dims what is behind the dialog. `false` adds no scrim: for a nonmodal dialog over a page that
   * stays in use, or beside an `OverlayBackdrop` of your own. Default: true.
   */
  backdrop?: boolean;
  /** Runs the dialog entry through this engine. Uses the active global engine when omitted. */
  animationEngine?: AnimationEngine;
  /** This instance's motion: a preset name, a partial config, or `false` for none. */
  motion?: MotionPreference;
}

/** Dialog entry: rise and grow by the motion preset, so Lively differs from Calm. */
const dialogEntryFrom = (_element: HTMLElement, timing: Motion) => ({
  opacity: 0,
  y: timing.config.enter.distance,
  scale: timing.config.enter.scale,
});

export type OverlayRole = "dialog" | "alertdialog";

type DialogSDKController = NonNullable<
  React.ComponentProps<typeof DialogPrimitive.Dialog>["controller"]
>;
type AlertSDKController = NonNullable<
  React.ComponentProps<typeof AlertPrimitive.AlertDialog>["controller"]
>;
type DialogController = DialogSDKController | AlertSDKController;
type SDKOpenChangeDetails = Parameters<
  NonNullable<React.ComponentProps<typeof DialogPrimitive.Dialog>["onOpenChange"]>
>[1];

/** What `actionsRef` exposes. */
export type OverlayActions = PopupActions & {
  /** Ends a close that `preventUnmountOnClose()` held: the content leaves the page. */
  unmount: () => void;
};

/** What `onOpenChange` receives: UI SDK's details, the pressed trigger, and the close hold. */
export type OverlayOpenChangeDetails = SDKOpenChangeDetails &
  PopupTriggerDetails & {
    /**
     * On a close, keeps the content on the page without its exit fade until
     * `actionsRef.current.unmount()`, so an animation of your own can play it out.
     */
    preventUnmountOnClose: () => void;
  };

type OverlayProps = Omit<
  React.ComponentProps<typeof DialogPrimitive.Dialog>,
  "controller" | "onOpenChange"
> &
  Omit<PopupTriggerOptions, "actionsRef"> & {
    controller?: DialogController;
    /** Runs when the dialog wants to open or close; `details.cancel()` stops it. */
    onOpenChange?: (open: boolean, details: OverlayOpenChangeDetails) => void;
    /** `close()` closes the dialog; `unmount()` ends a close held by `preventUnmountOnClose()`. */
    actionsRef?: React.Ref<OverlayActions>;
    /** Whether a nonmodal dialog closes when focus leaves it. Defaults to closeOnOutsidePress. */
    closeOnFocusOut?: boolean;
    /**
     * `alertdialog` asks for an explicit choice: outside presses do not close it and the corner
     * close button is hidden by default. Escape still closes it. With `modal={false}` it keeps the
     * alert role and the outside-press rule, and leaves the rest of the page reachable: use it for
     * a dialog shown in place on a page that keeps its own tools.
     */
    role?: OverlayRole;
  };

const OverlayRoleContext = React.createContext<OverlayRole>("dialog");
const OverlayNativeAlertContext = React.createContext(false);
const OverlayInteractionContext = React.createContext<{
  modal: NonNullable<OverlayProps["modal"]>;
  focusDismiss: DialogSDKController | null;
}>({ modal: true, focusDismiss: null });

const OverlayStaticContext = React.createContext(false);
/** The content's own engine and motion, for the parts it draws keys in. */
const OverlayMotionContext = React.createContext<
  Pick<OverlayContentProps, "animationEngine" | "motion">
>({});

type OverlayPortalOptions = {
  container?: OverlayProps["container"];
  keepMounted?: boolean;
};
/** What an `OverlayPortal` gives the root (its container) and the content (`keepMounted`). */
const OverlayPortalContext = React.createContext<{
  present: boolean;
  options: OverlayPortalOptions | null;
  register: (options: OverlayPortalOptions | null) => void;
} | null>(null);
/** The live content element, which a held close keeps on the page. */
const OverlayContentRefContext = React.createContext<React.RefObject<HTMLElement | null> | null>(
  null,
);
/** Longer than any exit; `unmount()` finishes it. Under setTimeout's 2^31 ms limit. */
const HELD_CLOSE_MS = 1e9;

/**
 * The inert first frame of a dialog shown open on load, for the pre-rendered page: a
 * portal renders nothing on the server, so the open dialog painted only after hydration, and its
 * text was not the page's first contentful paint. Wrap the same `OverlayContent` subtree the live
 * dialog renders and place it where the live portal goes (the last child of its container); render
 * the live dialog with `motion={false}` when it replaces this frame, so nothing moves at the swap.
 */
function OverlayStaticFrame({
  role = "dialog",
  children,
}: {
  /** The live root's `role` (it decides the corner close button). */
  role?: OverlayRole;
  children: React.ReactNode;
}) {
  return (
    <OverlayRoleContext.Provider value={role}>
      <OverlayStaticContext.Provider value={true}>
        <div data-slot="overlay-static" inert aria-hidden="true">
          {children}
        </div>
      </OverlayStaticContext.Provider>
    </OverlayRoleContext.Provider>
  );
}

function Overlay({
  role = "dialog",
  modal = true,
  container,
  closeOnOutsidePress = true,
  closeOnFocusOut = closeOnOutsidePress,
  controller,
  onOpenChange,
  actionsRef,
  triggerId,
  defaultTriggerId,
  onOpenChangeComplete,
  ...props
}: OverlayProps) {
  const scoped = usePortalContainer();
  const nativeAlert = role === "alertdialog" && modal === true;
  const [ownController] = React.useState(() => DialogPrimitive.createDialogController());
  const [ownAlertController] = React.useState(() => AlertPrimitive.createAlertDialogController());
  const dialogController = (controller as DialogSDKController | undefined) ?? ownController;
  const alertController = (controller as AlertSDKController | undefined) ?? ownAlertController;
  const activeController = nativeAlert ? alertController : dialogController;
  const focusDismiss =
    role === "dialog" && modal === false && closeOnFocusOut && props.dismissible !== false
      ? dialogController
      : null;
  const interaction = React.useMemo(() => ({ modal, focusDismiss }), [modal, focusDismiss]);

  const triggers = usePopupTriggers<OverlayOpenChangeDetails, object>(() => activeController, {
    controller: activeController,
    open: props.open,
    defaultOpen: props.defaultOpen,
    triggerId,
    defaultTriggerId,
    onOpenChange,
  });
  const { open } = triggers.value;
  const [leaving, setLeaving] = React.useState(false);
  if (open && !leaving) setLeaving(true);
  const [portal, setPortal] = React.useState<OverlayPortalOptions | null>(null);
  const portalContext = React.useMemo(
    () => ({ present: open || leaving, options: portal, register: setPortal }),
    [open, leaving, portal],
  );

  // A close held by `preventUnmountOnClose()`: UI SDK waits for the content's animations before
  // it unmounts, so a long, empty one keeps the content until `unmount()` finishes it.
  const content = React.useRef<HTMLElement | null>(null);
  const hold = React.useRef<Animation | null>(null);
  const endHold = React.useCallback((finish: boolean) => {
    const held = hold.current;
    hold.current = null;
    content.current?.removeAttribute("data-exit");
    if (finish) held?.finish();
    else held?.cancel();
  }, []);
  React.useImperativeHandle(
    actionsRef,
    () => ({ close: () => void activeController.close(), unmount: () => endHold(true) }),
    [activeController, endHold],
  );

  const handleOpenChange = (next: boolean, details: SDKOpenChangeDetails) => {
    let held = false;
    const changed = triggers.change(
      next,
      Object.assign(details, { preventUnmountOnClose: () => void (held = true) }),
    );
    if (!changed) return;
    if (next) return endHold(false);
    const element = content.current;
    if (held && typeof element?.animate === "function") {
      element.setAttribute("data-exit", "held");
      hold.current = element.animate([], { duration: HELD_CLOSE_MS });
    }
  };
  const root = {
    ...props,
    onOpenChange: handleOpenChange,
    onOpenChangeComplete: (next: boolean) => {
      if (!next) setLeaving(false);
      onOpenChangeComplete?.(next);
    },
    container: portal?.container ?? container ?? scoped,
  };

  return (
    <OverlayRoleContext.Provider value={role}>
      <OverlayNativeAlertContext.Provider value={nativeAlert}>
        <OverlayInteractionContext.Provider value={interaction}>
          <PopupTriggerContext.Provider value={triggers.value}>
            <OverlayContentRefContext.Provider value={content}>
              <OverlayPortalContext.Provider value={portalContext}>
                {nativeAlert ? (
                  <AlertPrimitive.AlertDialog {...root} controller={alertController} />
                ) : (
                  <DialogPrimitive.Dialog
                    {...root}
                    modal={modal}
                    controller={dialogController}
                    closeOnOutsidePress={role === "alertdialog" ? false : closeOnOutsidePress}
                  />
                )}
              </OverlayPortalContext.Provider>
            </OverlayContentRefContext.Provider>
          </PopupTriggerContext.Provider>
        </OverlayInteractionContext.Provider>
      </OverlayNativeAlertContext.Provider>
    </OverlayRoleContext.Provider>
  );
}

type OverlayTriggerProps = Omit<
  React.ComponentProps<typeof DialogPrimitive.DialogTrigger>,
  "controller"
> &
  NativeButtonOption & { controller?: DialogController; dialogRole?: OverlayRole };
function OverlayTrigger({
  controller,
  dialogRole,
  nativeButton = true,
  render,
  onClick,
  ...props
}: OverlayTriggerProps) {
  const nativeRole = React.useContext(OverlayNativeAlertContext);
  const nativeAlert = dialogRole ? dialogRole === "alertdialog" : nativeRole;
  const trigger = usePopupTriggerPart(props);
  const own = {
    ...props,
    render: trigger.render(render) as typeof render,
    onClick: (event: React.MouseEvent<HTMLButtonElement>) => {
      onClick?.(event);
      trigger.press(event);
    },
  };
  const part = nativeButton ? own : nonNativeButton(own);
  return nativeAlert ? (
    <AlertPrimitive.AlertDialogTrigger
      data-name="overlay-trigger"
      controller={controller as AlertSDKController | undefined}
      {...part}
    />
  ) : (
    <DialogPrimitive.DialogTrigger
      data-name="overlay-trigger"
      controller={controller as DialogSDKController | undefined}
      {...part}
    />
  );
}

/**
 * Mounts what is inside it in `container` while the dialog is open, for markup of your own around
 * or beside `OverlayContent`. The content and backdrop mount themselves: they need a portal only
 * to take its `container` or `keepMounted` together.
 */
function OverlayPortal({
  container,
  keepMounted = false,
  children,
}: OverlayPortalOptions & { children?: React.ReactNode }) {
  const isStatic = React.useContext(OverlayStaticContext);
  const scoped = usePortalContainer();
  const portal = React.useContext(OverlayPortalContext);
  const register = portal?.register;
  React.useLayoutEffect(() => {
    register?.({ container, keepMounted });
    return () => register?.(null);
  }, [register, container, keepMounted]);
  if (isStatic) return children;
  if (typeof document === "undefined" || !(portal?.present || keepMounted)) return null;
  return createPortal(children, container ?? scoped ?? document.body);
}

function OverlayClose({
  render,
  children,
  nativeButton = true,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.DialogClose> & NativeButtonOption) {
  const isStatic = React.useContext(OverlayStaticContext);
  const Part = React.useContext(OverlayNativeAlertContext)
    ? AlertPrimitive.AlertDialogClose
    : DialogPrimitive.DialogClose;
  if (isStatic) {
    // The key the live close renders, without dialog behaviour: the frame is inert.
    if (React.isValidElement<{ children?: React.ReactNode }>(render)) {
      return children === undefined
        ? render
        : React.cloneElement(render, {
            children: typeof children === "function" ? undefined : children,
          });
    }
    return (
      <button type="button" data-slot="overlay-close" className={props.className as string}>
        {typeof children === "function" ? undefined : children}
      </button>
    );
  }
  return (
    <Part
      data-name="overlay-close"
      {...(nativeButton ? { ...props, render } : nonNativeButton({ ...props, render }, true))}
    >
      {children}
    </Part>
  );
}

function OverlayBackdrop({
  className,
  ref,
  viewport = true,
  forceRender = false,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.DialogBackdrop> & {
  viewport?: boolean;
  /** Paints this scrim over an open dialog's too; a nested dialog otherwise adds none. */
  forceRender?: boolean;
}) {
  const { modal } = React.useContext(OverlayInteractionContext);
  const base = cn(
    modalScrimClass,
    viewport ? "fixed" : "absolute",
    (modal !== true || !viewport) && "pointer-events-none",
  );
  const setRef = useMergedRef(useModalScrim(modal === true && viewport), ref);
  const Part = React.useContext(OverlayNativeAlertContext)
    ? AlertPrimitive.AlertDialogBackdrop
    : DialogPrimitive.DialogBackdrop;
  return (
    <Part
      data-name="overlay-backdrop"
      data-force-render={forceRender ? "" : undefined}
      ref={setRef}
      className={
        typeof className === "function"
          ? (state) => cn(base, className(state))
          : cn(base, className)
      }
      {...props}
    />
  );
}

/** The panel and its place, one for the live dialog and its static first frame. */
const panelClass = (inline: boolean) =>
  cn(
    "inset-0 m-auto flex h-fit w-full max-w-[calc(100%-2rem)] flex-col gap-4 overflow-hidden rounded-surface surface-modal p-(--surface-space) text-popover-foreground outline-none sm:max-w-lg",
    // Inline placement stays in its scene; its panel paints above the local backdrop.
    inline
      ? "absolute z-(--layer-raised) max-h-[calc(100%-2rem)]"
      : "fixed max-h-[calc(100dvh-2rem)]",
    // Exit, the same for every engine: a short fade and settle. A held close
    // (`preventUnmountOnClose()`) leaves the exit to the app's own animation.
    "data-ending-style:duration-(--motion-duration-fast) data-ending-style:ease-(--motion-ease-out) data-ending-style:not-data-[exit=held]:scale-[calc(1-(1-var(--motion-enter-scale))*2/3)]! data-ending-style:not-data-[exit=held]:opacity-0! data-ending-style:not-data-[exit=held]:transition-[opacity,translate,scale]! data-[exit=held]:transition-none!",
    // CSS engine entry on the shared spring.
    "data-[entry=css]:transition-[opacity,translate,scale] data-[entry=css]:not-data-ending-style:duration-(--motion-spring-duration) data-[entry=css]:not-data-ending-style:ease-(--motion-spring) data-[entry=css]:data-starting-style:translate-y-(--motion-enter-distance) data-[entry=css]:data-starting-style:scale-(--motion-enter-scale) data-[entry=css]:data-starting-style:opacity-0",
    "data-[entry=instant]:transition-none! motion-reduce:transition-none!",
  );

const CORNER_CLOSE_CLASS = `${overlayCloseClass} peer-data-scrolled:backdrop-blur-md end-[calc(var(--surface-space)-0.5rem)] top-[calc(var(--surface-space)-0.5rem)] size-8 focus-visible:outline-offset-(--focus-ring-offset)`;

/**
 * Content taller than the panel scrolls here, under a corner close key that stays. The scroller
 * reaches over the panel's padding, so it cuts no focus ring and no shadow inside.
 */
function OverlayBody({ closeKey, children }: { closeKey: boolean; children: React.ReactNode }) {
  return (
    <div
      data-slot="overlay-body"
      onScroll={markScrolled}
      className={cn(
        "peer -m-(--surface-space) flex min-h-0 flex-1 flex-col [gap:inherit] overflow-y-auto overscroll-contain rounded-[inherit] p-(--surface-space) outline-none focus-visible:outline-(length:--focus-ring-width) focus-visible:-outline-offset-(--focus-ring-width) focus-visible:outline-focus-ring focus-visible:outline-solid",
        panelTextClass,
        // The close key takes the header's end edge, so a long title never runs under it, and a
        // narrow header reads from the start instead of centring beside the key. Matched by
        // `data-name`: a part such as DialogHeader sets its own `data-slot`.
        closeKey && "*:data-[name=overlay-header]:pe-8 *:data-[name=overlay-header]:text-start",
      )}
    >
      {children}
    </div>
  );
}

function OverlayContent(props: OverlayContentProps) {
  const { animationEngine, motion } = props;
  const own = React.useMemo(() => ({ animationEngine, motion }), [animationEngine, motion]);
  const Content = React.useContext(OverlayStaticContext)
    ? OverlayStaticContent
    : OverlayLiveContent;
  return (
    <OverlayMotionContext.Provider value={own}>
      <Content {...props} />
    </OverlayMotionContext.Provider>
  );
}

/** `OverlayContent`'s open markup, in place and inert (see `OverlayStaticFrame`). */
function OverlayStaticContent({
  className,
  children,
  showCloseButton,
  placement = "viewport",
  backdrop = true,
  "data-name": name,
  "data-variant": variant,
}: OverlayContentProps & { "data-name"?: string; "data-variant"?: string }) {
  const role = React.useContext(OverlayRoleContext);
  const closeKey = showCloseButton ?? role === "dialog";
  const inline = placement === "container";
  return (
    <>
      {backdrop && (
        <div
          data-slot="overlay-backdrop"
          data-open=""
          className={cn(modalScrimClass, inline ? "absolute" : "fixed z-(--layer-overlay)")}
        />
      )}
      <div
        data-slot={role === "alertdialog" ? "alert-dialog-content" : "dialog-content"}
        data-name={name ?? "overlay-content"}
        data-variant={variant}
        data-role={role}
        data-entry="instant"
        data-open=""
        className={cn(
          panelClass(inline),
          inline || "z-(--layer-overlay)",
          typeof className === "string" ? className : undefined,
        )}
      >
        <OverlayBody closeKey={closeKey}>
          {typeof children === "function" ? undefined : children}
        </OverlayBody>
        {closeKey && (
          <button type="button" data-slot="overlay-close" className={CORNER_CLOSE_CLASS}>
            <AppIcon name="x" />
            <span className="sr-only">{phrase("Close")}</span>
          </button>
        )}
      </div>
    </>
  );
}

function OverlayLiveContent({
  className,
  children,
  showCloseButton,
  keepMounted: keepMountedProp,
  placement = "viewport",
  backdrop = true,
  animationEngine,
  motion,
  ref,
  ...props
}: OverlayContentProps) {
  const portal = React.useContext(OverlayPortalContext);
  const keepMounted = keepMountedProp ?? portal?.options?.keepMounted ?? false;
  const trigger = usePopupContentTrigger();
  const role = React.useContext(OverlayRoleContext);
  const nativeAlert = React.useContext(OverlayNativeAlertContext);
  const { focusDismiss } = React.useContext(OverlayInteractionContext);
  const contentRef = React.useContext(OverlayContentRefContext);
  const Part = nativeAlert ? AlertPrimitive.AlertDialogContent : DialogPrimitive.DialogContent;
  const render = props.render;
  const entry = usePopupEntry({ from: dialogEntryFrom, animationEngine, motion });
  const trackContent = React.useCallback(
    (node: HTMLElement | null) => {
      if (contentRef) contentRef.current = node;
    },
    [contentRef],
  );
  const setRef = useMergedRef(useMergedRef(entry.ref, trackContent), ref);
  const inline = placement === "container";
  const panel = panelClass(inline);
  const closeKey = showCloseButton ?? role === "dialog";
  const focusOut = React.useRef<number | undefined>(undefined);
  return (
    <>
      {backdrop && (
        <OverlayBackdrop
          data-entry={entry.mode}
          viewport={placement === "viewport"}
          style={entry.motionStyle}
        />
      )}
      <Part
        data-name="overlay-content"
        {...props}
        finalFocus={props.finalFocus ?? trigger.finalFocus}
        ref={setRef}
        inline={inline}
        keepMounted={keepMounted}
        onBlur={(event) => {
          props.onBlur?.(event);
          const panel = event.currentTarget;
          const next = event.relatedTarget;
          if (
            !focusDismiss ||
            event.defaultPrevented ||
            !next ||
            panel.contains(next) ||
            panel.hasAttribute("data-nested-open")
          )
            return;
          // Let the focus event finish before requesting a close, without disturbing outside focus.
          // A popup of the dialog may sit outside its DOM (a theme scope's portal container); its
          // focus still comes here through React, and calls the close off.
          window.clearTimeout(focusOut.current);
          focusOut.current = window.setTimeout(() => {
            if (focusDismiss.isOpen() && !panel.contains(panel.ownerDocument.activeElement)) {
              focusDismiss.close();
            }
          });
        }}
        onFocus={(event) => {
          props.onFocus?.(event);
          window.clearTimeout(focusOut.current);
        }}
        data-role={role}
        render={
          role === "alertdialog" && !nativeAlert ? (
            typeof render === "function" ? (
              (attrs, state) => render({ ...attrs, role: "alertdialog" }, state)
            ) : React.isValidElement<{ role?: string }>(render) ? (
              React.cloneElement(render, { role: "alertdialog" })
            ) : (
              <div role="alertdialog" />
            )
          ) : (
            render
          )
        }
        data-animation-engine={entry.engine}
        data-entry={entry.mode}
        className={
          typeof className === "function"
            ? (state) => cn(panel, className(state))
            : cn(panel, className)
        }
        style={withMotionStyle(entry.motionStyle, props.style)}
      >
        {(state) => (
          <>
            <OverlayBody closeKey={closeKey}>
              {typeof children === "function" ? children(state) : children}
            </OverlayBody>
            {closeKey && (
              <OverlayClose className={CORNER_CLOSE_CLASS}>
                <AppIcon name="x" />
                <span className="sr-only">{phrase("Close")}</span>
              </OverlayClose>
            )}
          </>
        )}
      </Part>
    </>
  );
}

function OverlayHeader({ className, children, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="overlay-header"
      data-name="overlay-header"
      className={cn("flex flex-col gap-2 text-center sm:text-start", className)}
      {...props}
    >
      {children}
    </div>
  );
}

function OverlayFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean;
}) {
  const own = React.useContext(OverlayMotionContext);
  return (
    <div
      data-slot="overlay-footer"
      className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
      {...props}
    >
      {children}
      {showCloseButton && (
        <OverlayClose render={<Button variant="outline" {...own} />}>{phrase("Close")}</OverlayClose>
      )}
    </div>
  );
}

// Trimmed to the cap height and baseline, so the panel's padding is the space you see on every side.
const TITLE_CLASS =
  "type-trim text-lg leading-(--title-leading) font-semibold tracking-(--title-tracking) text-balance";
const DESCRIPTION_CLASS = "type-trim text-sm text-pretty text-muted-foreground";

function OverlayTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.DialogTitle>) {
  const isStatic = React.useContext(OverlayStaticContext);
  const Part = React.useContext(OverlayNativeAlertContext)
    ? AlertPrimitive.AlertDialogTitle
    : DialogPrimitive.DialogTitle;
  if (isStatic) {
    return (
      <h2
        data-slot="dialog-title"
        data-name={(props as { "data-name"?: string })["data-name"] ?? "overlay-title"}
        className={cn(TITLE_CLASS, typeof className === "string" ? className : undefined)}
      >
        {props.children as React.ReactNode}
      </h2>
    );
  }
  return <Part data-name="overlay-title" className={cn(TITLE_CLASS, className)} {...props} />;
}

function OverlayDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.DialogDescription>) {
  const isStatic = React.useContext(OverlayStaticContext);
  const Part = React.useContext(OverlayNativeAlertContext)
    ? AlertPrimitive.AlertDialogDescription
    : DialogPrimitive.DialogDescription;
  if (isStatic) {
    return (
      <p
        data-slot="dialog-description"
        data-name={(props as { "data-name"?: string })["data-name"] ?? "overlay-description"}
        className={cn(DESCRIPTION_CLASS, typeof className === "string" ? className : undefined)}
      >
        {props.children as React.ReactNode}
      </p>
    );
  }
  return (
    <Part data-name="overlay-description" className={cn(DESCRIPTION_CLASS, className)} {...props} />
  );
}

export {
  Overlay,
  OverlayTrigger,
  OverlayPortal,
  OverlayClose,
  OverlayBackdrop,
  OverlayContent,
  OverlayHeader,
  OverlayFooter,
  OverlayTitle,
  OverlayDescription,
  OverlayStaticFrame,
  type OverlayProps,
};
