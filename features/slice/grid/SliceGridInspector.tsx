import { phrase, ui } from '@/locale/translate';
import { Input } from "@/the-kit/components/ui/input";
import { Button } from "@/the-kit/components/ui/button";
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Grid3X3,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
  Scissors,
} from "lucide-react";
import { SliderControl } from "../../../components/toolcraft";

import type { GridLayoutValidationIssue } from "./gridLayoutDraft";
import type { SliceGridController } from "./useSliceGridController";
import SliceChromaControls from "./SliceChromaControls";
import SlicePixelControls from "./SlicePixelControls";

export interface SliceGridInspectorProps {
  readonly controller: SliceGridController;
  readonly eyedropperActive?: boolean;
  readonly onEyedropperActiveChange?: (active: boolean) => void;
  readonly showChromaControls?: boolean;
}

function issueFor(
  issues: readonly GridLayoutValidationIssue[],
  path: "layout.manual.rows" | "layout.manual.cols",
): GridLayoutValidationIssue | null {
  return issues.find((issue) => issue.path === path || issue.path === "layout.manual") ?? null;
}

export const SliceGridInspector: React.FC<SliceGridInspectorProps> = ({
  controller,
  eyedropperActive,
  onEyedropperActiveChange,
  showChromaControls = true,
}) => {
  const id = useId();
  const rowsError = issueFor(controller.validationIssues, "layout.manual.rows");
  const colsError = issueFor(controller.validationIssues, "layout.manual.cols");
  const retryRef = useRef<HTMLButtonElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const restoreRetryFocusRef = useRef(false);
  const [cropDraft, setCropDraft] = useState(() => ({
    threshold: controller.cropPreview.threshold,
    padding: controller.cropPreview.padding,
  }));

  useEffect(() => {
    setCropDraft({
      threshold: controller.cropPreview.threshold,
      padding: controller.cropPreview.padding,
    });
  }, [controller.cropPreview.padding, controller.cropPreview.threshold]);

  useLayoutEffect(() => {
    if (controller.status === "error") {
      retryRef.current?.focus({ preventScroll: true });
      return;
    }
    if (!restoreRetryFocusRef.current) return;
    statusRef.current?.focus({ preventScroll: true });
    if (controller.status === "detected" || controller.status === "fallback") {
      restoreRetryFocusRef.current = false;
    }
  }, [controller.status]);

  const detected = controller.detectedLayout;
  const cells = detected ? detected.rows * detected.cols : 0;
  const cropDisabled = controller.sourceDimensions === null;
  const cropCanReset = cropDraft.threshold !== 0 || cropDraft.padding !== 0;
  const commitCropThreshold = (value: number): boolean => {
    const accepted = controller.setCropThreshold(value);
    setCropDraft(accepted
      ? (current) => ({ ...current, threshold: value })
      : {
          threshold: controller.cropPreview.threshold,
          padding: controller.cropPreview.padding,
        });
    return accepted;
  };
  const commitCropPadding = (value: number): boolean => {
    const accepted = controller.setCropPadding(value);
    setCropDraft(accepted
      ? (current) => ({ ...current, padding: value })
      : {
          threshold: controller.cropPreview.threshold,
          padding: controller.cropPreview.padding,
        });
    return accepted;
  };

  return (
    <aside
      className="flex h-full min-h-0 flex-col overflow-hidden bg-surface-panel"
      aria-label={phrase("Slice grid inspector")}
      data-slice-grid-inspector=""
      data-grid-inference-origin={controller.detectedLayout?.origin ?? "none"}
      data-grid-recipe-mode={controller.recipe.layout.mode}
      data-grid-manual-draft={`${controller.recipeState.manual.rows}x${controller.recipeState.manual.cols}`}
      data-grid-recipe-layout={controller.recipe.layout.mode === "manual"
        ? `${controller.recipe.layout.rows}x${controller.recipe.layout.cols}`
        : "auto"}
      data-grid-crop-threshold={cropDraft.threshold}
      data-grid-crop-padding={cropDraft.padding}
      data-grid-crop-enabled={cropDraft.threshold > 0 ? "true" : "false"}
    >
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-foreground/8 bg-surface-elevated/95 px-3">
        <Grid3X3 size={14} className="text-muted-foreground" aria-hidden="true" />
        <h2 className="text-xs font-semibold tracking-wide text-foreground">{phrase("Grid")}</h2>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3 custom-scrollbar">
        <fieldset className="space-y-2">
          <legend className="studio-section-label">{phrase("Layout")}</legend>
          <div
            role="radiogroup"
            aria-label={phrase("Grid layout mode")}
            className="grid grid-cols-2 gap-1 rounded-md border border-foreground/8 bg-background/20 p-0.5"
          >
            {(["auto", "manual"] as const).map((mode) => (
              <label
                key={mode}
                className={`cursor-pointer rounded px-3 py-1.5 text-center text-xs font-semibold transition-colors focus-within:ring-2 focus-within:ring-signal ${
                  controller.draft.mode === mode
                    ? "bg-signal text-signal-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
                }`}
              >
                <input
                  type="radio"
                  name={`${id}-mode`}
                  value={mode}
                  checked={controller.draft.mode === mode}
                  onChange={() => controller.setMode(mode)}
                  className="sr-only"
                />
                {ui(mode === "auto" ? "Auto" : "Manual")}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="space-y-2 border-t border-foreground/6 pt-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="studio-section-label">{phrase("Manual")}</h3>
            {controller.sourceDimensions && (
              <span className="font-mono text-xs text-muted-foreground/70">
                {controller.sourceDimensions.width} × {controller.sourceDimensions.height}px
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1.5 text-xs font-bold text-muted-foreground" htmlFor={`${id}-rows`}>
              {phrase("Rows")}
              <Input
                id={`${id}-rows`}
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={controller.manualRowsInput}
                disabled={controller.draft.mode !== "manual"}
                aria-invalid={rowsError ? "true" : undefined}
                aria-describedby={rowsError ? `${id}-rows-error` : undefined}
                onChange={(event) => controller.setManualRowsInput(event.currentTarget.value)}
                className="min-w-0 w-full"
              />
              {rowsError && (
                <span id={`${id}-rows-error`} className="block font-normal leading-snug text-destructive-text">
                  {ui(rowsError.message)}
                </span>
              )}
            </label>
            <label className="space-y-1.5 text-xs font-bold text-muted-foreground" htmlFor={`${id}-cols`}>
              {phrase("Columns")}
              <Input
                id={`${id}-cols`}
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={controller.manualColsInput}
                disabled={controller.draft.mode !== "manual"}
                aria-invalid={colsError ? "true" : undefined}
                aria-describedby={colsError ? `${id}-cols-error` : undefined}
                onChange={(event) => controller.setManualColsInput(event.currentTarget.value)}
                className="min-w-0 w-full"
              />
              {colsError && (
                <span id={`${id}-cols-error`} className="block font-normal leading-snug text-destructive-text">
                  {ui(colsError.message)}
                </span>
              )}
            </label>
          </div>
        </div>

        <fieldset className="space-y-3 border-t border-foreground/6 pt-3" disabled={cropDisabled}>
          <legend className="sr-only">{phrase("Crop")}</legend>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Scissors size={13} className="shrink-0 text-muted-foreground" aria-hidden="true" />
              <h3 className="studio-section-label">{phrase("Crop")}</h3>
            </div>
            <Button variant="secondary"
              type="button"
              disabled={cropDisabled || !cropCanReset}
              onClick={() => {
                setCropDraft(controller.resetCrop()
                  ? { threshold: 0, padding: 0 }
                  : {
                      threshold: controller.cropPreview.threshold,
                      padding: controller.cropPreview.padding,
                    });
              }}
              className="inline-flex min-h-8 items-center gap-1.5 px-2.5 text-xs disabled:cursor-not-allowed disabled:opacity-35"
            >
              <RotateCcw size={11} aria-hidden="true" /> {phrase("Reset")}
            </Button>
          </div>

          <SliderControl
            id={`${id}-crop-threshold`}
            ariaDescribedBy={`${id}-crop-summary`}
            name="Alpha threshold"
            min={0}
            max={100}
            step={1}
            unit="%"
            baseValue={0}
            value={cropDraft.threshold}
            valueLabel={cropDraft.threshold === 0 ? "Off" : undefined}
            disabled={cropDisabled}
            onValueChange={(threshold) => setCropDraft((current) => ({ ...current, threshold }))}
            onValueCommit={commitCropThreshold}
          />

          <SliderControl
            id={`${id}-crop-padding`}
            ariaDescribedBy={`${id}-crop-summary`}
            name="Padding"
            min={0}
            max={100}
            step={1}
            unit="px"
            baseValue={0}
            value={cropDraft.padding}
            disabled={cropDisabled}
            onValueChange={(padding) => setCropDraft((current) => ({ ...current, padding }))}
            onValueCommit={commitCropPadding}
          />

          <div
            id={`${id}-crop-summary`}
            aria-label={phrase("Crop preview summary")}
            aria-live="polite"
            aria-atomic="true"
            className="rounded-md border border-foreground/6 bg-background/20 px-2.5 py-2 font-mono text-xs text-muted-foreground"
          >
            {controller.cropPreview.cellCount === 0
              ? "Crop waits until the source grid is ready."
              : cropDraft.threshold > 0
                ? `${controller.cropPreview.cellCount} ${controller.cropPreview.cellCount === 1 ? "cell" : "cells"} use ${cropDraft.threshold}% alpha threshold · ${cropDraft.padding}px pad · Reduction is measured after processing.`
                : `Auto crop is off · ${controller.cropPreview.cellCount} ${controller.cropPreview.cellCount === 1 ? "cell" : "cells"}`}
          </div>
        </fieldset>

        {showChromaControls ? (
          <SliceChromaControls
            controller={controller}
            eyedropperActive={eyedropperActive}
            onEyedropperActiveChange={onEyedropperActiveChange}
          />
        ) : null}

        <SlicePixelControls controller={controller} />

        <div
          ref={statusRef}
          role={controller.status === "error" ? "alert" : "status"}
          aria-label={ui(controller.status === "error" ? "Grid detection error" : "Grid detection status")}
          tabIndex={-1}
          aria-live={controller.status === "error" ? "assertive" : "polite"}
          aria-atomic="true"
          data-grid-inference-origin={controller.detectedLayout?.origin ?? "none"}
          className={`rounded-xl border p-3 outline-none focus-visible:ring-2 focus-visible:ring-signal ${
            controller.status === "error"
              ? "space-y-3 border-destructive/30 bg-destructive/10"
              : controller.status === "fallback"
                ? "border-warning/25 bg-warning/10"
                : "border-foreground/5 bg-background/20"
          }`}
        >
          {controller.status === "error" ? (
            <>
            <div className="flex gap-2">
              <AlertTriangle size={15} className="mt-0.5 shrink-0 text-destructive-text" aria-hidden="true" />
              <p className="text-xs leading-relaxed text-destructive-text">{ui(controller.errorMessage)}</p>
            </div>
            <Button variant="ghost"
              ref={retryRef}
              type="button"
              onClick={() => {
                restoreRetryFocusRef.current = true;
                controller.retry();
              }}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs text-destructive-text"
            >
              <RefreshCw size={12} aria-hidden="true" /> {phrase("Retry detection")}
            </Button>
            </>
          ) : (
            <>
            {controller.status === "detecting" ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <LoaderCircle size={14} className="animate-spin text-signal-text" aria-hidden="true" />
                {phrase("Detecting grid…")}
              </div>
            ) : controller.status === "fallback" ? (
              <div className="flex items-center gap-2 text-xs text-warning-text">
                <AlertTriangle size={14} className="shrink-0 text-warning-text" aria-hidden="true" />
                {phrase("Safe 1 × 1 fallback")}
              </div>
            ) : controller.status === "detected" && detected ? (
              <div className="flex items-center gap-2 text-xs text-foreground">
                <CheckCircle2 size={14} className="shrink-0 text-success-text" aria-hidden="true" />
                <span>
                  {phrase("Detected")} {detected.rows} {phrase("rows ×")} {detected.cols} {phrase("columns (")}{cells} {phrase("cells)")}
                </span>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">{phrase("No source")}</p>
            )}
            </>
          )}
        </div>
      </div>
    </aside>
  );
};

export default SliceGridInspector;
