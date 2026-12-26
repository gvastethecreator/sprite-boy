import { libraryImage } from "./editorActions";
import { getAllAssets, type StoredAsset } from "../../utils/db";
import React, { useState, useEffect, useRef } from "react";
import { Plus, Layers, Trash2 } from "lucide-react";
import type { AssetRepository } from "../../core/assets";
import type { LayerSource, ProjectCommand } from "../../core/project";
import { stamps, type FrameInput, type Snapshot } from "../../core/engine/timeline";
import { resolveGridRegionBlob } from "../../core/engine/gridExport";
import { btn } from "./FrameControls";
import { Field } from "./Fields";
import { STUDIO_LANE_INVARIANTS } from "../../core/studio/laneRegistry";

function Thumbnail({ blob }: { blob: () => Promise<Blob> }) {
  const [src, set] = useState("");
  useEffect(() => {
    let url = "",
      active = true;
    void blob()
      .then((file) => {
        if (active) {
          url = URL.createObjectURL(file);
          set(url);
        }
      })
      .catch(() => set(""));
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, []);
  return src ? <img src={src} alt="" /> : null;
}
interface Props {
  project: Snapshot;
  assets: AssetRepository;
  apply: (...cmd: ProjectCommand[]) => void;
  useFrame: (input: FrameInput) => void;
  addLayer?: (source: LayerSource) => void;
  importFiles: (files: File[], asLayers?: boolean, library?: boolean) => void;
  run: (action: () => unknown) => void;
}
export function Library({
  project: p,
  assets,
  apply,
  useFrame: add,
  addLayer,
  importFiles,
  run,
}: Props) {
  const [stored, restore] = useState<StoredAsset[]>([]);
  useEffect(() => {
    void getAllAssets()
      .then(restore)
      .catch(() => restore([]));
  }, []);
  const [filter, search] = useState("");
  const [page, turn] = useState(0);
  const [edit, setEdit] = useState("");
  const [lane, setLane] = useState<keyof typeof STUDIO_LANE_INVARIANTS>("animation");
  const listKey = "sprite-boy:checklist:" + p.id;
  const [checks, check] = useState<string[]>(() => {
    try {
      return (sessionStorage.getItem(listKey) ?? "").split(",").filter(Boolean);
    } catch {
      return [];
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(listKey, checks.join(","));
    } catch {
      /* The checklist can still be used without storage. */
    }
  }, [checks, listKey]);
  const items: LayerSource[] = [
    ...p.rootOrder.regionIds.map((id) => ({ type: "region" as const, id })),
    ...p.rootOrder.assetIds
      .filter(
        (id) => p.assets[id].media.type === "image" && p.assets[id].provenance.source !== "paint",
      )
      .map((id) => ({ type: "asset" as const, id })),
  ];
  const name = (src: LayerSource) =>
    (src.type === "region" ? p.regions[src.id].name : p.assets[src.id].name) ?? "Slice";
  const visible = items.filter((src) => name(src).toLowerCase().includes(filter.toLowerCase()));
  const file = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState("New asset");
  const [model, setModel] = useState("gemini-3-pro-image-preview");
  const [prompt, setPrompt] = useState("");
  const [attachments, attach] = useState<LayerSource[]>([]);
  const [analysis, report] = useState("");
  const key = useRef<HTMLInputElement>(null);
  const get = (src: LayerSource) =>
    src.type === "region"
      ? resolveGridRegionBlob(p, assets, src.id).then((r) => r.blob)
      : assets.getBlob(src.id);
  const [generated, result] = useState<File>();
  async function generate() {
    const token = key.current!.value.trim();
    key.current!.value = "";
    if (!token) throw Error("Enter your Google API key for this request.");
    const { createSprite } = await import("../../core/engine/creator");
    const attached = attachments.filter((src) =>
      src.type === "asset" ? p.assets[src.id] : p.regions[src.id],
    );
    const output = await createSprite(
      token,
      model,
      mode,
      prompt,
      await Promise.all(attached.map(get)),
    );
    if (typeof output === "string") report(output);
    else result(output);
  }
  return (
    <>
      <h2>Library</h2>
      <input
        className="sb-field"
        type="search"
        aria-label="Search assets"
        placeholder="Search images and slices"
        value={filter}
        onChange={(e) => {
          search(e.target.value);
          turn(0);
        }}
      />
      <input
        ref={file}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple
        hidden
        onChange={(e) => {
          importFiles(Array.from(e.target.files ?? []), false, true);
          e.target.value = "";
        }}
      />
      <button className={btn} onClick={() => file.current?.click()}>
        Add assets
      </button>
      <details>
        <summary>Checklist</summary>
        <div className="ed-stack">
          <select
            className="sb-field"
            aria-label="Workflow"
            value={lane}
            onChange={(e) => setLane(e.target.value as typeof lane)}
          >
            {Object.keys(STUDIO_LANE_INVARIANTS).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          {STUDIO_LANE_INVARIANTS[lane].map((item) => (
            <label key={item.id}>
              <input
                type="checkbox"
                checked={checks.includes(item.id)}
                onChange={(e) =>
                  check(
                    e.target.checked ? [...checks, item.id] : checks.filter((id) => id !== item.id),
                  )
                }
              />{" "}
              {item.label}
            </label>
          ))}
        </div>
      </details>
      <details
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          const item = items.find(
            (item) => item.id === e.dataTransfer.getData("application/x-sprite-boy-source"),
          );
          if (item) {
            e.stopPropagation();
            e.preventDefault();
            attach([...attachments, item]);
            e.currentTarget.open = true;
          }
        }}
      >
        <summary>AI Creator{attachments.length ? " (" + attachments.length + ")" : ""}</summary>
        <div className="ed-stack">
          <p>
            Run sends your prompt and attached images to Google. Your account may be charged. The
            key is cleared after each request.
          </p>
          <select
            className="sb-field"
            aria-label="Output mode"
            value={mode}
            onChange={(e) => setMode(e.target.value)}
          >
            {["New asset", "Variation", "In-between", "Full sheet", "Edit", "Analyze"].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          {mode !== "Analyze" && (
            <select
              className="sb-field"
              aria-label="AI engine"
              value={model}
              onChange={(e) => setModel(e.target.value)}
            >
              {[
                "gemini-3-pro-image-preview",
                "gemini-2.5-flash-image",
                "imagen-4.0-generate-001",
              ].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          )}
          <p>Drag images here or attach them from the list. Imagen uses text only.</p>
          {attachments.map(
            (src, i) =>
              (src.type === "asset" ? p.assets[src.id] : p.regions[src.id]) && (
                <button
                  className={btn}
                  key={i}
                  onClick={() => attach(attachments.filter((_, j) => j !== i))}
                >
                  Remove {name(src)}
                </button>
              ),
          )}
          <textarea
            aria-label="Prompt"
            rows={3}
            placeholder="Prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
          <input
            aria-label="Google API key"
            ref={key}
            className="sb-field"
            type="password"
            autoComplete="off"
            placeholder="Google API key"
          />
          <button
            className={btn}
            disabled={mode === "New asset" && !prompt.trim()}
            onClick={() => run(generate)}
          >
            Run
          </button>
          {analysis && <p>{analysis}</p>}
          {generated && (
            <button
              className={btn}
              onClick={() => {
                importFiles([generated], false, true);
                result(undefined);
              }}
            >
              Add result to library
            </button>
          )}
        </div>
      </details>
      <p>Drag onto a frame to insert before it. Use + to add after it, or Layers to overlay.</p>
      {visible.slice(page, page + 16).map((src) => {
        const { id } = src;
        const region = src.type === "region" ? p.regions[id] : null;
        const asset = region ? p.assets[region.assetId] : p.assets[id];
        return (
          <React.Fragment key={id}>
            <div className="ed-row ed-library">
              <button
                className={btn}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("application/x-sprite-boy-source", id);
                  e.dataTransfer.effectAllowed = "copy";
                }}
                aria-pressed={edit === id}
                onClick={() => setEdit(edit === id ? "" : id)}
              >
                <span>
                  <Thumbnail key={JSON.stringify(region?.bounds)} blob={() => get(src)} />
                </span>
                {name(src)}
              </button>
              <button
                className={btn}
                aria-label={"Add frame from " + name(src)}
                onClick={() => add(region ? { kind: "region", id } : { kind: "asset", asset })}
              >
                <Plus />
              </button>
              {addLayer && (
                <button
                  className={btn}
                  aria-label={"Layer from " + name(src)}
                  onClick={() => addLayer(src)}
                >
                  <Layers />
                </button>
              )}
            </div>
            {edit === id && (
              <>
                {region && (
                  <>
                    <div className="ed-grid ed-pair">
                      {(["x", "y", "width", "height"] as const).map((k) => (
                        <Field
                          key={k}
                          label={k}
                          min={k === "x" || k === "y" ? 0 : 1}
                          value={region.bounds[k]}
                          onChange={(v) =>
                            apply({
                              type: "region.update",
                              regionId: id,
                              patch: { bounds: { ...region.bounds, [k]: v } },
                            })
                          }
                        />
                      ))}
                    </div>
                    <button
                      className={btn}
                      onClick={() =>
                        apply({
                          type: "region.update",
                          regionId: id,
                          patch: { hidden: !region.hidden },
                        })
                      }
                    >
                      {region.hidden ? "Show slice" : "Hide slice"}
                    </button>
                    <button
                      className={btn}
                      onClick={() =>
                        apply({
                          type: "region.create",
                          region: {
                            ...region,
                            id: crypto.randomUUID(),
                            name: name(src) + " copy",
                            ...stamps(),
                          },
                        })
                      }
                    >
                      Duplicate slice
                    </button>
                    <button
                      className={btn}
                      onClick={() =>
                        run(async () => {
                          const blob = await get(src);
                          setTimeout(
                            () =>
                              importFiles(
                                [new File([blob], name(src) + ".png", { type: "image/png" })],
                                false,
                                true,
                              ),
                            0,
                          );
                        })
                      }
                    >
                      Save as asset
                    </button>
                  </>
                )}
                <button className={btn} onClick={() => attach([...attachments, src])}>
                  Attach to AI Creator
                </button>
                <button
                  className={btn}
                  onClick={() =>
                    apply(
                      region
                        ? { type: "region.remove", regionId: id, policy: "reject" }
                        : { type: "asset.remove", assetId: id, policy: "reject" },
                    )
                  }
                >
                  <Trash2 />
                  Delete unused {region ? "slice" : "asset"}
                </button>
              </>
            )}
          </React.Fragment>
        );
      })}
      {visible.length > 16 && (
        <div className="ed-row">
          <button className={btn} disabled={!page} onClick={() => turn(page - 16)}>
            Previous
          </button>
          <button
            className={btn}
            disabled={page + 16 >= visible.length}
            onClick={() => turn(page + 16)}
          >
            Next
          </button>
        </div>
      )}
      {!!stored.length && (
        <details>
          <summary>Browser library ({stored.length})</summary>
          <div className="ed-stack">
            {stored
              .filter((item) => item.name.toLowerCase().includes(filter.toLowerCase()))
              .map((item) => (
                <button
                  key={item.id}
                  className={btn}
                  onClick={() => void libraryImage(item).then((file) => importFiles([file]))}
                >
                  <Thumbnail blob={async () => item.blob} /> Add {item.name}
                </button>
              ))}
          </div>
        </details>
      )}
      {p.rootOrder.compositionIds.map((id) => {
        const composition = p.compositions[id];
        return (
          <details key={id}>
            <summary>{composition.name}</summary>
            <div className="ed-stack">
              <button className={btn} onClick={() => add({ kind: "composition", composition })}>
                Add composition
              </button>
              {composition.layerIds.map((layerId) => (
                <button
                  className={btn}
                  key={layerId}
                  onClick={() => add({ kind: "composition", composition, layerId })}
                >
                  Add {p.layers[layerId].name || "layer"}
                </button>
              ))}
            </div>
          </details>
        );
      })}
    </>
  );
}
