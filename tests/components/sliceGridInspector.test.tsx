import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import SlicerTools from "../../components/panels/left/SlicerTools";
import { SliceGridInspector } from "../../features/slice/grid/SliceGridInspector";
import type {
  EffectiveGridLayout,
  SliceGridController,
} from "../../features/slice/grid/useSliceGridController";
import { createDefaultSliceGridRecipeState } from "../../features/slice/grid/gridRecipeState";
import { AppMode } from "../../types";

const DETECTED: EffectiveGridLayout = Object.freeze({
  origin: "detected",
  rows: 2,
  cols: 4,
  cells: Object.freeze([]),
  warnings: Object.freeze([]),
  recipeLayout: Object.freeze({ mode: "auto" as const }),
});

function controller(overrides: Partial<SliceGridController> = {}): SliceGridController {
  const recipeState = createDefaultSliceGridRecipeState("asset-grid", { width: 80, height: 40 });
  return {
    sourceDimensions: { width: 80, height: 40 },
    draft: { mode: "auto", manual: { rows: 3, cols: 5 } },
    manualRowsInput: "3",
    manualColsInput: "5",
    validationIssues: [],
    status: "detected",
    detectedLayout: DETECTED,
    effectiveLayout: DETECTED,
    recipeState,
    recipe: recipeState.recipe,
    errorMessage: null,
    cropPreview: { enabled: false, threshold: 0, padding: 0, cellCount: 8 },
    chroma: recipeState.recipe.chroma,
    pixel: recipeState.recipe.pixel,
    setMode: vi.fn(),
    setManualRowsInput: vi.fn(),
    setManualColsInput: vi.fn(),
    setCropThreshold: vi.fn(() => true),
    setCropPadding: vi.fn(() => true),
    resetCrop: vi.fn(() => true),
    setChromaEnabled: vi.fn(() => true),
    setChromaColor: vi.fn(() => true),
    setChromaTolerance: vi.fn(() => true),
    setChromaSmoothness: vi.fn(() => true),
    setChromaSpill: vi.fn(() => true),
    resetChroma: vi.fn(() => true),
    setPixelEnabled: vi.fn(() => true),
    setPixelSize: vi.fn(() => true),
    setPixelQuantize: vi.fn(() => true),
    setPixelColors: vi.fn(() => true),
    setPixelPalette: vi.fn(() => true),
    setPixelAutoPalette: vi.fn(() => true),
    setPixelFixedPalette: vi.fn(() => true),
    resetPixel: vi.fn(() => true),
    retry: vi.fn(),
    ...overrides,
  };
}

function RetryHarness({ outcome }: { readonly outcome: "detected" | "fallback" }) {
  const [status, setStatus] = useState<"error" | "detecting" | "detected" | "fallback">("error");
  const outcomeLayout = outcome === "fallback"
    ? { ...DETECTED, origin: "fallback" as const, rows: 1, cols: 1 }
    : DETECTED;
  return (
    <>
      <SliceGridInspector controller={controller({
        status,
        detectedLayout: status === "detected" || status === "fallback" ? outcomeLayout : null,
        effectiveLayout: status === "detected" || status === "fallback" ? outcomeLayout : null,
        errorMessage: status === "error" ? "Grid detection could not analyze this source." : null,
        retry: () => setStatus("detecting"),
      })} />
      {status === "detecting" && (
        <button type="button" onClick={() => setStatus(outcome)}>Resolve inference</button>
      )}
    </>
  );
}

describe("SliceGridInspector (G2-03)", () => {
  it("announces detected layout and exposes an accessible auto/manual radiogroup", () => {
    const value = controller();
    render(<SliceGridInspector controller={value} />);

    expect(screen.getByRole("complementary", { name: "Slice grid inspector" })).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Grid layout mode" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Auto" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Manual" })).toBeEnabled();
    expect(screen.getByRole("status")).toHaveTextContent(/Detected 2 rows × 4 columns \(8 cells\)/i);

    fireEvent.click(screen.getByRole("radio", { name: "Manual" }));
    expect(value.setMode).toHaveBeenCalledWith("manual");
  });

  it("keeps Manual available during detection and reports the safe 1x1 fallback", () => {
    const view = render(<SliceGridInspector controller={controller({
      status: "detecting",
      detectedLayout: null,
      effectiveLayout: null,
    })} />);
    expect(screen.getByRole("status")).toHaveTextContent(/Detecting grid/i);
    expect(screen.getByRole("radio", { name: "Manual" })).toBeEnabled();

    view.rerender(<SliceGridInspector controller={controller({
      status: "fallback",
      detectedLayout: { ...DETECTED, origin: "fallback", rows: 1, cols: 1 },
      effectiveLayout: { ...DETECTED, origin: "fallback", rows: 1, cols: 1 },
    })} />);
    expect(screen.getByRole("status")).toHaveTextContent(/safe 1 × 1 fallback/i);
    expect(screen.getByRole("status")).toHaveAttribute("data-grid-inference-origin", "fallback");
  });

  it("keeps an invalid manual attempt visible with field-specific a11y feedback", () => {
    const setRows = vi.fn();
    render(<SliceGridInspector controller={controller({
      draft: { mode: "manual", manual: { rows: 3, cols: 5 } },
      manualRowsInput: "0",
      setManualRowsInput: setRows,
      validationIssues: [{
        code: "invalid-integer",
        path: "layout.manual.rows",
        message: "Rows must be an integer from 1 to 1024.",
      }],
    })} />);

    const rows = screen.getByRole("spinbutton", { name: /Rows/i });
    expect(rows).toHaveValue(0);
    expect(rows).toHaveAttribute("aria-invalid", "true");
    expect(rows).toHaveAccessibleDescription(/Rows must be an integer/i);
    fireEvent.change(rows, { target: { value: "-2" } });
    expect(setRows).toHaveBeenCalledWith("-2");
  });

  it("focuses a safe alert and keeps Retry actionable", () => {
    const retry = vi.fn();
    render(<SliceGridInspector controller={controller({
      status: "error",
      detectedLayout: null,
      effectiveLayout: null,
      errorMessage: "Grid detection could not analyze this source. Your manual values are still available.",
      retry,
    })} />);

    const alert = screen.getByRole("alert");
    expect(screen.getByRole("button", { name: "Retry detection" })).toHaveFocus();
    expect(alert).not.toHaveTextContent(/stack|private|exception/i);
    fireEvent.click(screen.getByRole("button", { name: "Retry detection" }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it("edits crop settings, announces the preview policy and resets both values", () => {
    const setCropThreshold = vi.fn(() => true);
    const setCropPadding = vi.fn(() => true);
    const resetCrop = vi.fn(() => true);
    render(<SliceGridInspector controller={controller({
      cropPreview: { enabled: true, threshold: 24, padding: 3, cellCount: 8 },
      setCropThreshold,
      setCropPadding,
      resetCrop,
    })} />);

    const threshold = screen.getByRole("slider", { name: "Alpha threshold" });
    const padding = screen.getByRole("slider", { name: "Padding" });
    const thresholdPrimitive = threshold.closest("[data-toolcraft-slider]");
    const paddingPrimitive = padding.closest("[data-toolcraft-slider]");
    expect(threshold.closest('[data-toolcraft-control="slider"]')).toBeInTheDocument();
    expect(padding.closest('[data-toolcraft-control="slider"]')).toBeInTheDocument();
    expect(threshold).toHaveValue("24");
    expect(padding).toHaveValue("3");
    expect(threshold).toHaveAccessibleDescription(/8 cells use 24% alpha threshold/i);
    expect(screen.getByLabelText("Crop preview summary"))
      .toHaveTextContent(/Reduction is measured after processing/i);

    fireEvent.pointerDown(thresholdPrimitive!);
    fireEvent.input(threshold, { target: { value: "30" } });
    fireEvent.input(threshold, { target: { value: "35" } });
    fireEvent.input(threshold, { target: { value: "40" } });
    expect(setCropThreshold).toHaveBeenLastCalledWith(40);
    expect(screen.getByLabelText("Crop preview summary")).toHaveTextContent(/40% alpha threshold/i);
    fireEvent.pointerUp(thresholdPrimitive!);
    expect(setCropThreshold).toHaveBeenCalledWith(40);

    fireEvent.pointerDown(paddingPrimitive!);
    fireEvent.input(padding, { target: { value: "5" } });
    fireEvent.input(padding, { target: { value: "6" } });
    expect(setCropPadding).toHaveBeenLastCalledWith(6);
    fireEvent.pointerUp(paddingPrimitive!);
    expect(setCropPadding).toHaveBeenCalledWith(6);
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(resetCrop).toHaveBeenCalledOnce();
  });

  it("rolls an optimistic crop preview back when the host rejects its commit", () => {
    const rejectThreshold = vi.fn(() => false);
    render(<SliceGridInspector controller={controller({
      cropPreview: { enabled: false, threshold: 0, padding: 0, cellCount: 8 },
      setCropThreshold: rejectThreshold,
    })} />);
    const threshold = screen.getByRole("slider", { name: "Alpha threshold" });
    const thresholdPrimitive = threshold.closest("[data-toolcraft-slider]");

    fireEvent.pointerDown(thresholdPrimitive!);
    fireEvent.input(threshold, { target: { value: "65" } });
    expect(rejectThreshold).toHaveBeenCalledOnce();
    expect(threshold).toHaveValue("0");
    expect(screen.getByLabelText("Crop preview summary")).toHaveTextContent(/Auto crop is off/i);
    expect(screen.getByRole("button", { name: "Reset" })).toBeDisabled();
  });

  it("edits chroma controls, persists accessible slider updates and rejects malformed hex", () => {
    const setChromaEnabled = vi.fn(() => true);
    const setChromaColor = vi.fn(() => true);
    const setChromaTolerance = vi.fn(() => true);
    const setChromaSmoothness = vi.fn(() => true);
    const setChromaSpill = vi.fn(() => true);
    const resetChroma = vi.fn(() => true);
    render(<SliceGridInspector controller={controller({
      chroma: { enabled: true, color: "#00ff00", tolerance: 15, smoothness: 20, spill: 10 },
      setChromaEnabled,
      setChromaColor,
      setChromaTolerance,
      setChromaSmoothness,
      setChromaSpill,
      resetChroma,
    })} />);

    const enabled = screen.getByRole("checkbox", { name: "Enable chroma removal" });
    expect(enabled).toBeChecked();

    const tolerance = screen.getByRole("slider", { name: "Tolerance" });
    const tolerancePrimitive = tolerance.closest("[data-toolcraft-slider]");
    fireEvent.pointerDown(tolerancePrimitive!);
    fireEvent.input(tolerance, { target: { value: "30" } });
    fireEvent.input(tolerance, { target: { value: "35" } });
    expect(setChromaTolerance).toHaveBeenLastCalledWith(35);
    fireEvent.pointerUp(tolerancePrimitive!);
    expect(setChromaTolerance).toHaveBeenCalledWith(35);
    expect(screen.getByLabelText("Chroma preview summary")).toHaveTextContent(/tolerance 35%/i);

    const color = screen.getByRole("textbox", { name: "Chroma key color hex" });
    fireEvent.change(color, { target: { value: "#bad" } });
    fireEvent.blur(color);
    expect(screen.getByText(/six-digit hex color/i)).toBeInTheDocument();
    expect(setChromaColor).not.toHaveBeenCalled();
    fireEvent.change(color, { target: { value: "#12ABEF" } });
    fireEvent.blur(color);
    expect(setChromaColor).toHaveBeenCalledWith("#12abef");
    fireEvent.click(enabled);
    expect(setChromaEnabled).toHaveBeenCalledWith(false);
    fireEvent.click(screen.getByRole("button", { name: "Reset chroma settings" }));
    expect(resetChroma).toHaveBeenCalledOnce();
  });

  it("owns the canvas color picker in the canonical chroma panel", () => {
    const onEyedropperActiveChange = vi.fn();
    const view = render(
      <SliceGridInspector
        controller={controller()}
        eyedropperActive={false}
        onEyedropperActiveChange={onEyedropperActiveChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Pick color from canvas" }));
    expect(onEyedropperActiveChange).toHaveBeenCalledWith(true);

    view.rerender(
      <SliceGridInspector
        controller={controller()}
        eyedropperActive
        onEyedropperActiveChange={onEyedropperActiveChange}
      />,
    );
    expect(screen.getByRole("button", { name: "Cancel canvas color picker" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("status", { name: "" })).toHaveTextContent(/Press Escape to cancel/i);
  });

  it("edits pixel stage, auto/fixed palette mode and preset controls", async () => {
    const setPixelEnabled = vi.fn(() => true);
    const setPixelSize = vi.fn(() => true);
    const setPixelColors = vi.fn(() => true);
    const setPixelAutoPalette = vi.fn(() => true);
    const setPixelFixedPalette = vi.fn(() => true);
    const resetPixel = vi.fn(() => true);
    render(<SliceGridInspector controller={controller({
      setPixelEnabled,
      setPixelSize,
      setPixelColors,
      setPixelAutoPalette,
      setPixelFixedPalette,
      resetPixel,
    })} />);

    fireEvent.click(screen.getByRole("checkbox", { name: "Enable pixel stage" }));
    expect(setPixelEnabled).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole("combobox", { name: "Pixel target size" }));
    fireEvent.click(await screen.findByRole("option", { name: "64px" }));
    expect(setPixelSize).toHaveBeenCalledWith(64);
    const customSize = screen.getByRole("spinbutton", { name: "Custom pixel target size" });
    fireEvent.change(customSize, { target: { value: "37" } });
    fireEvent.blur(customSize);
    expect(setPixelSize).toHaveBeenCalledWith(37);
    fireEvent.click(screen.getByRole("radio", { name: "Fixed palette" }));
    expect(setPixelFixedPalette).toHaveBeenCalledWith(["#0f380f", "#306230", "#8bac0f", "#9bbc0f"]);
    fireEvent.click(screen.getByRole("combobox", { name: "Fixed palette preset" }));
    fireEvent.click(await screen.findByRole("option", { name: "PICO-8" }));
    expect(setPixelFixedPalette).toHaveBeenCalledWith([
      "#000000", "#1d2b53", "#7e2553", "#008751", "#ab5236", "#5f574f", "#c2c3c7", "#fff1e8",
    ]);
    expect(screen.getByLabelText("Pixel processing summary")).toHaveTextContent(/Fixed/);
    fireEvent.click(screen.getByRole("button", { name: "Reset pixel settings" }));
    expect(resetPixel).toHaveBeenCalledOnce();
  });

  it("rolls pixel controls back when validation or the recipe host rejects a commit", () => {
    const rejectEnabled = vi.fn(() => false);
    const rejectSize = vi.fn(() => false);
    const rejectFixed = vi.fn(() => false);
    render(<SliceGridInspector controller={controller({
      setPixelEnabled: rejectEnabled,
      setPixelSize: rejectSize,
      setPixelFixedPalette: rejectFixed,
    })} />);

    const enabled = screen.getByRole("checkbox", { name: "Enable pixel stage" });
    fireEvent.click(enabled);
    expect(rejectEnabled).toHaveBeenCalledWith(true);
    expect(enabled).not.toBeChecked();
    expect(screen.getByLabelText("Pixel processing summary")).toHaveTextContent(/Pixel stage off/i);

    const customSize = screen.getByRole("spinbutton", { name: "Custom pixel target size" });
    fireEvent.change(customSize, { target: { value: "4097" } });
    fireEvent.blur(customSize);
    expect(rejectSize).not.toHaveBeenCalled();
    expect(customSize).toHaveValue(16);
    fireEvent.change(customSize, { target: { value: "37" } });
    fireEvent.blur(customSize);
    expect(rejectSize).toHaveBeenCalledWith(37);
    expect(customSize).toHaveValue(16);

    fireEvent.click(screen.getByRole("radio", { name: "Fixed palette" }));
    expect(rejectFixed).toHaveBeenCalledOnce();
    expect(screen.getByRole("radio", { name: "Auto palette" })).toBeChecked();
  });

  it("resynchronizes pixel controls when host undo/redo replaces persisted state", () => {
    const fixedPixel = {
      enabled: true,
      size: 64,
      quantize: false,
      colors: 8,
      palette: ["#000000", "#1d2b53", "#7e2553", "#008751", "#ab5236", "#5f574f", "#c2c3c7", "#fff1e8"],
    };
    const view = render(<SliceGridInspector controller={controller({ pixel: fixedPixel })} />);
    expect(screen.getByRole("checkbox", { name: "Enable pixel stage" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Fixed palette" })).toBeChecked();
    expect(screen.getByRole("combobox", { name: "Fixed palette preset" })).toHaveTextContent("PICO-8");

    view.rerender(<SliceGridInspector controller={controller()} />);
    expect(screen.getByRole("checkbox", { name: "Enable pixel stage" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "Auto palette" })).toBeChecked();
    expect(screen.queryByRole("combobox", { name: "Fixed palette preset" })).not.toBeInTheDocument();
  });

  it("disables crop controls without a source and does not offer a no-op reset", () => {
    const view = render(<SliceGridInspector controller={controller({
      sourceDimensions: null,
      detectedLayout: null,
      effectiveLayout: null,
      cropPreview: { enabled: false, threshold: 0, padding: 0, cellCount: 0 },
    })} />);
    expect(screen.getByRole("slider", { name: "Alpha threshold" })).toBeDisabled();
    expect(screen.getByRole("slider", { name: "Padding" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Enable chroma removal" })).toBeDisabled();
    expect(screen.getByRole("slider", { name: "Tolerance" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reset chroma settings" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Enable pixel stage" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Pixel target size" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reset pixel settings" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reset" })).toBeDisabled();
    expect(screen.getByLabelText("Crop preview summary")).toHaveTextContent(/source grid is ready/i);

    view.rerender(<SliceGridInspector controller={controller()} />);
    expect(screen.getByRole("button", { name: "Reset" })).toBeDisabled();
  });

  it.each(["detected", "fallback"] as const)(
    "keeps focus reachable through error -> detecting -> %s retry",
    (outcome) => {
      render(<RetryHarness outcome={outcome} />);
      fireEvent.click(screen.getByRole("button", { name: "Retry detection" }));
      const detectingStatus = screen.getByRole("status");
      expect(detectingStatus).toHaveTextContent(/Detecting grid/i);
      expect(detectingStatus).toHaveFocus();

      fireEvent.click(screen.getByRole("button", { name: "Resolve inference" }));
      const resolvedStatus = screen.getByRole("status");
      expect(resolvedStatus).toHaveFocus();
      expect(resolvedStatus).toHaveAttribute("data-grid-inference-origin", outcome);
    },
  );

  it("quarantines legacy Grid/Sync controls when Slice owns grid state", () => {
    const common = {
      currentMode: AppMode.BUILDER,
      imageMeta: { width: 80, height: 40 },
      gridConfig: { rows: 2, cols: 2, marginX: 0, marginY: 0, paddingX: 0, paddingY: 0 },
      setGridConfig: vi.fn(),
      onSyncGridConfig: vi.fn(),
    };
    const view = render(<SlicerTools {...common} showLegacyGridControls={false} />);
    expect(screen.queryByText("Grid Layout")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sync Grids" })).not.toBeInTheDocument();

    view.rerender(<SlicerTools {...common} showLegacyGridControls />);
    expect(screen.getByText("Grid Layout")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sync Grids" })).toBeInTheDocument();
  });
});
