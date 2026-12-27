import { phrase, ui } from '@/locale/translate';
import { Button } from "@/the-kit/components/ui/button";
import { NumberField } from "@/the-kit/components/ui/number-field";
import { applyCompositionLayout } from "../../features/compose/layout/compositionLayoutEditor";
import { Field } from "./Fields";
import { spacedCells, stamps } from "../../core/engine/timeline";
import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, FileImage, PencilLine, PlayCircle, Upload, Pause, Play } from "lucide-react";
import { useCanonicalProject } from "../../contexts/CanonicalProjectContext";
import { useProject } from "../../contexts/ProjectContext";

import type { StudioWorkspaceId } from "../../core/studio";
import type { Rect } from "../../core/project";
import type { SliceGridController } from "../../features/slice/grid/useSliceGridController";
import type { StagedGridResultsController } from "../../features/slice/results/useStagedGridResults";
import { startSequence } from "../../core/engine/reel";

import sample from "../../docs/assets/forest-scout-4x2.png";
import "./desk.css";

interface Props {
  mode: StudioWorkspaceId;
  grid: SliceGridController;
  results: StagedGridResultsController;
  busy: boolean;
  error?: string;
  browse: () => void;
  open: (file: File | FileList) => Promise<void>;
  navigate: (id: StudioWorkspaceId) => void;

  more: () => void;
  reset: () => void;
}

function rectStyle(rect: Rect, w: number, h: number) {
  return {
    left: (100 * rect.x) / w + "%",
    top: (100 * rect.y) / h + "%",
    width: (100 * rect.width) / w + "%",
    height: (100 * rect.height) / h + "%",
  };
}
const num = (i: number) => String(i).padStart(2, "0");
const btn = "sb-btn";
const primary = "sb-btn sb-primary";

export function Desk({
  mode,
  grid,
  results,
  busy,
  error,
  browse,
  open,
  navigate,

  more,
  reset,
}: Props) {
  const { store } = useCanonicalProject();

  const { slicerImage: sheet } = useProject();
  const [index, select] = useState(0);
  const [playing, play] = useState(false);
  const [pending, setPending] = useState("");
  const [failure, fail] = useState("");
  const strip = useRef<HTMLDivElement>(null);
  const [spacing, space] = useState({ marginX: 0, marginY: 0, gapX: 0, gapY: 0 });
  const custom = grid.draft.mode === "manual" && Object.values(spacing).some(Boolean);
  const layout = grid.effectiveLayout;
  const cells =
    custom && sheet && layout
      ? spacedCells(sheet, layout.rows, layout.cols, spacing)
      : (layout?.cells ?? []);
  function cutSpaced() {
    const assetId = store.getSnapshot().project.workspace.selectedAssetId;
    if (!assetId || !sheet) throw Error("Open a sheet first.");
    const regions = cells.map((bounds, i) => ({
      assetId,
      id: crypto.randomUUID(),
      bounds,
      name: "Slice " + (i + 1),
      provenance: { source: "manual" },
      ...stamps(),
    }));
    startSequence(
      store,
      regions.map((r) => r.id),
      sheet.name,
      12,
      regions.map((region) => ({ type: "region.create", region })),
    );
    navigate("animate");
  }
  function swapGrids() {
    const project = store.getSnapshot().project;
    const comp = project.compositions[project.workspace.selectedCompositionId ?? ""];
    const previous = comp?.layout;
    if (!layout || previous?.mode !== "grid") throw Error("Select a grid in Compose first.");
    if (layout.rows > 12 || layout.cols > 12 || spacing.gapX !== spacing.gapY)
      throw Error("Compose supports up to 12 rows and columns and one shared gap.");
    const result = applyCompositionLayout(store, {
      compositionId: comp.id,
      layout: { mode: "grid", rows: layout.rows, columns: layout.cols, gap: spacing.gapX },
      commandId: crypto.randomUUID(),
      issuedAt: new Date().toISOString(),
    });
    if (!result.ok) throw Error(result.message);
    grid.setManualRowsInput(String(previous.rows));
    grid.setManualColsInput(String(previous.columns));
    space({ ...spacing, gapX: previous.gap, gapY: previous.gap });
  }
  const count = cells.length;
  const current = Math.min(index, Math.max(0, count - 1));

  const { state } = results;
  const ready = state.status === "succeeded";
  const processing = state.status === "processing";
  const locked = busy || !!pending || processing;
  const message = error || failure || state.error?.message || grid.errorMessage;

  const first = Math.floor(current / 48) * 48;
  useEffect(() => {
    play(false);
    select(0);
  }, [sheet?.src]);
  useEffect(() => {
    if (!playing || count < 2) return;
    const timer = setTimeout(() => select((current + 1) % count), 1000 / 12);
    return () => clearTimeout(timer);
  }, [playing, current, count]);
  useEffect(() => {
    const bar = strip.current;
    const el = bar?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (bar && el) {
      const delta = el.getBoundingClientRect().left - bar.getBoundingClientRect().left;
      if (delta < 0 || delta + el.offsetWidth > bar.clientWidth)
        bar.scrollLeft += delta - bar.clientWidth / 2;
    }
  }, [current]);
  function jump(i: number) {
    play(false);
    select((i + count) % count);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        !count ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        document.querySelector("[role=dialog],[role=menu],[role=listbox]")
      )
        return;
      if (
        e.target instanceof Element &&
        e.target.closest("input,select,textarea,[contenteditable=true],[role=tab],[role=combobox],[role=spinbutton],[role=slider],[role=option]")
      )
        return;
      if (e.key === "Escape") play(false);
      else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        jump(current + (e.key === "ArrowLeft" ? -1 : 1));
      } else if (
        e.code === "Space" &&
        !(e.target instanceof Element && e.target.closest("button,a"))
      ) {
        e.preventDefault();
        if (!e.repeat && count > 1) play((v) => !v);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  async function run(label: string, action: () => unknown) {
    if (pending) return;
    fail("");
    setPending(label);
    try {
      await action();
    } catch (e) {
      fail(e instanceof Error ? e.message : "Could not finish. Try again.");
    } finally {
      setPending("");
    }
  }
  async function accept() {
    const before = new Set(store.getSnapshot().project.rootOrder.regionIds);
    if (!(await results.commit?.()))
      throw new Error("Could not save the frames. Check the sheet and try again.");
    const added = store.getSnapshot().project.rootOrder.regionIds.filter((id) => !before.has(id));
    startSequence(store, added, sheet?.name.replace(/\.[^.]+$/, "") || "Animation");
    results.clear();
    navigate("animate");
  }
  const status = busy ? "Reading sheet…" : pending;
  const feedback = (
    <>
      {message && (
        <div className="sb-error" role="alert">
          {ui(/MIME|decode|invalid image/i.test(message)
            ? "This image cannot be read. Choose a PNG, JPEG or WebP file."
            : message)}
        </div>
      )}
      {status && <p role="status">{ui(status)}</p>}
    </>
  );
  if (!sheet)
    return (
      <main
        data-studio-workspace-content={mode}
        data-slice-source-dropzone
        aria-busy={locked}
        className="sb-stage"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (!locked) void open(e.dataTransfer.files);
        }}
      >
        <section className="sb-intro">
          <div className="sb-welcome">
            <h1>{phrase("Make a sprite animation")}</h1>
            <p>{phrase("Drop a sheet or video here, or draw your first frame.")}</p>
          </div>
          <div className="sb-modes">
            <section className="sb-mode surface-card">
              <FileImage aria-hidden />
              <h2>{phrase("Slice a sheet")}</h2>
              <p>{phrase("Cut an image into frames or take them from a video.")}</p>
            <Button variant="default" className={primary} disabled={locked} onClick={browse}>
              <Upload aria-hidden />{phrase("Choose a file")}
            </Button>
            </section>
            <section className="sb-mode surface-card">
              <PencilLine aria-hidden />
              <h2>{phrase("Draw frame by frame")}</h2>
              <p>{phrase("Start with a blank canvas or import a sequence of images.")}</p>
              <Button variant="secondary" className={btn} onClick={() => navigate("animate")}>
                <PencilLine aria-hidden />{phrase("Animate by hand")}
              </Button>
            </section>
          </div>
          <div className="sb-demo">
          <div className="sb-sample" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                style={{
                  backgroundImage: "url(" + sample + ")",
                  backgroundPosition: (i * 100) / 3 + "% 0",
                }}
              />
            ))}
          </div>
            <Button variant="secondary"
              className={btn}
              disabled={locked}
              onClick={() =>
                run("Loading sample…", async () => {
                  const data = await fetch(sample);
                  if (!data.ok) throw new Error("Sample unavailable. Choose a file instead.");
                  await open(
                    new File([await data.blob()], "forest-scout-4x2.png", { type: "image/png" }),
                  );
                })
              }
            >
              <PlayCircle aria-hidden />{phrase("Try the sample")}
            </Button>
          </div>

          {feedback}
        </section>
      </main>
    );
  const w = sheet!.width,
    h = sheet!.height,
    src = sheet!.src;
  return (
    <main className="sb-work" data-studio-workspace-content={mode}>
      <section className="sb-stage" aria-label={phrase("Preview")}>
        <div className="sb-meta" data-slice-source-metadata>
          <span>{sheet?.name}</span>
          <span>
            {w} × {h} {sheet?.name.split(".").pop()?.toUpperCase()}
          </span>
        </div>
        <div
          className="sb-art"
          style={{ width: "min(88cqw," + (72 * w) / h + "cqh)", aspectRatio: String(w / h) }}
        >
          <img alt={phrase("Source sheet")} src={src} />
          {cells.map((cell, i) => (
            <button
              key={i}
              className="sb-cell"
              style={rectStyle(cell, w, h)}
              aria-label={ui("Cell " + (i + 1))}
              aria-pressed={i === current}
              tabIndex={i === current ? 0 : -1}
              onClick={() => jump(i)}
            />
          ))}
        </div>
      </section>
      <aside className="sb-aside">
        <div className="sb-kicker">
          {num(count)} {ui(count === 1 ? "frame" : "frames")}
        </div>
        {feedback}
        <>
          <h2>{phrase("Slice the sheet")}</h2>
          <p>{phrase("Check the grid, then preview your frames.")}</p>
          <div className="sb-line">
            {(["auto", "manual"] as const).map((m) => (
              <Button variant={grid.draft.mode === m ? "default" : "secondary"}
                key={m}
                disabled={locked}
                className={btn}
                aria-pressed={grid.draft.mode === m}
                onClick={() => grid.setMode(m)}
              >
                {ui(m === "auto" ? "Auto" : "Manual")}
              </Button>
            ))}
          </div>
          <div className="sb-line">
            {(["Columns", "Rows"] as const).map((label, i) => (
              <div className="ed-field" key={label}>
                <span>{ui(label)}</span>
                <NumberField aria-label={ui(label)} min={1} scrub meter="none"
                  disabled={locked || grid.draft.mode === "auto"}
                  value={grid.draft.mode === "auto"
                    ? (i ? grid.effectiveLayout?.rows : grid.effectiveLayout?.cols)
                    : Number(i ? grid.manualRowsInput : grid.manualColsInput)}
                  onValueChange={(n) => (i ? grid.setManualRowsInput : grid.setManualColsInput)(String(n))}
                />
              </div>
            ))}
          </div>
          {grid.draft.mode === "manual" && (
            <details>
              <summary>{phrase("Margins and cell gaps")}</summary>
              <div className="sb-gaps">
                {(["marginX", "marginY", "gapX", "gapY"] as const).map((k, i) => (
                  <Field
                    key={k}
                    label={ui(["Margin X", "Margin Y", "Gap X", "Gap Y"][i])}
                    value={spacing[k]}
                    min={0}
                    max={4096}
                    reset={0}
                    onChange={(n) => space({ ...spacing, [k]: n })}
                  />
                ))}
              </div>
              <Button variant="secondary"
                className={btn}
                disabled={locked || !count}
                onClick={() => run("Swapping grids…", swapGrids)}
              >
                {phrase("Swap grids with Compose")}
              </Button>
              <p>{phrase("Swap rows, columns and a shared gap. Margins stay on the sheet.")}</p>
              {custom && (
                <p>{phrase("Use the outlined cells directly, without trimming or pixel processing.")}</p>
              )}
              {custom && !count && <p role="alert">{phrase("Reduce the margins or gaps to fit the sheet.")}</p>}
            </details>
          )}
          {grid.status === "detecting" && <p role="status">{phrase("Finding frames…")}</p>}
          {!!grid.validationIssues.length && (
            <p role="alert">{phrase("Use whole numbers that fit the sheet.")}</p>
          )}
          {custom ? (
            <Button variant="default"
              className={primary}
              disabled={locked || !count || !!grid.validationIssues.length}
              onClick={() => run("Saving frames…", cutSpaced)}
            >
              {phrase("Use")} {count} {phrase("spaced frames")}
            </Button>
          ) : processing ? (
            <Button variant="secondary" className={btn} onClick={results.cancel}>
              {phrase("Cancel slicing")}
            </Button>
          ) : ready ? (
            <>
              <Button variant="default"
                className={primary}
                disabled={locked}
                onClick={() => run("Saving frames…", accept)}
              >
                {phrase("Use these frames")}
              </Button>
              <Button variant="secondary" className={btn} disabled={locked} onClick={results.clear}>
                {phrase("Adjust grid")}
              </Button>
            </>
          ) : (
            <Button variant="default"
              className={primary}
              disabled={
                locked ||
                !results.canProcess ||
                !count ||
                grid.status === "detecting" ||
                !!grid.validationIssues.length
              }
              onClick={() => void results.process()}
            >
              {phrase("Slice")} {count} {ui(count === 1 ? "frame" : "frames")}
            </Button>
          )}
          <Button variant="secondary" className={btn} onClick={more}>
            {phrase("More tools")}
          </Button>
          <p>{phrase("Wand, free regions, sprites, crop, background and palette.")}</p>
          <hr />
          <Button variant="secondary" className={btn} disabled={locked} onClick={browse}>
            {phrase("Replace sheet")}
          </Button>
          <Button variant="secondary" className={btn} disabled={locked} onClick={reset}>
            {phrase("Reset source")}
          </Button>
        </>
      </aside>
      <section className="sb-tray" aria-label={phrase("Frames")}>
        <div className="sb-tools">
          <div className="sb-line">
            <Button variant="secondary"
              className={btn}
              disabled={count < 2}
              aria-label={phrase("Previous frame")}
              onClick={() => jump(current - 1)}
            >
              <ArrowLeft />
            </Button>
            <Button variant="default"
              className={primary}
              disabled={count < 2}
              onClick={() => {
                play(!playing);
              }}
            >
              {playing ? <Pause /> : <Play />}
              {ui(playing ? "Pause" : "Play")}
            </Button>
            <Button variant="secondary"
              className={btn}
              disabled={count < 2}
              aria-label={phrase("Next frame")}
              onClick={() => jump(current + 1)}
            >
              <ArrowRight />
            </Button>
          </div>
          <span className="sb-count">
            {num(count ? current + 1 : 0)} / {num(count)}
          </span>
        </div>
        <div className="sb-strip" ref={strip}>
          {Array.from({ length: Math.min(48, count - first) }, (_, j) => {
            const i = first + j,
              cell = cells[i];
            return (
              <button
                key={i}
                aria-label={ui("Frame " + (i + 1))}
                aria-pressed={i === current}
                onClick={() => jump(i)}
              >
                <small>{num(i + 1)}</small>

                <span
                  className="sb-thumb"
                  style={{
                    backgroundImage: 'url("' + src + '")',
                    aspectRatio: String(cell.width / cell.height),
                    maxHeight: "76%",
                    backgroundSize: (w / cell.width) * 100 + "% " + (h / cell.height) * 100 + "%",
                    backgroundPosition:
                      (cell.x / (w - cell.width || 1)) * 100 +
                      "% " +
                      (cell.y / (h - cell.height || 1)) * 100 +
                      "%",
                  }}
                />
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
}
