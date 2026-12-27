import { phrase, ui } from '@/locale/translate';
import { ChoiceField } from "@/components/common/ChoiceField";
import { Input } from "@/the-kit/components/ui/input";
import { Popover as BasePopover } from "@base-ui/react/popover";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clampColorChannel, hexToHsv, hexToRgb, hsvToHex, rgbToHex, type HsvColor } from "./colorValue";
import { ToolcraftSliderPrimitive } from "./SliderPrimitive";

interface ColorPickerPopoverProps {
  readonly color: string;
  readonly disabled?: boolean;
  readonly name: string;
  readonly onCancel: () => void;
  readonly onColorChange: (color: string) => void;
  readonly onCommit: () => void;
}

type ColorFormat = "hex" | "rgb" | "hsb";

function sameHsv(left: HsvColor, right: HsvColor): boolean {
  return left.h === right.h && left.s === right.s && left.v === right.v;
}

export function ColorPickerPopover({
  color,
  disabled = false,
  name,
  onCancel,
  onColorChange,
  onCommit,
}: ColorPickerPopoverProps) {
  const instructionsId = useId();
  const surfaceRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<ColorFormat>("hex");
  const [draft, setDraft] = useState<HsvColor>(() => hexToHsv(color));
  const [hexDraft, setHexDraft] = useState(color);

  useEffect(() => {
    if (draggingRef.current) return;
    const next = hexToHsv(color);
    setDraft((current) => sameHsv(current, next) ? current : next);
    setHexDraft(color);
  }, [color]);

  const update = (next: HsvColor, commit = false) => {
    setDraft(next);
    const nextHex = hsvToHex(next);
    setHexDraft(nextHex);
    onColorChange(nextHex);
    if (commit) onCommit();
  };

  const updateSurface = (event: PointerEvent<HTMLDivElement>, commit: boolean) => {
    const bounds = surfaceRef.current?.getBoundingClientRect();
    if (!bounds || bounds.width <= 0 || bounds.height <= 0) return;
    update({
      h: draft.h,
      s: clampColorChannel((event.clientX - bounds.left) / bounds.width, 0, 1),
      v: 1 - clampColorChannel((event.clientY - bounds.top) / bounds.height, 0, 1),
    }, commit);
  };

  const handleSurfaceKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 0.1 : 0.01;
    let next: HsvColor | null = null;
    if (event.key === "ArrowLeft") next = { ...draft, s: clampColorChannel(draft.s - step, 0, 1) };
    else if (event.key === "ArrowRight") next = { ...draft, s: clampColorChannel(draft.s + step, 0, 1) };
    else if (event.key === "ArrowDown") next = { ...draft, v: clampColorChannel(draft.v - step, 0, 1) };
    else if (event.key === "ArrowUp") next = { ...draft, v: clampColorChannel(draft.v + step, 0, 1) };
    else if (event.key === "Home") next = { ...draft, s: 0 };
    else if (event.key === "End") next = { ...draft, s: 1 };
    if (!next) return;
    event.preventDefault();
    update(next, true);
  };

  const rgb = hexToRgb(color);
  const hsb = [Math.round(draft.h), Math.round(draft.s * 100), Math.round(draft.v * 100)] as const;
  const channels = format === "rgb" ? rgb : hsb;
  const channelMax = format === "rgb" ? [255, 255, 255] : [360, 100, 100];

  return (
    <BasePopover.Root
      open={open}
      onOpenChange={(nextOpen, eventDetails) => {
        setOpen(nextOpen);
        if (!nextOpen) {
          if (eventDetails.reason === "escape-key") onCancel();
          else onCommit();
        }
      }}
    >
      <BasePopover.Trigger
        type="button"
        disabled={disabled}
        aria-label={ui(`${name} swatch`)}
        className="group relative min-h-9 cursor-pointer border-r border-foreground/10 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-signal disabled:cursor-not-allowed"
      >
        <span
          aria-hidden="true"
          data-color={color}
          className="absolute inset-1 rounded border border-foreground/10"
          style={{ backgroundColor: color }}
        />
      </BasePopover.Trigger>
      <BasePopover.Portal>
        <BasePopover.Positioner side="bottom" align="start" sideOffset={6} className="z-[80]">
          <BasePopover.Popup
            aria-label={ui(`${name} color picker`)}
            data-toolcraft-color-picker={name}
            className="w-[236px] overflow-hidden rounded-lg border border-foreground/15 bg-surface-panel text-foreground shadow-2xl outline-none"
          >
            <div
              ref={surfaceRef}
              role="group"
              tabIndex={disabled ? -1 : 0}
              aria-label={ui(`${name} saturation and brightness`)}
              aria-describedby={instructionsId}
              className="relative aspect-square w-full touch-none overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-signal"
              style={{ backgroundColor: hsvToHex({ h: draft.h, s: 1, v: 1 }) }}
              onKeyDown={handleSurfaceKey}
              onPointerDown={(event) => {
                if (disabled) return;
                draggingRef.current = true;
                event.currentTarget.setPointerCapture(event.pointerId);
                updateSurface(event, false);
              }}
              onPointerMove={(event) => {
                if (draggingRef.current) updateSurface(event, false);
              }}
              onPointerUp={(event) => {
                if (!draggingRef.current) return;
                draggingRef.current = false;
                updateSurface(event, true);
                event.currentTarget.releasePointerCapture(event.pointerId);
              }}
              onPointerCancel={() => {
                draggingRef.current = false;
                onCancel();
              }}
            >
              <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-foreground to-transparent" />
              <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-background to-transparent" />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground shadow-md"
                style={{ left: `${draft.s * 100}%`, top: `${(1 - draft.v) * 100}%`, backgroundColor: color }}
              />
            </div>
            <p id={instructionsId} className="sr-only">
              {phrase("Arrow keys change saturation and brightness. Hold Shift for larger steps.")}
            </p>

            <div className="space-y-2 border-t border-foreground/8 px-3 py-2.5">
              <span className="text-xs font-semibold text-muted-foreground">{phrase("Hue")}</span>
              <div className="rounded-full bg-[linear-gradient(to_right,#ff0000,#ffff00,#00ff00,#00ffff,#0000ff,#ff00ff,#ff0000)] px-0">
                <ToolcraftSliderPrimitive
                  min={0}
                  max={360}
                  step={1}
                  names={[`${name} hue`]}
                  values={[Math.round(draft.h)]}
                  valueTexts={[`${Math.round(draft.h)}°`]}
                  showFill={false}
                  onValueChange={(values) => update({ ...draft, h: values[0] ?? draft.h })}
                  onValueCommit={() => onCommit()}
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 border-t border-foreground/8 px-2 py-3">
              <ChoiceField
                aria-label={ui(`${name} color format`)}
                value={format}
                onValueChange={(nextValue) => setFormat(nextValue as ColorFormat)}

              >
                <option value="hex">Hex</option>
                <option value="rgb">RGB</option>
                <option value="hsb">HSB</option>
              </ChoiceField>
              {format === "hex" ? (
                <Input
                  type="text"
                  aria-label={ui(`${name} picker hex`)}
                  value={hexDraft}
                  onChange={(event) => setHexDraft(event.currentTarget.value.toUpperCase())}
                  onBlur={() => {
                    const valid = /^#[\da-f]{6}$/iu.test(hexDraft) ? hexDraft.toUpperCase() : color;
                    setHexDraft(valid);
                    if (valid !== color) {
                      setDraft(hexToHsv(valid));
                      onColorChange(valid);
                    }
                    onCommit();
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.currentTarget.blur();
                    else if (event.key === "Escape") {
                      setHexDraft(color);
                      event.currentTarget.blur();
                    }
                  }}
                  className="min-w-0 w-full"
                />
              ) : channels.map((value, index) => (
                <Input
                  key={index}
                  type="number"
                  aria-label={ui(`${name} ${format.toUpperCase()} channel ${index + 1}`)}
                  min={0}
                  max={channelMax[index]}
                  value={value}
                  onChange={(event) => {
                    const next = [...channels] as [number, number, number];
                    next[index] = clampColorChannel(Number(event.currentTarget.value), 0, channelMax[index]!);
                    const nextHex = format === "rgb"
                      ? rgbToHex(next[0], next[1], next[2])
                      : hsvToHex({ h: next[0], s: next[1] / 100, v: next[2] / 100 });
                    setDraft(hexToHsv(nextHex));
                    onColorChange(nextHex);
                  }}
                  onBlur={onCommit}
                  className="min-w-0 w-full"
                />
              ))}
            </div>
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
