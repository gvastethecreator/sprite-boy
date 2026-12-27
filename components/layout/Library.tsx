import { Input } from "@/the-kit/components/ui/input";
import { Button } from "@/the-kit/components/ui/button";
import { ChoiceField } from "@/components/common/ChoiceField";
import { Checkbox } from "@/the-kit/components/ui/checkbox";
import { Textarea } from "@/the-kit/components/ui/textarea";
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

const imageModels = [
  "gemini-nano-banana-3",
  "gemini-nano-banana-2.1",
  "gemini-3.1-flash-lite-image",
  "gemini-3.1-flash-image",
  "gemini-3-pro-image",
  "gemini-2.5-flash-image"
];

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
  const [checklistMounted, setChecklistMounted] = useState(false);
  const [creatorMounted, setCreatorMounted] = useState(false);
  const [mode, setMode] = useState("New asset");
  const [model, setModel] = useState(imageModels[0]);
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
      <Input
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
      <Button variant="secondary" className={btn} onClick={() => file.current?.click()}>
        Add assets
      </Button>
      <details onToggle={(event) => { if (event.currentTarget.open) setChecklistMounted(true); }}>
        <summary>Checklist</summary>
        {checklistMounted && <div className="ed-stack">
          <ChoiceField
            className="sb-field"
            aria-label="Workflow"
            value={lane}
            onValueChange={(nextValue) => setLane(nextValue as typeof lane)}
          >
            {Object.keys(STUDIO_LANE_INVARIANTS).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </ChoiceField>
          {STUDIO_LANE_INVARIANTS[lane].map((item) => (
            <label key={item.id}>
              <Checkbox

                checked={checks.includes(item.id)}
                onCheckedChange={(checked) =>
                  check(
                    checked ? [...checks, item.id] : checks.filter((id) => id !== item.id),
                  )
                }
              />{" "}
              {item.label}
            </label>
          ))}
        </div>}
      </details>
      <details
        onToggle={(event) => { if (event.currentTarget.open) setCreatorMounted(true); }}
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
        {creatorMounted && <div className="ed-stack">
          <p>
            Run sends your prompt and attached images to Google. Your account may be charged. The
            key is cleared after each request.
          </p>
          <ChoiceField
            className="sb-field"
            aria-label="Output mode"
            value={mode}
            onValueChange={(nextValue) => setMode(nextValue)}
          >
            {["New asset", "Variation", "In-between", "Full sheet", "Edit", "Analyze"].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </ChoiceField>
          {mode !== "Analyze" && (
            <ChoiceField
              className="sb-field"
              aria-label="AI engine"
              value={model}
              onValueChange={(nextValue) => setModel(nextValue)}
            >
              {imageModels.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </ChoiceField>
          )}
          {mode === "Analyze" && <p>Analysis uses Gemini 3.6 Flash.</p>}
          {mode !== "Analyze" && model === "gemini-2.5-flash-image" && (
            <p>Google plans to retire this model on March 15, 2027.</p>
          )}
          <p>Drag images here or attach them from the list.</p>
          {attachments.map(
            (src, i) =>
              (src.type === "asset" ? p.assets[src.id] : p.regions[src.id]) && (
                <Button variant="secondary"
                  className={btn}
                  key={i}
                  onClick={() => attach(attachments.filter((_, j) => j !== i))}
                >
                  Remove {name(src)}
                </Button>
              ),
          )}
          <Textarea
            aria-label="Prompt"
            rows={3}
            placeholder="Prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
          <Input
            aria-label="Google API key"
            ref={key}
            className="sb-field"
            type="password"
            autoComplete="off"
            placeholder="Google API key"
          />
          <Button variant="secondary"
            className={btn}
            disabled={mode === "New asset" && !prompt.trim()}
            onClick={() => run(generate)}
          >
            Run
          </Button>
          {analysis && <p>{analysis}</p>}
          {generated && (
            <Button variant="secondary"
              className={btn}
              onClick={() => {
                importFiles([generated], false, true);
                result(undefined);
              }}
            >
              Add result to library
            </Button>
          )}
        </div>}
      </details>
      <p>Drag onto a frame to insert before it. Use + to add after it, or Layers to overlay.</p>
      {visible.slice(page, page + 16).map((src) => {
        const { id } = src;
        const region = src.type === "region" ? p.regions[id] : null;
        const asset = region ? p.assets[region.assetId] : p.assets[id];
        return (
          <React.Fragment key={id}>
            <div className="ed-row ed-library">
              <Button variant="secondary"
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
              </Button>
              <Button variant="secondary"
                className={btn}
                aria-label={"Add frame from " + name(src)}
                onClick={() => add(region ? { kind: "region", id } : { kind: "asset", asset })}
              >
                <Plus />
              </Button>
              {addLayer && (
                <Button variant="secondary"
                  className={btn}
                  aria-label={"Layer from " + name(src)}
                  onClick={() => addLayer(src)}
                >
                  <Layers />
                </Button>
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
                    <Button variant="secondary"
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
                    </Button>
                    <Button variant="secondary"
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
                    </Button>
                    <Button variant="secondary"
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
                    </Button>
                  </>
                )}
                <Button variant="secondary" className={btn} onClick={() => attach([...attachments, src])}>
                  Attach to AI Creator
                </Button>
                <Button variant="secondary"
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
                </Button>
              </>
            )}
          </React.Fragment>
        );
      })}
      {visible.length > 16 && (
        <div className="ed-row">
          <Button variant="secondary" className={btn} disabled={!page} onClick={() => turn(page - 16)}>
            Previous
          </Button>
          <Button variant="secondary"
            className={btn}
            disabled={page + 16 >= visible.length}
            onClick={() => turn(page + 16)}
          >
            Next
          </Button>
        </div>
      )}
      {!!stored.length && (
        <details>
          <summary>Browser library ({stored.length})</summary>
          <div className="ed-stack">
            {stored
              .filter((item) => item.name.toLowerCase().includes(filter.toLowerCase()))
              .map((item) => (
                <Button variant="secondary"
                  key={item.id}
                  className={btn}
                  onClick={() => void libraryImage(item).then((file) => importFiles([file]))}
                >
                  <Thumbnail blob={async () => item.blob} /> Add {item.name}
                </Button>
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
              <Button variant="secondary" className={btn} onClick={() => add({ kind: "composition", composition })}>
                Add composition
              </Button>
              {composition.layerIds.map((layerId) => (
                <Button variant="secondary"
                  className={btn}
                  key={layerId}
                  onClick={() => add({ kind: "composition", composition, layerId })}
                >
                  Add {p.layers[layerId].name || "layer"}
                </Button>
              ))}
            </div>
          </details>
        );
      })}
    </>
  );
}
