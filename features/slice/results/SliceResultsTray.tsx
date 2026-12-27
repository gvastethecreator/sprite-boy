import { phrase, ui } from '@/locale/translate';
import { Button } from "@/the-kit/components/ui/button";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Info, Play, RefreshCw, Square, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import type { StagedGridResultsController } from "./useStagedGridResults";
import type { StagedGridResultOutput } from "./stagedGridResults";

export interface SliceResultsTrayProps {
  readonly controller: StagedGridResultsController;
}

/** Keep the tray bounded even when an auto-detected sheet contains thousands of cells. */
export const STAGED_OUTPUT_PAGE_SIZE = 48;

function statusLabel(controller: StagedGridResultsController): string {
  switch (controller.state.status) {
    case "processing": return controller.state.progress
      ? `Processing ${controller.state.progress.stage} · ${Math.round(controller.state.progress.ratio * 100)}%`
      : "Preparing slices…";
    case "succeeded": return `${controller.state.summary?.outputCount ?? 0} staged slices ready`;
    case "failed": return controller.state.error?.message ?? "Processing failed.";
    case "cancelled": return "Processing cancelled.";
    default: return controller.canProcess ? "Ready to process the current recipe." : "Load a validated source to process slices.";
  }
}

function warningLabel(warning: string): string {
  switch (warning) {
    case "empty-output": return "Empty cells were kept in row-major order.";
    case "grid-detection-fallback": return "Automatic detection used a safe fallback layout.";
    case "pixel-size-clamped": return "Pixel size was clamped to the safe source limit.";
    case "palette-reduced": return "The palette was reduced to the colors present in the output.";
    default: return "The worker reported a processing warning.";
  }
}

function OutputPreview({
  output,
  selected,
  onSelect,
}: {
  readonly output: StagedGridResultOutput;
  readonly selected: boolean;
  readonly onSelect: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = output.surface.width;
    canvas.height = output.surface.height;
    let context: CanvasRenderingContext2D | null = null;
    try {
      context = canvas.getContext("2d", { alpha: true });
    } catch {
      return;
    }
    if (!context) return;
    context.imageSmoothingEnabled = false;
    try {
      context.putImageData(
        new ImageData(
          new Uint8ClampedArray(output.surface.pixels),
          output.surface.width,
          output.surface.height,
        ),
        0,
        0,
      );
    } catch {
      context.clearRect(0, 0, output.surface.width, output.surface.height);
    }
  }, [output]);

  return (
    <Button variant="secondary"
      type="button"
      aria-label={ui(`Slice ${output.index + 1}, ${output.surface.width} by ${output.surface.height}${output.contentBounds === null ? ", empty" : ""}`)}
      aria-pressed={selected}
      onClick={onSelect}
      className={[
        "group flex w-[82px] shrink-0 flex-col gap-1 rounded-lg border p-1.5 text-left transition",
        selected
          ? "border-signal bg-signal/10 ring-2 ring-signal/30"
          : "border-foreground/10 bg-secondary/70 hover:border-foreground/25 hover:bg-foreground/5",
      ].join(" ")}
    >
      <span className="relative block aspect-square overflow-hidden rounded-md border border-foreground/10 bg-checkered">
        <canvas ref={canvasRef} className="block h-full w-full [image-rendering:pixelated]" aria-hidden="true" />
        {output.contentBounds === null ? (
          <span className="absolute inset-x-0 bottom-0 bg-background/65 px-1 py-0.5 text-center text-ui font-medium text-muted-foreground">
            {phrase("Empty")}
          </span>
        ) : null}
      </span>
      <span className="truncate font-mono text-xs font-bold text-muted-foreground">#{output.index + 1}</span>
    </Button>
  );
}

function StatusIcon({ status }: { readonly status: string }): ReactNode {
  if (status === "succeeded") return <CheckCircle2 size={14} aria-hidden="true" className="text-success-text" />;
  if (status === "failed" || status === "cancelled") return <AlertTriangle size={14} aria-hidden="true" className="text-warning-text" />;
  if (status === "processing") return <RefreshCw size={14} aria-hidden="true" className="animate-spin text-signal-text" />;
  return <Info size={14} aria-hidden="true" className="text-muted-foreground" />;
}

export function SliceResultsTray({ controller }: SliceResultsTrayProps) {
  const { state } = controller;
  const [page, setPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(state.outputs.length / STAGED_OUTPUT_PAGE_SIZE));
  useEffect(() => {
    const selectedPage = state.selectedIndex === null
      ? null
      : Math.floor(state.selectedIndex / STAGED_OUTPUT_PAGE_SIZE);
    setPage((current) => {
      const next = selectedPage ?? Math.min(current, pageCount - 1);
      return Math.max(0, Math.min(next, pageCount - 1));
    });
  }, [pageCount, state.selectedIndex]);
  const selected = state.selectedIndex === null ? null : state.outputs[state.selectedIndex] ?? null;
  const warnings = state.summary?.warnings ?? [];
  const isProcessing = state.status === "processing";
  const canRetry = (state.status === "failed" || state.status === "cancelled") &&
    (state.error?.retryable ?? true) && controller.canProcess;
  const pageStart = page * STAGED_OUTPUT_PAGE_SIZE;
  const visibleOutputs = state.outputs.slice(pageStart, pageStart + STAGED_OUTPUT_PAGE_SIZE);
  const pageEnd = Math.min(state.outputs.length, pageStart + visibleOutputs.length);

  return (
    <section
      aria-label={phrase("Staged slice results")}
      data-slice-results-tray=""
      className="shrink-0 border-t border-foreground/8 bg-surface-panel px-3 py-2 shadow-[0_-8px_20px_rgba(0,0,0,0.18)]"
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <StatusIcon status={state.status} />
          <p role="status" aria-live="polite" className="min-w-0 truncate text-xs font-semibold text-foreground">
            {ui(statusLabel(controller))}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {isProcessing ? (
            <Button variant="ghost"
              type="button"
              aria-label={phrase("Cancel")}
              onClick={controller.cancel}
              className="inline-flex min-h-8 items-center gap-1.5 px-2.5 py-1.5 text-xs text-warning-text"
            >
              <Square size={11} aria-hidden="true" />
              {phrase("Cancel")}
            </Button>
          ) : canRetry ? (
            <Button variant="secondary"
              type="button"
              aria-label={phrase("Retry")}
              onClick={() => void controller.retry()}
              className="inline-flex min-h-8 items-center gap-1.5 px-2.5 py-1.5 text-xs"
            >
              <RefreshCw size={11} aria-hidden="true" />
              {phrase("Retry")}
            </Button>
          ) : null}
          <Button variant="ghost"
            type="button"
            aria-label={ui(state.status === "succeeded" ? "Process again" : "Process slices")}
            disabled={!controller.canProcess || isProcessing}
            onClick={() => void controller.process()}
            className="inline-flex min-h-8 items-center gap-1.5 px-2.5 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Play size={11} aria-hidden="true" />
            {ui(state.status === "succeeded" ? "Process again" : "Process slices")}
          </Button>
          {state.status === "succeeded" && controller.commit ? (
            <Button variant="ghost"
              type="button"
              aria-label={phrase("Commit slices")}
              onClick={() => void controller.commit?.()}
              className="inline-flex min-h-8 items-center gap-1.5 px-2.5 py-1.5 text-xs text-success-text"
            >
              {phrase("Commit slices")}
            </Button>
          ) : null}
          {state.outputs.length > 0 ? (
            <Button variant="secondary"
              type="button"
              aria-label={phrase("Clear")}
              onClick={controller.clear}
              className="inline-flex min-h-8 items-center gap-1.5 px-2.5 py-1.5 text-xs"
            >
              <Trash2 size={11} aria-hidden="true" />
              {phrase("Clear")}
            </Button>
          ) : null}
        </div>
      </div>
      {state.error && !isProcessing ? (
        <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-warning-text">
          <AlertTriangle size={11} aria-hidden="true" />
          {ui(state.error.message)}
        </p>
      ) : null}
      {state.outputs.length > 0 ? (
        <>
          <div className="mt-2 flex min-w-0 gap-2 overflow-x-auto pb-1" aria-label={phrase("Staged slice outputs")} data-visible-output-count={visibleOutputs.length}>
            {visibleOutputs.map((output) => (
              <OutputPreview
                key={output.index}
                output={output}
                selected={output.index === state.selectedIndex}
                onSelect={() => controller.select(output.index)}
              />
            ))}
          </div>
          {pageCount > 1 ? (
            <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-xs text-muted-foreground" aria-label={phrase("Staged output pages")}>
              <span>{phrase("Showing")} {pageStart + 1}–{ui(pageEnd)} {phrase("of")} {state.outputs.length}</span>
              <div className="flex items-center gap-1">
                <Button variant="secondary"
                  type="button"
                  aria-label={phrase("Previous output page")}
                  disabled={page === 0}
                  onClick={() => setPage((current) => Math.max(0, current - 1))}
                  className="inline-flex min-h-6 items-center px-1.5 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft size={11} aria-hidden="true" />
                </Button>
                <span aria-live="polite">{phrase("Page")} {page + 1} {phrase("of")} {ui(pageCount)}</span>
                <Button variant="secondary"
                  type="button"
                  aria-label={phrase("Next output page")}
                  disabled={page >= pageCount - 1}
                  onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
                  className="inline-flex min-h-6 items-center px-1.5 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight size={11} aria-hidden="true" />
                </Button>
              </div>
            </div>
          ) : null}
          <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-muted-foreground">
            <span>{ui(state.summary?.outputCount ?? 0)} {phrase("outputs")}</span>
            <span>{ui(state.summary?.outputPixelCount ?? 0)} {phrase("pixels")}</span>
            <span>{Math.round((state.summary?.cropReductionRatio ?? 0) * 100)}{phrase("% crop reduction")}</span>
            {selected ? <span>{phrase("Selected #")}{selected.index + 1} · {selected.surface.width}×{selected.surface.height}</span> : null}
          </div>
          {warnings.length > 0 ? (
            <ul className="mt-1.5 flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-xs text-warning-text" aria-label={phrase("Processing tips")}>
              {warnings.map((warning) => <li key={warning}>{ui(warningLabel(warning))}</li>)}
            </ul>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

export default SliceResultsTray;
