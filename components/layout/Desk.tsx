import { exportSpriteBoyPackage } from "../../core/persistence/spriteBoyPackage";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Pause, Play, Download } from "lucide-react";
import { useCanonicalProject } from "../../contexts/CanonicalProjectContext";
import { useProject } from "../../contexts/ProjectContext";
import { useProjectStoreSelector } from "../../hooks/useStudioStoreSelector";
import type { StudioWorkspaceId } from "../../core/studio";
import type { CollisionShapeType, Rect } from "../../core/project";
import type { SliceGridController } from "../../features/slice/grid/useSliceGridController";
import type { StagedGridResultsController } from "../../features/slice/results/useStagedGridResults";
import { addBox, edit, reel, setPlayback, startSequence } from "../../core/engine/reel";
import { resolveGridRegionBlob } from "../../core/engine/gridExport";
import { downloadReel } from "./downloadReel";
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
  compose: (id: string) => void;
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
  compose,
  more,
  reset,
}: Props) {
  const { store, assets } = useCanonicalProject();
  const project = useProjectStoreSelector(store, (s) => s.project);
  const { slicerImage: sheet, showToast } = useProject();
  const slicing = mode === "slice";
  const seq =
    project.sequences[
      project.workspace.selectedSequenceId ?? project.rootOrder.sequenceIds.at(-1) ?? ""
    ];
  const track = useMemo(() => reel(project, seq), [project, seq]);
  const { regions, frames, animation, cels } = track;
  const [index, select] = useState(0);
  const [playing, play] = useState(false);
  const [pending, setPending] = useState("");
  const [failure, fail] = useState("");
  const [type, setType] = useState<CollisionShapeType>("hitbox");
  const [drag, setDrag] = useState<Rect>();
  const origin = useRef<{ x: number; y: number } | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  const cells = grid.effectiveLayout?.cells ?? [];
  const count = slicing ? cells.length : regions.length;
  const current = Math.min(index, Math.max(0, count - 1));
  const region = regions[current];
  const { state } = results;
  const ready = state.status === "succeeded";
  const processing = state.status === "processing";
  const locked = busy || !!pending || processing;
  const message = error || failure || (slicing && (state.error?.message || grid.errorMessage));
  const [urls, setUrls] = useState<Record<string, string>>({});
  const first = Math.floor(current / 48) * 48;
  const ids = JSON.stringify(slicing ? [] : regions.slice(first, first + 48).map((r) => r.id));
  const snapshot = useRef(project);
  snapshot.current = project;
  useEffect(() => {
    const abort = new AbortController();
    const created: Record<string, string> = {};
    const source = snapshot.current;
    setUrls({});
    async function load() {
      for (const id of JSON.parse(ids) as string[]) {
        if (created[id]) continue;
        const { blob } = await resolveGridRegionBlob(source, assets, id, abort.signal);
        if (abort.signal.aborted) return;
        created[id] = URL.createObjectURL(blob);
      }
      if (!abort.signal.aborted) setUrls({ ...created });
    }
    void load().catch(() => {
      if (!abort.signal.aborted) fail("Could not read a frame. Reopen its sheet.");
    });
    return () => {
      abort.abort();
      Object.values(created).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [assets, ids, project.id]);
  useEffect(() => {
    play(false);
    fail("");
    setDrag(undefined);
    origin.current = null;
  }, [mode, seq?.id, sheet?.src]);
  useEffect(() => {
    select(0);
  }, [sheet?.src, seq?.id]);
  useEffect(() => {
    if (!playing || count < 2) return;
    const timer = setTimeout(
      () => {
        if (current === count - 1 && !animation.loop && !slicing) play(false);
        else select((current + 1) % count);
      },
      (!slicing && cels[current]?.durationMs) || 1000 / 12,
    );
    return () => clearTimeout(timer);
  }, [playing, current, count, cels, animation.loop, slicing]);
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
        document.querySelector("[role=dialog],[role=menu]")
      )
        return;
      if (
        e.target instanceof Element &&
        e.target.closest("input,select,textarea,[contenteditable=true]")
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
          {/MIME|decode|invalid image/i.test(message) ? "This image cannot be read. Choose a PNG, JPEG or WebP file." : message}
        </div>
      )}
      {status && <p role="status">{status}</p>}
    </>
  );
  if (slicing && !sheet)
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
          <h1>Start with a sprite sheet.</h1>
          <p>Drop an image or video here, or try the eight-frame run.</p>
          <div className="sb-line">
            <button className={primary} disabled={locked} onClick={browse}>
              Choose a file
            </button>
            <button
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
              Try the sample
            </button>
          </div>
          {feedback}
        </section>
      </main>
    );
  if (!slicing && !region)
    return (
      <main data-studio-workspace-content={mode} className="sb-stage">
        <section className="sb-intro">
          <h1>Slice a sheet first.</h1>
          <p>Choose the frames you want to use in this project.</p>
          <button className={primary} onClick={() => navigate("slice")}>
            Go to Slice
          </button>
          {mode === "export" && (
            <button className={btn} onClick={more}>
              More tools
            </button>
          )}
        </section>
      </main>
    );
  const widest = frames.reduce((max, f) => Math.max(max, f.w), 1);
  const tallest = frames.reduce((max, f) => Math.max(max, f.h), 1);
  const w = slicing ? sheet!.width : region.bounds.width;
  const h = slicing ? sheet!.height : region.bounds.height;
  const t = cels[current]?.transform;
  const transform =
    !slicing && t
      ? "translate(" +
        ((t.x ?? 0) * 100) / w +
        "%," +
        ((t.y ?? 0) * 100) / h +
        "%) rotate(" +
        (t.rotation ?? 0) +
        "deg) scale(" +
        (t.scaleX ?? 1) * (t.flipX ? -1 : 1) +
        "," +
        (t.scaleY ?? 1) * (t.flipY ? -1 : 1) +
        ")"
      : undefined;
  const src = slicing ? sheet!.src : urls[region.id];
  const savePackage = () =>
    run("Packing project…", async () => {
      const blob = await exportSpriteBoyPackage(
        project as import("../../core/project").StudioProject,
        { getBlob: (id, opts) => assets.getBlob(id, opts) },
      );
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "project.spriteboy";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 0);
    });
  const boxes = slicing
    ? []
    : Object.values(project.collisionSets)
        .filter((s) => s.owner.type === "region" && s.owner.regionId === region.id)
        .flatMap((s) => s.shapes.map((shape) => ({ shape, collisionSetId: s.id })));
  const collision = mode === "collision";
  function point(e: React.PointerEvent) {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(w, Math.round(((e.clientX - rect.left) * w) / rect.width))),
      y: Math.max(0, Math.min(h, Math.round(((e.clientY - rect.top) * h) / rect.height))),
    };
  }
  function bounds(e: React.PointerEvent) {
    const a = origin.current!,
      b = point(e);
    return {
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      width: Math.abs(a.x - b.x),
      height: Math.abs(a.y - b.y),
    };
  }
  const add = (rect: Rect) => run("", () => addBox(store, region.id, rect, type));
  const chooseSequence = (id: string) =>
    run("", () =>
      edit(store, {
        type: "workspace.update",
        patch: { selectedSequenceId: id, selectedCelIds: [] },
      }),
    );
  return (
    <main className="sb-work" data-studio-workspace-content={mode}>
      <section className="sb-stage" aria-label="Preview">
        <div className="sb-meta" data-slice-source-metadata>
          <span>{slicing ? sheet?.name : animation.name}</span>
          <span>
            {w} × {h} {slicing ? sheet?.name.split(".").pop()?.toUpperCase() : ""}
          </span>
        </div>
        <div
          className="sb-art"
          style={{
            width:
              "min(" +
              (slicing ? 88 : (58 * w) / widest) +
              "cqw," +
              (72 * w) / (slicing ? h : tallest) +
              "cqh)",
            aspectRatio: String(w / h),
            cursor: collision ? "crosshair" : undefined,
          }}
          onPointerDown={(e) => {
            if (collision && e.isPrimary && e.button === 0) {
              play(false);
              e.currentTarget.setPointerCapture(e.pointerId);
              origin.current = point(e);
            }
          }}
          onPointerMove={(e) => {
            if (origin.current) setDrag(bounds(e));
          }}
          onPointerCancel={() => {
            origin.current = null;
            setDrag(undefined);
          }}
          onPointerUp={(e) => {
            if (!origin.current) return;
            const box = bounds(e);
            origin.current = null;
            setDrag(undefined);
            if (box.width && box.height) void add(box);
          }}
        >
          {src && (
            <img
              alt={slicing ? "Source sheet" : "Frame " + (current + 1)}
              src={src}
              style={mode === "animate" ? { transform, opacity: t?.opacity } : undefined}
            />
          )}
          {slicing &&
            cells.map((cell, i) => (
              <button
                key={i}
                className="sb-cell"
                style={rectStyle(cell, w, h)}
                aria-label={"Cell " + (i + 1)}
                aria-pressed={i === current}
                tabIndex={i === current ? 0 : -1}
                onClick={() => jump(i)}
              />
            ))}
          {collision &&
            boxes.map(({ shape }) => (
              <span
                className={"sb-box " + shape.type}
                key={shape.id}
                style={rectStyle(shape.bounds, w, h)}
              />
            ))}
          {drag && <span className="sb-box" style={rectStyle(drag, w, h)} />}
        </div>
      </section>
      <aside className="sb-aside">
        <div className="sb-kicker">
          {num(count)} {count === 1 ? "frame" : "frames"}
        </div>
        {feedback}
        {slicing ? (
          <>
            <h2>Slice the sheet</h2>
            <p>Check the grid, then preview your frames.</p>
            <div className="sb-line">
              {(["auto", "manual"] as const).map((m) => (
                <button
                  key={m}
                  disabled={locked}
                  className={btn}
                  aria-pressed={grid.draft.mode === m}
                  onClick={() => grid.setMode(m)}
                >
                  {m === "auto" ? "Auto" : "Manual"}
                </button>
              ))}
            </div>
            <div className="sb-line">
              {(["Columns", "Rows"] as const).map((label, i) => (
                <label key={label}>
                  {label}
                  <input
                    type="number"
                    min={1}
                    className="sb-field"
                    disabled={locked || grid.draft.mode === "auto"}
                    value={
                      grid.draft.mode === "auto"
                        ? ((i ? grid.effectiveLayout?.rows : grid.effectiveLayout?.cols) ?? "")
                        : i
                          ? grid.manualRowsInput
                          : grid.manualColsInput
                    }
                    onChange={(e) =>
                      (i ? grid.setManualRowsInput : grid.setManualColsInput)(e.target.value)
                    }
                  />
                </label>
              ))}
            </div>
            {grid.status === "detecting" && <p role="status">Finding frames…</p>}
            {!!grid.validationIssues.length && (
              <p role="alert">Use whole numbers that fit the sheet.</p>
            )}
            {processing ? (
              <button className={btn} onClick={results.cancel}>
                Cancel slicing
              </button>
            ) : ready ? (
              <>
                <button
                  className={primary}
                  disabled={locked}
                  onClick={() => run("Saving frames…", accept)}
                >
                  Use these frames
                </button>
                <button className={btn} disabled={locked} onClick={results.clear}>
                  Adjust grid
                </button>
              </>
            ) : (
              <button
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
                Slice {count} {count === 1 ? "frame" : "frames"}
              </button>
            )}
            <button className={btn} onClick={more}>
              More tools
            </button>
            <hr />
            <button className={btn} disabled={locked} onClick={browse}>
              Replace sheet
            </button>
            <button className={btn} disabled={locked} onClick={reset}>
              Reset source
            </button>
          </>
        ) : (
          <>
            {project.rootOrder.sequenceIds.length > 1 && (
              <label>
                Sequence
                <select
                  className="sb-field"
                  value={seq?.id}
                  onChange={(e) => chooseSequence(e.target.value)}
                >
                  {project.rootOrder.sequenceIds.map((id) => (
                    <option key={id} value={id}>
                      {project.sequences[id].name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {mode === "animate" ? (
              <>
                <h2>Playback</h2>
                {seq ? (
                  <>
                    <label>
                      Frames per second
                      <input
                        className="sb-field"
                        type="number"
                        min={1}
                        max={60}
                        key={seq.id + seq.fps}
                        defaultValue={seq.fps}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.currentTarget.blur();
                        }}
                        onBlur={(e) => {
                          const n = Number(e.target.value);
                          if (n >= 1 && n <= 60 && n !== seq.fps)
                            void run("", () => setPlayback(store, seq, n, seq.loop));
                          else e.target.value = String(seq.fps);
                        }}
                      />
                    </label>
                    <label style={{ flex: "none" }}>
                      <input
                        type="checkbox"
                        checked={seq.loop}
                        onChange={() => run("", () => setPlayback(store, seq, seq.fps, !seq.loop))}
                      />{" "}
                      Loop
                    </label>
                    <div className="sb-line">
                      {[-1, 1].map((d) => (
                        <button
                          key={d}
                          className={btn}
                          disabled={current + d < 0 || current + d >= count}
                          onClick={() =>
                            run("", () => {
                              edit(store, {
                                type: "cel.reorder",
                                celId: cels[current].id,
                                toIndex: current + d,
                              });
                              jump(current + d);
                            })
                          }
                        >
                          {d < 0 ? "Earlier" : "Later"}
                        </button>
                      ))}
                    </div>
                    <button
                      className={btn}
                      onClick={() => {
                        edit(store, {
                          type: "workspace.update",
                          patch: { selectedCelIds: [cels[current].id] },
                        });
                        more();
                      }}
                    >
                      Align frames
                    </button>
                  </>
                ) : (
                  <button
                    className={btn}
                    onClick={() =>
                      run("", () =>
                        startSequence(
                          store,
                          regions.map((r) => r.id),
                          "Animation",
                        ),
                      )
                    }
                  >
                    Create sequence
                  </button>
                )}
                <button className={primary} onClick={() => navigate("export")}>
                  Export animation
                </button>
                <button className={btn} onClick={() => compose(region.id)}>
                  Open in Compose
                </button>
              </>
            ) : collision ? (
              <>
                <h2>Draw a box</h2>
                <p>Drag over the frame or add a box and edit its size.</p>
                <label style={{ flex: "none" }}>
                  Type
                  <select
                    className="sb-field"
                    value={type}
                    onChange={(e) => setType(e.target.value as CollisionShapeType)}
                  >
                    {["hitbox", "hurtbox", "solid", "trigger"].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <button
                  className={primary}
                  onClick={() =>
                    add({
                      x: Math.floor(w / 4),
                      y: Math.floor(h / 4),
                      width: Math.ceil(w / 2),
                      height: Math.ceil(h / 2),
                    })
                  }
                >
                  Add hitbox
                </button>
                {boxes.map(({ shape, collisionSetId }, i) => (
                  <React.Fragment key={shape.id}>
                    <hr />
                    <strong>
                      {shape.type} {i + 1}
                    </strong>
                    {(
                      [
                        ["x", "y"],
                        ["width", "height"],
                      ] as const
                    ).map((pair) => (
                      <div className="sb-line" key={pair[0]}>
                        {pair.map((k) => (
                          <label key={k}>
                            {k}
                            <input
                              className="sb-field"
                              type="number"
                              key={shape.bounds[k]}
                              defaultValue={shape.bounds[k]}
                              onBlur={(e) => {
                                const b = { ...shape.bounds, [k]: Math.round(+e.target.value) };
                                if (
                                  b.width < 1 ||
                                  b.height < 1 ||
                                  b.x < 0 ||
                                  b.y < 0 ||
                                  b.x + b.width > w ||
                                  b.y + b.height > h
                                ) {
                                  e.target.value = String(shape.bounds[k]);
                                  fail("Keep the box inside the frame.");
                                  return;
                                }
                                if (b[k] !== shape.bounds[k])
                                  void run("", () =>
                                    edit(store, {
                                      type: "collision.update",
                                      collisionSetId,
                                      shapeId: shape.id,
                                      patch: { bounds: b },
                                    }),
                                  );
                              }}
                            />
                          </label>
                        ))}
                      </div>
                    ))}
                    <button
                      className={btn}
                      onClick={() =>
                        run("", () =>
                          edit(store, {
                            type: "collision.remove",
                            collisionSetId,
                            shapeId: shape.id,
                          }),
                        )
                      }
                    >
                      Remove box
                    </button>
                  </React.Fragment>
                ))}
              </>
            ) : (
              <>
                <h2>Download</h2>
                <p>PNG saves this frame. ZIP includes every project slice and the manifest.</p>
                {(["PNG", "ZIP", "GIF", "JSON", "Phaser 3", "Godot"] as const).map((format) => (
                  <button
                    key={format}
                    className={format === "GIF" ? primary : btn}
                    disabled={!!pending}
                    onClick={() =>
                      run("Preparing " + format + "…", async () => {
                        await downloadReel(
                          format,
                          project,
                          assets,
                          store.getSnapshot().revision,
                          track,
                          current,
                        );
                        showToast(format + " ready.", "success");
                      })
                    }
                  >
                    <Download size={16} />
                    {format}
                  </button>
                ))}
                <button className={btn} onClick={() => compose(region.id)}>
                  Open in Compose
                </button>
                <button className={btn} onClick={savePackage}>
                  Save full project
                </button>
                <button className={btn} onClick={more}>
                  More tools
                </button>
              </>
            )}
          </>
        )}
      </aside>
      <section className="sb-tray" aria-label="Frames">
        <div className="sb-tools">
          <div className="sb-line">
            <button
              className={btn}
              disabled={count < 2}
              aria-label="Previous frame"
              onClick={() => jump(current - 1)}
            >
              <ArrowLeft />
            </button>
            <button
              className={primary}
              disabled={count < 2}
              onClick={() => {
                if (!playing && current === count - 1 && !animation.loop) select(0);
                play(!playing);
              }}
            >
              {playing ? <Pause /> : <Play />}
              {playing ? "Pause" : "Play"}
            </button>
            <button
              className={btn}
              disabled={count < 2}
              aria-label="Next frame"
              onClick={() => jump(current + 1)}
            >
              <ArrowRight />
            </button>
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
                aria-label={"Frame " + (i + 1)}
                aria-pressed={i === current}
                onClick={() => jump(i)}
              >
                <small>{num(i + 1)}</small>
                {slicing ? (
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
                ) : (
                  urls[regions[i].id] && <img src={urls[regions[i].id]} alt="" />
                )}
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
}
