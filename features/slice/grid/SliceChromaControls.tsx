import { phrase, ui } from '@/locale/translate';
import { Button } from "@/the-kit/components/ui/button";
import { Checkbox } from "@/the-kit/components/ui/checkbox";
import React, { useEffect, useId, useState } from "react";
import { Pipette, RotateCcw, Sparkles } from "lucide-react";
import { ColorControl, SliderControl } from "../../../components/toolcraft";

import type { SliceGridController } from "./useSliceGridController";

interface SliceChromaControlsProps {
  readonly controller: SliceGridController;
  readonly eyedropperActive?: boolean;
  readonly onEyedropperActiveChange?: (active: boolean) => void;
}

type ChromaDraft = SliceGridController["chroma"];

function sameChroma(left: ChromaDraft, right: ChromaDraft): boolean {
  return left.enabled === right.enabled && left.color === right.color &&
    left.tolerance === right.tolerance && left.smoothness === right.smoothness &&
    left.spill === right.spill;
}

export const SliceChromaControls: React.FC<SliceChromaControlsProps> = ({
  controller,
  eyedropperActive = false,
  onEyedropperActiveChange,
}) => {
  const id = useId();
  const [draft, setDraft] = useState<ChromaDraft>(controller.chroma);
  const disabled = controller.sourceDimensions === null;
  const canReset = !sameChroma(draft, {
    enabled: false,
    color: "#00ff00",
    tolerance: 0,
    smoothness: 0,
    spill: 0,
  });

  useEffect(() => {
    setDraft(controller.chroma);
  }, [
    controller.chroma.color,
    controller.chroma.enabled,
    controller.chroma.smoothness,
    controller.chroma.spill,
    controller.chroma.tolerance,
  ]);

  const commit = <K extends keyof ChromaDraft>(key: K, value: ChromaDraft[K]): void => {
    const next = { ...draft, [key]: value } as ChromaDraft;
    const setter = {
      enabled: controller.setChromaEnabled,
      color: controller.setChromaColor,
      tolerance: controller.setChromaTolerance,
      smoothness: controller.setChromaSmoothness,
      spill: controller.setChromaSpill,
    }[key] as (nextValue: ChromaDraft[K]) => boolean;
    if (setter(value)) {
      setDraft(next);
      return;
    }
    setDraft(controller.chroma);
  };

  const commitColor = (value: string): void => {
    commit("color", value.toLowerCase());
  };

  const updateSlider = (key: "tolerance" | "smoothness" | "spill", value: number): void => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const commitSlider = (key: "tolerance" | "smoothness" | "spill", value: number): void => {
    commit(key, value);
  };

  const summary = draft.enabled
    ? `On · ${draft.color} · tolerance ${draft.tolerance}% · smooth ${draft.smoothness}% · spill ${draft.spill}%`
    : "Chroma key off";

  return (
    <fieldset
      className="space-y-3 border-t border-foreground/6 pt-3"
      disabled={disabled}
      data-slice-chroma-controls=""
      data-chroma-enabled={draft.enabled ? "true" : "false"}
      data-chroma-color={draft.color}
      data-chroma-tolerance={draft.tolerance}
      data-chroma-smoothness={draft.smoothness}
      data-chroma-spill={draft.spill}
    >
      <legend className="sr-only">{phrase("Chroma key")}</legend>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles size={13} className="shrink-0 text-muted-foreground" aria-hidden="true" />
          <h3 className="studio-section-label">{phrase("Chroma key")}</h3>
        </div>
        <Button variant="secondary"
          type="button"
          disabled={disabled || !canReset}
          aria-label={phrase("Reset chroma settings")}
          onClick={() => {
            if (controller.resetChroma()) setDraft({
              enabled: false,
              color: "#00ff00",
              tolerance: 0,
              smoothness: 0,
              spill: 0,
            });
          }}
          className="inline-flex min-h-8 items-center gap-1.5 px-2.5 text-xs disabled:cursor-not-allowed disabled:opacity-35"
        >
          <RotateCcw size={11} aria-hidden="true" /> {phrase("Reset")}
        </Button>
      </div>

      <label className="flex items-center justify-between gap-3 rounded-lg border border-foreground/5 bg-background/20 px-3 py-2.5 text-xs font-bold text-muted-foreground">
        <span>{phrase("Enable chroma removal")}</span>
        <Checkbox

          aria-label={phrase("Enable chroma removal")}
          checked={draft.enabled}
          onCheckedChange={(checked) => commit("enabled", checked)}

        />
      </label>

      <ColorControl
        allowShortHex={false}
        name="Chroma key color"
        hex={draft.color}
        disabled={disabled}
        invalidMessage={phrase("Use a six-digit hex color, for example #00FF00.")}
        onValueChange={({ hex }) => {
          setDraft((current) => ({ ...current, color: hex.toLowerCase() }));
        }}
        onValueCommit={({ hex }) => commitColor(hex)}
      />

      <Button variant={eyedropperActive ? "default" : "secondary"} size="sm"
        type="button"
        disabled={disabled || !onEyedropperActiveChange}
        aria-label={ui(eyedropperActive ? "Cancel canvas color picker" : "Pick color from canvas")}
        aria-pressed={eyedropperActive}
        onClick={() => onEyedropperActiveChange?.(!eyedropperActive)}
        className="min-h-9 w-full"
      >
        <Pipette size={13} aria-hidden="true" /> {ui(eyedropperActive ? "Cancel picker" : "Pick from canvas")}
      </Button>
      {eyedropperActive ? (
        <p role="status" className="text-xs leading-4 text-signal-text" data-eyedropper-status="active">
          {phrase("Click a source pixel to sample its color. Press Escape to cancel.")}
        </p>
      ) : null}

      {([
        ["tolerance", "Tolerance", draft.tolerance],
        ["smoothness", "Smoothness", draft.smoothness],
        ["spill", "Spill suppression", draft.spill],
      ] as const).map(([key, label, value]) => (
        <SliderControl
          key={key}
          id={`${id}-${key}`}
          ariaDescribedBy={`${id}-summary`}
          name={label}
          min={0}
          max={100}
          step={1}
          unit="%"
          baseValue={0}
          value={value}
          disabled={disabled}
          onValueChange={(next) => updateSlider(key, next)}
          onValueCommit={(next) => commitSlider(key, next)}
        />
      ))}

      <div
        id={`${id}-summary`}
        aria-label={phrase("Chroma preview summary")}
        aria-live="polite"
        aria-atomic="true"
        className="rounded-md border border-foreground/6 bg-background/20 px-2.5 py-2 font-mono text-xs text-muted-foreground"
      >
        {ui(disabled ? "No source" : summary)}
      </div>
    </fieldset>
  );
};

export default SliceChromaControls;
