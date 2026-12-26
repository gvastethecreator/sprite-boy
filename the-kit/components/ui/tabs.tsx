import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import {
  Tabs as TabsPrimitiveRoot,
  TabsList as TabsPrimitiveList,
  TabsTab as TabsPrimitiveTab,
  TabsPanel as TabsPrimitivePanel,
  TabsIndicator as TabsPrimitiveIndicator,
  type TabsIndicatorState,
} from "@ui-sdk/react/tabs";

import { cn } from "@/the-kit/lib/custom-ui-utils";
import {
  ContentSkinProvider,
  skinAttr,
  useContentSkin,
  type ContentSkin,
} from "@/the-kit/lib/content-skin";
import { AppIcon } from "@/the-kit/components/theme/icon-library";
import {
  useAnimationEngine,
  useEngineRuntimes,
  type AnimationEngine,
  type EngineRuntimes,
  animateFromTo,
  setFrame,
  killEngineTweens,
} from "@/the-kit/lib/animation";
import type { MotionPreference } from "@/the-kit/lib/animation/motion";
import { withMotionStyle } from "@/the-kit/lib/animation/motion-style";
import { useMotion } from "@/the-kit/lib/animation/runtime";

/**
 * Instrument tabs. The default list is a recessed well; a machined plate travels to the active tab
 * on the shared spring, and with the theme's State light at "fill and LED" the active tab also
 * lights its signal LED. The `line` list moves a lit
 * signal bar instead. The `rail` list is a settings rail: full-width rows on a hairline edge, where
 * the plate carries a lit signal notch on its leading edge and the active row's mark lights. Every
 * indicator runs through the selected animation engine.
 */
export type TabsAppearance = "underline" | "pill" | "editor";
const TabsAppearanceContext = React.createContext<TabsAppearance | undefined>(undefined);
const TabsOrientationContext = React.createContext<"horizontal" | "vertical">("horizontal");
const EditorTabsContext = React.createContext<{
  reorder?: (from: string, to: string) => void;
  drag: React.RefObject<string | null>;
} | null>(null);
function Tabs({
  className,
  orientation = "horizontal",
  activation = "automatic",
  appearance,
  skin,
  ...props
}: React.ComponentProps<typeof TabsPrimitiveRoot> & {
  appearance?: TabsAppearance;
  /** The content look: `instrument` (default), `editorial`, `flat`, `glass` or `console`. */
  skin?: ContentSkin;
}) {
  const resolved = useContentSkin(skin);
  return (
    <ContentSkinProvider skin={resolved}>
      <TabsAppearanceContext.Provider value={appearance}>
        <TabsOrientationContext.Provider value={orientation}>
          <TabsPrimitiveRoot
            data-appearance={appearance}
            activation={activation}
            orientation={orientation}
            className={cn(
              "group/tabs relative flex min-w-0 gap-4 data-[orientation=horizontal]:flex-col",
              className,
            )}
            {...props}
          />
        </TabsOrientationContext.Provider>
      </TabsAppearanceContext.Provider>
    </ContentSkinProvider>
  );
}

const tabsListVariants = cva(
  "group/tabs-list relative isolate inline-flex max-w-full shrink-0 items-stretch text-muted-foreground group-data-[orientation=vertical]/tabs:flex-col",
  {
    variants: {
      variant: {
        // The keys sit `--puck-inset` apart (the named 2 px optical step, Instrument §1).
        default:
          "gap-(--puck-inset) rounded-control bg-well p-(--puck-inset) shadow-(--well-shadow)",
        line: "gap-1 shadow-[inset_0_calc(var(--border-size)*-1)_0_color-mix(in_oklab,var(--foreground)_calc(10%*var(--border-strength)),transparent)] group-data-[orientation=vertical]/tabs:shadow-[inset_var(--border-size)_0_0_color-mix(in_oklab,var(--foreground)_calc(10%*var(--border-strength)),transparent)]",
        // The hairline sits on the edge that faces the panel: below a row, after a column. It
        // draws at Border width and Border strength.
        rail: "gap-(--puck-inset) pb-2 shadow-[inset_0_calc(var(--border-size)*-1)_0_color-mix(in_oklab,var(--foreground)_calc(10%*var(--border-strength)),transparent)] group-data-[orientation=vertical]/tabs:pe-3 group-data-[orientation=vertical]/tabs:pb-0 group-data-[orientation=vertical]/tabs:shadow-[inset_calc(var(--border-size)*-1)_0_0_color-mix(in_oklab,var(--foreground)_calc(10%*var(--border-strength)),transparent)]",
      },
      fit: {
        content: "w-fit",
        fill: "w-full [&>[data-slot=tabs-tab]]:flex-1",
      },
      size: {
        sm: "[&>[data-slot=tabs-tab]]:min-h-7 [&>[data-slot=tabs-tab]]:px-2 [&>[data-slot=tabs-tab]]:text-xs",
        // The key fills the control height less the well's two insets: 36 in a 40 px well.
        default: "[&>[data-slot=tabs-tab]]:min-h-[calc(var(--control-height)-2*var(--puck-inset))]",
        lg: "[&>[data-slot=tabs-tab]]:min-h-[calc(var(--control-height-lg)-2*var(--puck-inset))] [&>[data-slot=tabs-tab]]:px-4 [&>[data-slot=tabs-tab]]:text-md",
      },
    },
    defaultVariants: {
      variant: "default",
      fit: "content",
      size: "default",
    },
  },
);

type Box = { x: number; y: number; scaleX: number; scaleY: number };

/** Where the indicator is now, as a box relative to its list, or null when it has no box yet. */
function currentBox(element: HTMLElement, target: { width: number; height: number }): Box | null {
  const list = element.parentElement;
  if (!list) return null;
  const from = element.getBoundingClientRect();
  if (from.width === 0) return null;
  const origin = list.getBoundingClientRect();
  return {
    x: from.left - origin.left - list.clientLeft,
    y: from.top - origin.top - list.clientTop,
    scaleX: from.width / target.width,
    scaleY: from.height / target.height,
  };
}

/**
 * Moves the indicator from where it is now to the active tab. The size changes at once and the
 * travel starts from the old box as a scale (FLIP), so every engine animates transforms only and
 * an interrupted travel continues from its current frame. An instant placement (the first one, or
 * reduced motion) reads no layout: it only writes the target.
 */
function travel(
  engine: AnimationEngine,
  runtimes: EngineRuntimes,
  element: HTMLElement,
  target: { x: number; y: number; width: number; height: number },
  instant: boolean,
) {
  const start = instant ? null : currentBox(element, target);
  const end: Box = { x: target.x, y: target.y, scaleX: 1, scaleY: 1 };
  element.style.width = `${target.width}px`;
  element.style.height = `${target.height}px`;
  const still =
    !start ||
    (Math.abs(start.x - end.x) < 0.5 &&
      Math.abs(start.y - end.y) < 0.5 &&
      Math.abs(start.scaleX - 1) < 0.01 &&
      Math.abs(start.scaleY - 1) < 0.01);
  if (still) setFrame(engine, runtimes, element, end);
  // No overshoot: a spring passed the tab by 5 px and settled long after the 260 ms budget.
  else animateFromTo(engine, runtimes, element, start, end, { duration: 220, ease: "ease-out" });
}

function TabsIndicator({
  state,
  line,
  animationEngine,
  motion,
  ref,
  ...props
}: React.ComponentProps<"span"> & {
  state: TabsIndicatorState;
  line: boolean;
  animationEngine?: AnimationEngine;
  /** This instance's motion: a preset name, a partial config, or `false` for none. */
  motion?: MotionPreference;
}) {
  const elementRef = React.useRef<HTMLSpanElement>(null);
  const placedRef = React.useRef(false);
  const {
    effectiveAnimationEngine,
    reduceMotion,
    motion: timing,
  } = useAnimationEngine(animationEngine, { motion });
  const runtimes = useEngineRuntimes(effectiveAnimationEngine, timing);
  const outer = React.useRef<HTMLSpanElement>(null);
  const setRef = React.useCallback(
    (element: HTMLSpanElement | null) => {
      outer.current = element;
      if (typeof ref === "function") return ref(element);
      if (ref) ref.current = element;
    },
    [ref],
  );

  React.useLayoutEffect(() => {
    const host = outer.current;
    const element = elementRef.current;
    if (!host || !element) return;
    const update = () => {
      const style = getComputedStyle(host);
      const read = (name: string) =>
        Number.parseFloat(style.getPropertyValue("--active-tab-" + name)) || 0;
      const tabWidth = read("width");
      const tabHeight = read("height");
      const vertical = state.orientation === "vertical";
      const width = line && vertical ? 2 : tabWidth;
      const height = line && !vertical ? 2 : tabHeight;
      if (!host.hasAttribute("data-visible") || width <= 0 || height <= 0) return;
      const x = read("left");
      const y = read("top") + (line && !vertical ? tabHeight - 2 : 0);
      travel(
        effectiveAnimationEngine,
        runtimes,
        element,
        { x, y, width, height },
        !placedRef.current || reduceMotion,
      );
      placedRef.current = true;
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(host, { attributes: true, attributeFilter: ["style", "data-visible"] });
    return () => observer.disconnect();
  }, [effectiveAnimationEngine, line, reduceMotion, runtimes, state.orientation]);

  React.useLayoutEffect(
    () => () => {
      killEngineTweens(runtimes, elementRef.current);
    },
    [runtimes],
  );

  return (
    <span
      {...props}
      ref={setRef}
      data-animation-engine={effectiveAnimationEngine}
      className="pointer-events-none absolute inset-0 z-(--layer-below) not-data-visible:invisible"
    >
      <span
        ref={elementRef}
        data-name="tabs-plate"
        className={props.className}
        data-animation-engine={effectiveAnimationEngine}
      />
    </span>
  );
}

function TabsList({
  className,
  variant: variantProp,
  appearance: appearanceProp,
  onReorder,
  fit = "content",
  size = "default",
  children,
  animationEngine,
  motion,
  ...props
}: Omit<React.ComponentProps<typeof TabsPrimitiveList>, "children"> & {
  children?: React.ReactNode;
} & VariantProps<typeof tabsListVariants> & {
    appearance?: TabsAppearance;
    onReorder?: (from: string, to: string) => void;
    /** Overrides the active engine for the indicator travel. */
    animationEngine?: AnimationEngine;
    /** This instance's motion: a preset name, a partial config, or `false` for none. */
    motion?: MotionPreference;
  }) {
  const inherited = React.useContext(TabsAppearanceContext);
  const vertical = React.useContext(TabsOrientationContext) === "vertical";
  const appearance = appearanceProp ?? inherited;
  const variant =
    variantProp ?? (appearance === "underline" || appearance === "editor" ? "line" : "default");
  const drag = React.useRef<string | null>(null);
  const scroll = React.useRef<HTMLDivElement>(null);
  const [extent, setExtent] = React.useState({ start: true, end: true });
  const measure = React.useCallback(() => {
    const el = scroll.current;
    if (!el) return;
    const limit = vertical ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth;
    const offset = vertical
      ? el.scrollTop
      : getComputedStyle(el).direction === "rtl"
        ? limit + el.scrollLeft
        : el.scrollLeft;
    setExtent({ start: offset <= 1, end: offset >= limit - 1 });
  }, [vertical]);
  React.useLayoutEffect(() => {
    if (appearance !== "editor" || !scroll.current) return;
    const el = scroll.current;
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(el);
    if (el.firstElementChild) observer?.observe(el.firstElementChild);
    measure();
    return () => observer?.disconnect();
  }, [appearance, children, measure]);
  const { motionStyle } = useMotion(motion);
  const skin = useContentSkin();
  const line = variant === "line";
  const rail = variant === "rail";
  const list = (
    <TabsPrimitiveList
      data-variant={variant}
      data-skin={skinAttr(skin)}
      data-appearance={appearance}
      data-fit={fit}
      data-size={size}
      className={cn(
        tabsListVariants({ variant, fit, size }),
        appearance === "pill" && "rounded-full",
        appearance === "editor" &&
          (vertical ? "w-full min-w-0 gap-1" : "w-max max-w-none min-w-max gap-1"),
        className,
      )}
      {...props}
      style={withMotionStyle(motionStyle, props.style)}
    >
      <TabsPrimitiveIndicator
        render={(indicatorProps, state) => (
          <TabsIndicator
            {...indicatorProps}
            state={state}
            line={line}
            animationEngine={animationEngine}
            motion={motion}
          />
        )}
        className={cn(
          "pointer-events-none absolute top-0 left-0 origin-top-left",
          line
            ? "rounded-full bg-foreground"
            : "rounded-[calc(var(--radius-control)-var(--puck-inset))] bg-accent-tint bg-(image:--surface-button-gradient) shadow-[var(--control-shadow),var(--surface-button-shadow)] inset-ring-(length:--border-size) inset-ring-hardware-edge",
          // The rail plate carries its notch, so the light travels with it on every engine. A row
          // is the default and the list's own orientation overrides it, so an outer Tabs never does.
          rail &&
            "rounded-control before:absolute before:inset-x-3 before:bottom-1 before:h-(--puck-inset) before:rounded-full before:bg-foreground group-data-[orientation=vertical]/tabs-list:before:inset-x-auto group-data-[orientation=vertical]/tabs-list:before:inset-y-3 group-data-[orientation=vertical]/tabs-list:before:left-1 group-data-[orientation=vertical]/tabs-list:before:h-auto group-data-[orientation=vertical]/tabs-list:before:w-(--puck-inset)",
          appearance === "pill" && !line && "rounded-full",
        )}
      />
      {children}
    </TabsPrimitiveList>
  );
  if (appearance !== "editor")
    return (
      <TabsAppearanceContext.Provider value={appearance}>{list}</TabsAppearanceContext.Provider>
    );
  return (
    <TabsAppearanceContext.Provider value={appearance}>
      <EditorTabsContext.Provider value={{ reorder: onReorder, drag }}>
        <div
          data-slot="editor-tabs-scroll"
          style={motionStyle}
          className={cn(
            "flex min-w-0 items-center gap-1",
            vertical ? "flex-col" : "rtl:flex-row-reverse",
          )}
        >
          <button
            type="button"
            aria-label={vertical ? "Scroll tabs up" : "Scroll tabs left"}
            disabled={extent.start}
            onClick={() =>
              scroll.current?.scrollBy({ [vertical ? "top" : "left"]: -160, behavior: "instant" })
            }
            className={editorTabAction}
          >
            <AppIcon name={vertical ? "chevron-up" : "chevron-left"} />
          </button>
          <div
            ref={scroll}
            onScroll={measure}
            className={cn(
              "min-w-0 flex-1 scroll-p-[calc(var(--focus-ring-width)+var(--focus-ring-offset))] p-[calc(var(--focus-ring-width)+var(--focus-ring-offset))]",
              vertical ? "max-h-48 w-full overflow-y-auto" : "overflow-x-auto",
            )}
          >
            {list}
          </div>
          <button
            type="button"
            aria-label={vertical ? "Scroll tabs down" : "Scroll tabs right"}
            disabled={extent.end}
            onClick={() =>
              scroll.current?.scrollBy({ [vertical ? "top" : "left"]: 160, behavior: "instant" })
            }
            className={editorTabAction}
          >
            <AppIcon name={vertical ? "chevron-down" : "chevron-right"} />
          </button>
        </div>
      </EditorTabsContext.Provider>
    </TabsAppearanceContext.Provider>
  );
}

const editorTabAction =
  "inline-flex size-7 shrink-0 items-center justify-center rounded-control-sm text-muted-foreground hover:bg-foreground/[calc(7%*var(--border-strength))] hover:text-foreground outline-none focus-visible:outline-(length:--focus-ring-width) focus-visible:outline-offset-(--focus-ring-offset) focus-visible:outline-focus-ring focus-visible:outline-solid disabled:opacity-(--disabled-opacity) transition-[translate,scale,color,background-color] duration-(--motion-spring-duration) ease-(--motion-spring) motion-safe:active:translate-y-(--interaction-press-translate) motion-safe:active:scale-(--interaction-press-scale) active:duration-(--motion-press-duration) motion-reduce:transition-none";
export type TabsTriggerProps = Omit<React.ComponentProps<typeof TabsPrimitiveTab>, "children"> & {
  children?: React.ReactNode;
  /** Decorative mark before the label, such as an icon or an index. */
  leading?: React.ReactNode;
  /** A count or short readout after the label, set in mono. */
  trailing?: React.ReactNode;
  /** A second line of context under the label. */
  description?: React.ReactNode;
  dirty?: boolean;
  onClose?: () => void;
  closeLabel?: string;
};

function TabsTrigger({
  className,
  leading,
  trailing,
  description,
  dirty = false,
  onClose,
  closeLabel,
  children,
  ...props
}: TabsTriggerProps) {
  const appearance = React.useContext(TabsAppearanceContext);
  const skin = useContentSkin();
  const editor = React.useContext(EditorTabsContext);
  const wrapper = React.useRef<HTMLDivElement>(null);
  const reorder = (delta: number) => {
    const root = wrapper.current;
    if (!root || !editor?.reorder) return;
    const items = Array.from(
      root.parentElement?.querySelectorAll<HTMLElement>(":scope > [data-editor-value]") ?? [],
    );
    const target = items[items.indexOf(root) + delta]?.dataset.editorValue;
    if (target !== undefined) editor.reorder(props.value, target);
  };
  const close = () => {
    const root = wrapper.current;
    const siblings = root ? Array.from(root.parentElement?.children ?? []) : [];
    const index = root ? siblings.indexOf(root) : -1;
    const next = [...siblings.slice(index + 1), ...siblings.slice(0, index).reverse()]
      .map((item) =>
        item.querySelector<HTMLElement>("[role=tab]:not(:disabled):not([aria-disabled=true])"),
      )
      .find(Boolean);
    const focused = root?.contains(root.ownerDocument.activeElement);
    onClose?.();
    if (focused)
      requestAnimationFrame(() => {
        if (
          root &&
          !root.isConnected &&
          root.ownerDocument.activeElement === root.ownerDocument.body
        )
          next?.focus();
      });
  };
  const tab = (
    <TabsPrimitiveTab
      className={cn(
        "group/tab relative inline-flex min-w-0 shrink-0 items-center justify-center rounded-[calc(var(--radius-control)-var(--puck-inset))] px-3 py-1 text-sm font-medium text-muted-foreground select-none",
        "transition-[color] duration-(--motion-duration) ease-(--motion-ease-out) hover:text-foreground active:press-veil data-selected:text-foreground",
        "focus-visible:outline-(length:--focus-ring-width) focus-visible:outline-offset-(--focus-ring-offset) focus-visible:outline-focus-ring focus-visible:outline-solid",
        "data-disabled:pointer-events-none data-disabled:opacity-(--disabled-opacity)",
        "group-data-[orientation=vertical]/tabs:w-full group-data-[orientation=vertical]/tabs:justify-start",
        "group-data-[variant=line]/tabs-list:rounded-control-sm group-data-[variant=line]/tabs-list:px-2",
        "group-data-[orientation=vertical]/tabs:group-data-[variant=line]/tabs-list:py-2 group-data-[orientation=vertical]/tabs:group-data-[variant=line]/tabs-list:ps-4",
        "group-data-[variant=rail]/tabs-list:min-h-10 group-data-[variant=rail]/tabs-list:justify-start group-data-[variant=rail]/tabs-list:rounded-control group-data-[variant=rail]/tabs-list:py-2 group-data-[orientation=vertical]/tabs:group-data-[variant=rail]/tabs-list:ps-4",
        "motion-reduce:transition-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        appearance === "pill" && "rounded-full",
        appearance === "editor" && "min-h-(--control-height-sm) px-2",
        className,
      )}
      {...props}
      data-skin={skinAttr(skin)}
      aria-description={props["aria-description"] ?? (dirty ? "Unsaved changes" : undefined)}
    >
      {/* Press sinks the content, not the tab, so the plate under it stays put. */}
      <span
        data-slot="tabs-trigger-content"
        className="inline-flex min-w-0 items-center gap-2 transition-[translate,scale] duration-(--motion-spring-duration) ease-(--motion-spring) group-active/tab:duration-(--motion-press-duration) group-active/tab:ease-(--motion-ease-out) group-data-[orientation=vertical]/tabs:w-full motion-safe:group-active/tab:translate-y-(--interaction-press-translate) motion-safe:group-active/tab:scale-(--interaction-press-scale) motion-reduce:translate-none motion-reduce:scale-none motion-reduce:transition-none"
      >
        {/* The plate says which tab is active; the theme's State light adds this LED beside it
            (`--state-led`). Off, it takes no room and a released tab shows no dim dot. */}
        <span
          aria-hidden="true"
          data-slot="tabs-trigger-led"
          className="me-[calc((var(--state-led,0)-1)*0.5rem)] h-1.5 w-[calc(var(--state-led,0)*6px)] shrink-0 rounded-full bg-signal opacity-0 transition-[opacity] duration-(--motion-duration) ease-(--motion-ease-out) group-data-selected/tab:opacity-(--state-led,0) group-data-selected/tab:shadow-[0_0_8px_var(--signal-glow)] group-data-[variant=line]/tabs-list:hidden group-data-[variant=rail]/tabs-list:hidden motion-reduce:transition-none"
        />
        {(leading !== null && leading !== undefined) && (
          <span
            data-slot="tabs-trigger-leading"
            className="shrink-0 font-mono text-2xs text-muted-foreground tabular-nums transition-[color] duration-(--motion-duration) ease-(--motion-ease-out) group-hover/tab:text-foreground group-data-selected/tab:text-foreground group-data-[variant=rail]/tabs-list:group-data-selected/tab:text-signal-text motion-reduce:transition-none [&_svg]:size-4"
            aria-hidden="true"
          >
            {leading}
          </span>
        )}
        {(description !== null && description !== undefined) ? (
          <span className="min-w-0 text-start">
            <span data-slot="tabs-trigger-label" className="block truncate">
              {children}
            </span>
            <span
              data-slot="tabs-trigger-description"
              className="block truncate text-xs font-normal text-muted-foreground"
            >
              {description}
            </span>
          </span>
        ) : (
          <span data-slot="tabs-trigger-label" className="inline-flex min-w-0 items-center gap-2">
            {children}
          </span>
        )}
        {appearance === "editor" && dirty && (
          <span
            aria-hidden="true"
            data-slot="tabs-dirty"
            className="size-2 shrink-0 rounded-full bg-signal"
          />
        )}
        {(trailing !== null && trailing !== undefined) && (
          <span
            data-slot="tabs-trigger-trailing"
            className="ms-auto shrink-0 ps-1 font-mono text-2xs text-muted-foreground tabular-nums transition-colors duration-(--motion-duration) ease-(--motion-ease-out) group-data-selected/tab:text-signal-text motion-reduce:transition-none"
          >
            {trailing}
          </span>
        )}
      </span>
    </TabsPrimitiveTab>
  );
  if (appearance !== "editor") return tab;
  return (
    <div
      ref={wrapper}
      data-editor-value={props.value}
      data-dirty={dirty || undefined}
      className="relative flex min-w-0 shrink-0 items-center gap-1 rounded-control-sm"
      draggable={!!editor?.reorder && !props.disabled}
      onDragStart={(e) => {
        if (!editor?.reorder) return;
        editor.drag.current = props.value;
        e.dataTransfer.setData("text/plain", props.value);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragEnd={() => {
        if (editor) editor.drag.current = null;
      }}
      onDragOver={(e) => {
        if ((editor?.drag.current !== null && editor?.drag.current !== undefined)) e.preventDefault();
      }}
      onDrop={(e) => {
        if (!editor?.reorder || (editor.drag.current === null || editor.drag.current === undefined)) return;
        e.preventDefault();
        const from = editor.drag.current;
        editor.drag.current = null;
        if (from !== props.value) editor.reorder(from, props.value);
      }}
      onMouseDownCapture={(e) => {
        if (e.button === 1 && onClose && !props.disabled) e.preventDefault();
      }}
      onAuxClick={(e) => {
        if (e.button === 1 && onClose && !props.disabled) {
          e.preventDefault();
          close();
        }
      }}
      onKeyDownCapture={(e) => {
        if (props.disabled) return;
        if (
          e.altKey &&
          ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"].includes(e.key) &&
          editor?.reorder
        ) {
          e.preventDefault();
          e.stopPropagation();
          reorder(e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1);
        } else if (e.key === "Delete" && onClose) {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
      }}
    >
      {tab}
      {onClose && (
        <button
          aria-label={
            closeLabel ?? `Close ${typeof children === "string" ? children : props.value}`
          }
          type="button"
          disabled={props.disabled}
          className={editorTabAction}
          onClick={(e) => {
            e.stopPropagation();
            close();
          }}
        >
          <AppIcon name="x" />
        </button>
      )}
    </div>
  );
}

/**
 * The selected panel. UI SDK keeps the outgoing panel mounted while it ends; it is hidden in that
 * same commit, so the incoming panel takes its place with no frame where both stack.
 */
function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitivePanel>) {
  return (
    <TabsPrimitivePanel
      className={cn(
        "min-w-0 flex-1 rounded-sm focus-visible:outline-(length:--focus-ring-width) focus-visible:outline-offset-(--focus-ring-offset) focus-visible:outline-focus-ring focus-visible:outline-solid data-ending-style:hidden",
        className,
      )}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants };
