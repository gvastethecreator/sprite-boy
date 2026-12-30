import { phrase, ui } from '@/locale/translate';
import { Button } from "@/the-kit/components/ui/button";
import { ChoiceField } from "@/components/common/ChoiceField";
import { Checkbox } from "@/the-kit/components/ui/checkbox";
import { Textarea } from "@/the-kit/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/the-kit/components/ui/tabs";
import { Slider } from "@/the-kit/components/ui/slider";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  ClipboardPaste,
  Files,
  Trash2,
  Plus,
  Play,
  Pause,
  Square,
  Move,
  Pencil,
  Eraser,
  Grid2X2,
  Magnet,
  ZoomIn,
  ZoomOut,
  ArrowLeftRight,
  Lock,
  Unlock,
  ImagePlus,
  Hand,
  CheckCheck,
  Download,
} from "lucide-react";
import { useCanonicalProject } from "../../contexts/CanonicalProjectContext";
import { useProject } from "../../contexts/ProjectContext";
import { useProjectStoreSelector } from "../../hooks/useStudioStoreSelector";
import type { StudioWorkspaceId } from "../../core/studio";
import type {
  Cel,
  CelPatch,
  CollisionShape,
  CollisionShapeType,
  LayerSource,
  LayerTransform,
  Point,
  ProjectCommand,
  Rect,
} from "../../core/project";
import { edit, reel, setPlayback, startSequence } from "../../core/engine/reel";
import {
  boxesFor,
  compositionOf,
  identity,
  insertFrames,
  reorder,
  select,
  setBoxes,
  withLayer,
  type FrameInput,
  type Snapshot,
} from "../../core/engine/timeline";
import {
  renderFrame,
  png,
  stroke,
  renderSheet,
  type SheetSettings,
} from "../../core/engine/frameImage";
import { downloadReel, snippet, type TextFormat } from "./downloadReel";
import { download, importImages, saveFull } from "./editorActions";
import { Field, NameField } from "./Fields";
import { Boxes, Transform, btn, primary } from "./FrameControls";
import { Library } from "./Library";
import "./manual.css";

type Mode = "Frame" | "Layers" | "Onion" | "Library" | "Playback";
type Tool = "Move" | "Pencil" | "Erase" | "Pan";
type Run = (action: () => unknown) => void;
const pad = (n: number) => String(n).padStart(2, "0");
const px = (n: number) => n + "px";
const copyOf = (p: Snapshot, cel: Cel): FrameInput => ({ kind: "copy", project: p, cel });
const icon = (
  label: string,
  child: React.ReactNode,
  onClick: () => void,
  disabled = false,
  pressed?: boolean,
) => (
  <Button variant={pressed ? "default" : "secondary"}
    className={btn}
    type="button"
    title={ui(label)}
    aria-label={ui(label)}
    onClick={onClick}
    disabled={disabled}
    aria-pressed={pressed}
  >
    {child}
  </Button>
);

function useImages(project: Snapshot, cels: readonly Cel[], page: number, current: number) {
  const { assets } = useCanonicalProject();
  const [images, set] = useState(new Map<string, string>());
  const [error, fail] = useState("");
  const cache = useRef(new Map<string, { key: string; url: string }>());
  useEffect(
    () => () => {
      for (const item of cache.current.values()) URL.revokeObjectURL(item.url);
      cache.current.clear();
    },
    [assets],
  );
  useEffect(() => {
    let stopped = false;
    const list = cels.slice(Math.max(0, page - 5), page + 53);
    const active = new Set(list.map((c) => c.id));
    for (const [id, item] of cache.current)
      if (!active.has(id)) {
        URL.revokeObjectURL(item.url);
        cache.current.delete(id);
      }
    set(new Map([...cache.current].map(([id, item]) => [id, item.url])));
    async function refresh() {
      fail("");
      const frames = [...list].sort(
        (a, b) => Number(b === cels[current]) - Number(a === cels[current]),
      );
      for (const frame of frames) {
        const comp = compositionOf(project, frame);
        const region =
          frame.source.type === "region" ? project.regions[frame.source.regionId] : undefined;
        const key = JSON.stringify([
          frame.transform,
          frame.pivot,
          comp,
          region,
          comp?.layerIds.map((id) => {
            const l = project.layers[id];
            return [l, l.source.type === "region" ? project.regions[l.source.id] : null];
          }),
        ]);
        const previous = cache.current.get(frame.id);
        if (previous?.key === key) continue;
        const blob = await png(await renderFrame(project, assets, frame));
        if (stopped) return;
        const url = URL.createObjectURL(blob);
        if (previous) URL.revokeObjectURL(previous.url);
        cache.current.set(frame.id, { key, url });
        set(new Map([...cache.current].map(([id, item]) => [id, item.url])));
      }
    }
    void refresh().catch(() => {
      if (!stopped) fail("Could not draw this frame. Check its image and size.");
    });
    return () => {
      stopped = true;
    };
  }, [project, cels, page, assets]);
  return { images, error };
}

export default function Manual({
  mode,
  navigate,
  compose,
  more,
  busy,
}: {
  mode: StudioWorkspaceId;
  navigate: (id: StudioWorkspaceId) => void;
  compose: (id: string) => void;
  more: () => void;
  busy: boolean;
}) {
  const { store, assets } = useCanonicalProject();
  const { showToast, preferences, handleSaveProject, slicerImage } = useProject();
  const p = useProjectStoreSelector(store, (s) => s.project);
  const sequenceIds = p.rootOrder.sequenceIds;
  const seq = p.sequences[p.workspace.selectedSequenceId ?? sequenceIds.at(-1) ?? ""];
  const track = useMemo(() => reel(p, seq), [p, seq]);
  const { cels, sizes } = track;
  const count = cels.length;
  const selected = p.workspace.selectedCelIds ?? [];
  const selectedIndex = Math.max(
    0,
    cels.findIndex((c) => selected.includes(c.id)),
  );
  const [cursor, setCursor] = useState<number>();
  const playing = cursor !== undefined;
  const current = Math.min(cursor ?? selectedIndex, Math.max(0, count - 1));
  const cel = cels[current];
  const page = Math.floor(current / 48) * 48;
  const { images, error } = useImages(p, cels, page, current);
  const ids = cels.filter((c) => selected.includes(c.id) || c === cel).map((c) => c.id);
  const [multi, setMulti] = useState(false);
  const [panel, setPanel] = useState<Mode>(
    mode === "animate" && p.workspace.selectedSequenceId ? "Playback" : "Frame",
  );
  const [tool, setTool] = useState<Tool>("Move");
  const [pending, setPending] = useState(false);
  const [painting, setPainting] = useState(false);
  const [failure, fail] = useState("");
  const [clipboard, copy] = useState<FrameInput[]>([]);
  const [boxClip, copyBoxes] = useState<CollisionShape[]>();
  const [kind, setKind] = useState<CollisionShapeType>("hitbox");
  const [size, setSize] = useState({ width: 32, height: 32 });
  const [color, setColor] = useState("#ffbe39");
  const [brush, setBrush] = useState(2);
  const [layerId, setLayer] = useState("");
  const [zoom, setZoom] = useState(1);
  const [thumb, setThumb] = useState(100);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [guides, setGuides] = useState(false);
  const [snap, setSnap] = useState(preferences.snapEnabled);
  useEffect(() => setSnap(preferences.snapEnabled), [preferences.snapEnabled]);
  const [onion, setOnion] = useState({ before: 1, after: 1, opacity: 24, enabled: false });
  const [drawing, drawingNow] = useState(false);
  const [draw, setDraw] = useState<Rect>();
  const [move, setMove] = useState<Point>();
  const [sheet, setSheet] = useState<SheetSettings>({
    columns: 4,
    style: "Full sheet",
    marginX: 0,
    marginY: 0,
    gapX: 0,
    gapY: 0,
    line: 0,
    background: "",
    grid: "#ffbe39",
  });
  const [scale, setScale] = useState(1);
  const [code, setCode] = useState<TextFormat>("JSON");
  const [preview, setPreview] = useState<string>();
  const strip = useRef<HTMLDivElement>(null);
  const paint = useRef<HTMLCanvasElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const origin = useRef<{
    point: Point;
    last: Point;
    screen: Point;
    pan: Point;
    tool: Tool | "Box";
  } | null>(null);
  const [drop, setDrop] = useState<number>();
  const scrolled = useRef(false);
  const drag = useRef<{ x: number; y: number; index: number } | null>(null);
  const anchor = useRef(0);
  const collision = mode === "collision",
    exporting = mode === "export";
  const comp = cel && compositionOf(p, cel);
  const layer =
    comp && p.layers[comp.layerIds.includes(layerId) ? layerId : (comp.layerIds.at(-1) ?? "")];
  const layerSource = layer?.source;
  const layerSize =
    layerSource &&
    (layerSource.type === "region" ? p.regions[layerSource.id].bounds : p.assets[layerSource.id]);
  const editingLayer = panel === "Layers" && layer && !collision && !exporting;
  const t = { ...identity, ...(editingLayer ? layer.transform : cel?.transform) };
  const { width: w, height: h } = sizes[current] ?? size;
  const widest = Math.max(1, ...sizes.map((s) => s.width)),
    tallest = Math.max(1, ...sizes.map((s) => s.height));
  const shapes = cel ? boxesFor(p, cel) : [];
  const locked = playing || !!cel?.locked || !!(editingLayer && layer?.locked);
  const drawMode = !collision && !exporting && (tool === "Pencil" || tool === "Erase");
  const working = busy || pending;
  const sources = p.rootOrder.regionIds.filter((id) => !p.regions[id].hidden);
  const feedback =
    failure || error ? (
      <div className="sb-error" role="alert">
        {ui(failure || error)}
      </div>
    ) : pending || painting ? (
      <p role="status">{phrase("Saving…")}</p>
    ) : null;
  const running = useRef(false);
  const run: Run = async (action) => {
    if (running.current || painting) return;
    running.current = true;
    setPending(true);
    fail("");
    try {
      await action();
    } catch (e) {
      fail(e instanceof Error ? e.message : "Could not apply the change.");
    } finally {
      setPending(false);
      running.current = false;
    }
  };
  const apply = (...commands: ProjectCommand[]) => run(() => edit(store, ...commands));
  function focusFrames(next: string[]) {
    setCursor(undefined);
    fail("");
    if (next.length) select(store, { selectedCelIds: next });
  }
  function jump(i: number) {
    if (!count) return;
    const index = (i + count) % count;
    anchor.current = index;
    focusFrames([cels[index].id]);
  }
  function play() {
    if (playing) jump(current);
    else if (count > 1) setCursor(current === count - 1 ? 0 : current);
  }
  useEffect(() => {
    if (!playing || !cel) return;
    const timer = setTimeout(() => {
      if (current === count - 1 && !seq.loop) jump(current);
      else setCursor((current + 1) % count);
    }, cel.durationMs);
    return () => clearTimeout(timer);
  }, [playing, current, cel, count, seq]);
  useEffect(() => {
    setCursor(undefined);
    setPreview(undefined);
    fail("");
    origin.current = null;
    drawingNow(false);
    setMove(undefined);
    setDraw(undefined);
  }, [mode, seq?.id]);
  useEffect(() => {
    const bar = strip.current,
      item = bar?.querySelector<HTMLElement>("[data-current=true]");
    if (bar && item) {
      const x = item.getBoundingClientRect().left - bar.getBoundingClientRect().left;
      if (x < 0 || x + item.offsetWidth > bar.clientWidth)
        bar.scrollLeft += x - bar.clientWidth / 2;
    }
  }, [current, cel?.id]);
  useEffect(() => {
    setPreview(undefined);
  }, [p, sheet]);
  const patches = (fn: (c: Cel) => CelPatch) =>
    ids
      .filter((id) => !p.cels[id].locked)
      .map((celId) => ({ type: "cel.update" as const, celId, patch: fn(p.cels[celId]) }));
  const change = (patch: Partial<LayerTransform>) => {
    if (locked || !cel) return;
    if (editingLayer)
      apply({ type: "layer.update", layerId: layer.id, patch: { transform: { ...t, ...patch } } });
    else apply(...patches((c) => ({ transform: { ...c.transform, ...patch } })));
  };
  const insertAt = cel ? Math.max(...ids.map((id) => seq.celIds.indexOf(id))) + 1 : 0;
  function insert(items: FrameInput[], fresh = false) {
    if (mode !== "animate") navigate("animate");
    setCursor(undefined);
    run(() => insertFrames(store, items, fresh ? undefined : seq, fresh ? 0 : insertAt));
  }
  function blank(fresh = false) {
    insert([{ kind: "blank", size: fresh ? size : { width: w, height: h } }], fresh);
    setTool("Pencil");
    setLayer("");
    setPanel("Frame");
  }
  const selectedCopies = () => ids.map((id) => copyOf(p, p.cels[id]));
  function remove() {
    const next = cels.filter((c) => !ids.includes(c.id));
    apply(
      ...ids.map((celId) => ({ type: "cel.remove" as const, celId, policy: "cascade" as const })),
      {
        type: "workspace.update",
        patch: { selectedCelIds: next.length ? [next[Math.min(current, next.length - 1)].id] : [] },
      },
    );
  }
  function shift(to: number, reverse = false, which = ids) {
    run(() => reorder(store, seq, which, to, reverse));
  }
  function loadFiles(files: File[], asLayers = false, library = false) {
    if (!files.length) return;
    run(() =>
      importImages(assets, files, (records) => {
        if (store.getSnapshot().project.id !== p.id) throw Error("Project changed during import.");
        const commands: ProjectCommand[] = records.map((asset) => ({
          type: "asset.import",
          asset,
        }));
        if (library) edit(store, ...commands);
        else if (asLayers && cel) {
          if (cel.locked) throw Error("Unlock this frame to add a layer.");
          const record = records[0];
          const { command, layer } = withLayer(p, cel, { type: "asset", id: record.id }, record);
          edit(store, ...commands, command);
          setLayer(layer.id);
          setPanel("Layers");
          setTool("Move");
        } else {
          insertFrames(
            store,
            records.map((asset) => ({ kind: "asset", asset })),
            seq,
            insertAt,
            records,
          );
          setPanel("Frame");
          setTool("Move");
          if (mode !== "animate") navigate("animate");
        }
      }),
    );
  }
  function addLayer(source: LayerSource) {
    if (!cel || cel.locked) return;
    const { command, layer } = withLayer(p, cel, source);
    apply(command);
    setLayer(layer.id);
    setPanel("Layers");
    setTool("Move");
  }
  function boxChange(next: CollisionShape[]) {
    if (!cel || cel.locked) return;
    if (next.some((b) => b.bounds.x + b.bounds.width > w || b.bounds.y + b.bounds.height > h)) {
      fail("Keep the boxes inside the frame.");
      return;
    }
    apply(...setBoxes(p, cel.id, next));
  }
  const addBox = (bounds: Rect) =>
    boxChange([...shapes, { id: crypto.randomUUID(), type: kind, tag: "body", bounds }]);
  function reset() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }
  const zoomBy = (n: number) => setZoom((v) => Math.min(8, Math.max(0.25, v + n)));
  const stage = useRef<HTMLElement>(null);
  const hasFrame = !!cel;
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    function wheel(e: WheelEvent) {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 0.25 : -0.25);
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [hasFrame]);
  const pasteBoxes = boxClip
    ? () => boxChange(boxClip.map((b) => ({ ...b, id: crypto.randomUUID() })))
    : undefined;
  const space = useRef(false);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        (e.target instanceof Element &&
          e.target.closest("input,textarea,select,[contenteditable=true],[role=tab],[role=combobox],[role=spinbutton],[role=slider],[role=option]")) ||
        document.querySelector("[role=dialog],[role=menu],[role=listbox]")
      )
        return;
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === "Escape") {
        if (playing) jump(current);
        setMulti(false);
        setPreview(undefined);
        return;
      }
      if (mod && e.key === "0") {
        reset();
        e.preventDefault();
        return;
      }
      if (!cel || pending || painting) return;
      if (e.code === "Space" && !mod) {
        if (e.target instanceof Element && e.target.closest("button,a")) return;
        space.current = true;
        e.preventDefault();
        return;
      }
      if (e.defaultPrevented) return;
      const step = e.shiftKey ? 10 : 1;
      if (!mod && e.key.startsWith("Arrow")) {
        e.preventDefault();
        if (e.target === art.current && !collision && !exporting && !playing) {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight")
            change({ x: t.x + (e.key === "ArrowLeft" ? -step : step) });
          else change({ y: t.y + (e.key === "ArrowUp" ? -step : step) });
        } else jump(current + (e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1));
        return;
      }
      if (playing || exporting) return;
      if (collision) {
        if (mod && e.key.toLowerCase() === "c") copyBoxes([...shapes]);
        else if (mod && e.key.toLowerCase() === "v" && pasteBoxes) pasteBoxes();
        else return;
        e.preventDefault();
        return;
      }
      switch ((mod ? "mod+" : "") + e.key.toLowerCase()) {
        case "mod+c":
          copy(selectedCopies());
          break;
        case "mod+v":
          if (clipboard.length) insert(clipboard);
          break;
        case "mod+d":
          insert(selectedCopies());
          break;
        case "mod+a":
          focusFrames([...seq.celIds]);
          break;
        case "backspace":
        case "delete":
          if (!ids.some((id) => p.cels[id].locked)) remove();
          break;
        case "p":
          setTool("Pencil");
          break;
        case "e":
          setTool("Erase");
          break;
        case "v":
          setTool("Move");
          break;
        case "g":
          setGuides(!guides);
          break;
        case "o":
          setOnion({ ...onion, enabled: !onion.enabled });
          break;
        default:
          return;
      }
      e.preventDefault();
    }
    function up(e: KeyboardEvent) {
      if (e.code === "Space" && space.current) {
        space.current = false;
        play();
      }
    }
    function blur() {
      space.current = false;
    }
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  });
  const art = useRef<HTMLDivElement>(null);
  function point(e: React.PointerEvent) {
    const rect = art.current!.getBoundingClientRect();
    return {
      x: Math.min(w, Math.max(0, Math.floor(((e.clientX - rect.left) * w) / rect.width))),
      y: Math.min(h, Math.max(0, Math.floor(((e.clientY - rect.top) * h) / rect.height))),
    };
  }
  function pointer(e: React.PointerEvent) {
    const a = origin.current;
    if (!a) return;
    const b = point(e);
    if (a.tool === "Pan") {
      space.current = false;
      setPan({ x: a.pan.x + e.clientX - a.screen.x, y: a.pan.y + e.clientY - a.screen.y });
      return;
    }
    if (a.tool === "Box") {
      const bounds = {
        x: Math.min(a.point.x, b.x),
        y: Math.min(a.point.y, b.y),
        width: Math.abs(b.x - a.point.x),
        height: Math.abs(b.y - a.point.y),
      };
      if (e.type === "pointerup") {
        setDraw(undefined);
        if (bounds.width && bounds.height) addBox(bounds);
      } else setDraw(bounds);
    } else if (a.tool === "Move") {
      const align = (v: number, n: number) => {
        const target = [0, n / 3, n / 2, (n * 2) / 3, n]
          .map((v) => v - (editingLayer ? 0 : n / 2))
          .find((x) => Math.abs(x - v) < Math.min(n / 12, preferences.snapThreshold));
        return !e.altKey && snap && target !== undefined ? Math.round(target) : v;
      };
      const next = { x: align(t.x + b.x - a.point.x, w), y: align(t.y + b.y - a.point.y, h) };
      if (e.type === "pointerup") {
        setMove(undefined);
        if (b.x !== a.point.x || b.y !== a.point.y) change(next);
      } else setMove(next);
    } else {
      const canvas = paint.current!;
      stroke(canvas.getContext("2d")!, a.last, b, brush, a.tool === "Erase" ? null : color);
      a.last = b;
      if (e.type === "pointerup") saveStroke(canvas);
    }
  }

  const ink =
    layer &&
    layer.source.type === "asset" &&
    p.assets[layer.source.id].provenance.source === "paint" &&
    layer.visible !== false &&
    !layer.locked &&
    layer.transform.x === w / 2 &&
    layer.transform.y === h / 2 &&
    layer.transform.rotation === 0 &&
    layer.transform.scaleX === 1 &&
    layer.transform.scaleY === 1 &&
    !layer.transform.flipX &&
    !layer.transform.flipY
      ? layer
      : undefined;
  const [ready, prepared] = useState("");
  const paintKey = cel?.id + ":" + (ink?.source.id ?? "");
  const [reload, refresh] = useState(0);
  const queue = useRef(Promise.resolve());
  const strokes = useRef(0);
  const activeInk = useRef<string | undefined>(undefined);

  useEffect(() => {
    const canvas = paint.current;
    if (!canvas || !drawMode || strokes.current) return;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, w, h);
    prepared("");
    let stopped = false;
    async function load() {
      if (ink) {
        const img = await createImageBitmap(await assets.getBlob(ink.source.id));
        if (!stopped) ctx.drawImage(img, 0, 0);
        img.close();
      }
      if (!stopped) prepared(paintKey);
    }
    void load().catch(() => {
      if (!stopped) fail("Could not load this paint layer.");
    });
    return () => {
      stopped = true;
    };
  }, [assets, paintKey, drawMode, w, h, reload, playing]);
  function saveStroke(canvas: HTMLCanvasElement) {
    if (strokes.current === 0) activeInk.current = ink?.id;
    strokes.current++;
    setPainting(true);
    const snapshot = png(canvas);
    queue.current = queue.current.then(async () => {
      try {
        const file = new File([await snapshot], "Paint.png", { type: "image/png" });
        await importImages(
          assets,
          [file],
          ([asset]) => {
            const next = store.getSnapshot().project;
            if (next.id !== p.id || !next.cels[cel.id] || next.cels[cel.id].locked)
              throw Error("Frame changed while drawing.");
            const source: LayerSource = { type: "asset", id: asset.id };
            const commands: ProjectCommand[] = [{ type: "asset.import", asset }];
            const ink = activeInk.current ? next.layers[activeInk.current] : undefined;
            if (ink) {
              if (ink.compositionId !== compositionOf(next, next.cels[cel.id])?.id || ink.locked)
                throw Error("Layer changed while drawing.");
              commands.push({ type: "layer.update", layerId: ink.id, patch: { source } });
              if (
                !clipboard.some(
                  (item) => item.kind === "copy" && item.project.assets[ink.source.id],
                ) &&
                !Object.values(next.layers).some(
                  (l) => l.id !== ink.id && l.source.id === ink.source.id,
                ) &&
                !Object.values(next.regions).some((r) => r.assetId === ink.source.id)
              )
                commands.push({ type: "asset.remove", assetId: ink.source.id, policy: "reject" });
            } else {
              const added = withLayer(next, next.cels[cel.id], source, asset);
              activeInk.current = added.layer.id;
              commands.push(added.command);
              setLayer(added.layer.id);
            }
            edit(store, ...commands);
          },
          true,
        );
      } catch (e) {
        fail(e instanceof Error ? e.message : "Could not save this stroke.");
      } finally {
        if (--strokes.current === 0) {
          setPainting(false);
          refresh((v) => v + 1);
        } else if (activeInk.current) setLayer(activeInk.current);
      }
    });
  }
  function start(e: React.PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0 || playing || working || exporting) return;
    const active = space.current ? "Pan" : collision ? "Box" : tool;
    if (active !== "Pan" && locked) return;
    if (active === "Pencil" || active === "Erase") {
      if (ready !== paintKey && !strokes.current) return;
      if (active === "Erase" && !ink) {
        fail("Select an unlocked paint layer to erase.");
        return;
      }
      if (
        (cel.transform &&
          Object.entries(cel.transform).some(
            ([k, v]) => identity[k as keyof LayerTransform] !== v,
          )) ||
        (cel.pivot && (cel.pivot.x !== w / 2 || cel.pivot.y !== h / 2))
      ) {
        fail("Center the pivot and reset the frame transform before drawing.");
        return;
      }
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const a = point(e);
    origin.current = {
      point: a,
      last: a,
      screen: { x: e.clientX, y: e.clientY },
      tool: active,
      pan,
    };
    drawingNow(true);
    pointer(e);
  }
  const fileInput = (
    <input
      type="file"
      ref={input}
      multiple
      hidden
      accept="image/png,image/jpeg,image/webp"
      onChange={(e) => {
        loadFiles(Array.from(e.target.files ?? []));
        e.target.value = "";
      }}
    />
  );
  const ratio = (
    <label>
      {phrase("Canvas ratio")}
      <ChoiceField
        aria-label={phrase("Aspect ratio")}
        className="sb-field"
        value=""
        onValueChange={(nextValue) => {
          const [a, b] = nextValue.split(":").map(Number);
          setSize({ ...size, height: Math.max(1, Math.round((size.width * b) / a)) });
        }}
      >
        <option value="" disabled>
          {phrase("Custom size")}
        </option>
        {["1:1", "4:3", "3:2", "21:9", "16:9", "3:4", "4:5", "2:3", "9:16", "5:4"].map((r) => (
          <option key={r}>{r}</option>
        ))}
      </ChoiceField>
    </label>
  );
  const chooseSequence = (
    <div className="ed-row" inert={painting}>
      <ChoiceField
        className="sb-field"
        aria-label={phrase("Sequence")}
        value={seq?.id ?? ""}
        onValueChange={(nextValue) => select(store, { selectedSequenceId: nextValue, selectedCelIds: [] })}
      >
        {sequenceIds.map((id) => (
          <option key={id} value={id}>
            {p.sequences[id].name}
          </option>
        ))}
      </ChoiceField>
      {icon("New animation", <Plus />, () => insert([], true))}
      {icon(
        "Duplicate animation",
        <Files />,
        () =>
          run(() =>
            insertFrames(
              store,
              cels.map((c) => copyOf(p, c)),
              undefined,
              0,
              [],
              seq,
            ),
          ),
        !seq,
      )}
      {icon(
        "Delete animation",
        <Trash2 />,
        () => apply({ type: "sequence.remove", sequenceId: seq.id, policy: "cascade" }),
        !seq,
      )}
    </div>
  );
  const dropImages = {
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDrop: (e: React.DragEvent) => {
      if (e.defaultPrevented) return;
      e.preventDefault();
      const id = e.dataTransfer.getData("application/x-sprite-boy-source");
      if (!id) {
        loadFiles(Array.from(e.dataTransfer.files));
        return;
      }
      const entry: FrameInput | undefined = p.rootOrder.regionIds.includes(id)
        ? { kind: "region", id }
        : p.rootOrder.assetIds.includes(id) && p.assets[id].media.type === "image"
          ? { kind: "asset", asset: p.assets[id] }
          : undefined;
      if (!entry) return;
      const target = (e.target as HTMLElement).closest<HTMLElement>("[data-index]");
      if (target && seq) run(() => insertFrames(store, [entry], seq, Number(target.dataset.index)));
      else insert([entry]);
    },
  };
  const library = (
    <Library
      project={p}
      assets={assets}
      apply={apply}
      useFrame={(input) => insert([input])}
      addLayer={cel && !cel.locked ? addLayer : undefined}
      importFiles={loadFiles}
      run={run}
    />
  );
  const useSlices = (
    <Button variant="secondary"
      className={btn}
      disabled={!sources.length}
      onClick={() =>
        run(() => startSequence(store, sources, "Animation " + (sequenceIds.length + 1)))
      }
    >
      {phrase("Use all slices (")}{sources.length})
    </Button>
  );
  if (!cel)
    return (
      <main className="sb-work ed-empty" data-studio-workspace-content={mode} {...dropImages}>
        {fileInput}
        <section className="sb-stage">
          <div className="sb-intro surface-card">
            <h1>{phrase("Animate by hand")}</h1>
            <p>{phrase("Start with an empty canvas or drop one image per frame.")}</p>
            <div className="ed-size">
              {ratio}
              <div className="sb-line">
                <Field
                  label={phrase("Width")}
                  value={size.width}
                  min={1}
                  max={4096}
                  onChange={(width) => setSize({ ...size, width })}
                />
                <Field
                  label={phrase("Height")}
                  value={size.height}
                  min={1}
                  max={4096}
                  onChange={(height) => setSize({ ...size, height })}
                />
              </div>
            </div>
            <div className="sb-line">
              <Button variant="default"
                className={primary}
                disabled={working}
                onClick={() => {
                  blank();
                }}
              >
                {phrase("New empty canvas")}
              </Button>
              <Button variant="secondary" className={btn} onClick={() => input.current?.click()}>
                {phrase("Import images")}
              </Button>
            </div>
            {feedback}
          </div>
        </section>
        <aside className="sb-aside">
          {seq && (
            <>
              <h2>{phrase("Animation")}</h2>
              {chooseSequence}
            </>
          )}
          {useSlices}
          <Button variant="secondary" className={btn} onClick={() => navigate("slice")}>
            {phrase("Go to Slice")}
          </Button>
          {library}
        </aside>
      </main>
    );
  const mixedSources = track.regions.some((region) => region.assetId !== track.regions[0].assetId);
  const sheetOptions = track.baked || mixedSources || preview ? sheet : undefined;
  const frameRender = (i: number) => renderFrame(p, assets, cels[i]);
  const data = exporting ? snippet(p, track, code, scale, sheetOptions) : "";
  function exportFile(format: Parameters<typeof downloadReel>[0]) {
    run(async () => {
      await downloadReel(
        format,
        p,
        assets,
        store.getSnapshot().revision,
        track,
        current,
        scale,
        sheetOptions,
      );
      showToast(format + " ready.", "success");
    });
  }
  const toCompose = () => {
    if (cel.source.type === "region") compose(cel.source.regionId);
    else if (comp) {
      select(store, { selectedCompositionId: comp.id, selectedLayerId: layer?.id });
      navigate("compose");
    }
  };
  function choose(i: number, e: React.MouseEvent) {
    if (e.shiftKey) {
      focusFrames(seq.celIds.slice(Math.min(anchor.current, i), Math.max(anchor.current, i) + 1));
      return;
    }
    if (e.ctrlKey || e.metaKey || multi) {
      const id = cels[i].id;
      focusFrames(ids.includes(id) ? ids.filter((v) => v !== id) : [...ids, id]);
      return;
    }
    jump(i);
  }
  const guidePositions = [1 / 3, 1 / 2, 2 / 3];
  const rect = (r: Rect) => ({
    left: (r.x / w) * 100 + "%",
    top: (r.y / h) * 100 + "%",
    width: (r.width / w) * 100 + "%",
    height: (r.height / h) * 100 + "%",
  });
  const currentImage = images.get(cel.id);
  return (
    <main className="sb-work ed" data-studio-workspace-content={mode} {...dropImages}>
      {fileInput}
      <section className="sb-stage" aria-label={phrase("Preview")} ref={stage}>
        <div className="sb-meta">
          <span>
            {seq.name} · {pad(current + 1)} / {pad(count)}
          </span>
          <span>
            {w} × {h} px
          </span>
        </div>
        {!collision && !exporting && (
          <div className="ed-palette">
            {icon("Move · V", <Move />, () => setTool("Move"), false, tool === "Move")}
            {icon("Pencil · P", <Pencil />, () => setTool("Pencil"), false, tool === "Pencil")}
            {icon("Eraser · E", <Eraser />, () => setTool("Erase"), false, tool === "Erase")}
            {icon("Pan · Space + drag", <Hand />, () => setTool("Pan"), false, tool === "Pan")}
            <input
              type="color"
              aria-label={phrase("Ink")}
              value={color}
              onChange={(e) => {
                setColor(e.target.value);
                setTool("Pencil");
              }}
            />
            {icon("Guides · G", <Grid2X2 />, () => setGuides(!guides), false, guides)}
            {icon("Snap · Alt to bypass", <Magnet />, () => setSnap(!snap), false, snap)}
          </div>
        )}
        {preview && exporting ? (
          <img className="ed-preview" src={preview} alt={phrase("Sheet preview")} />
        ) : (
          <div
            ref={art}
            className="sb-art ed-art"
            tabIndex={0}
            aria-label={phrase("Frame canvas")}
            style={
              {
                width:
                  "min(" +
                  ((58 * w) / widest) * zoom +
                  "cqw," +
                  ((72 * w) / tallest) * zoom +
                  "cqh,var(--ed-cap,100000px))",
                "--ed-mobile": px(((188 * w) / tallest) * zoom),
                aspectRatio: String(w / h),
                transform: "translate(" + px(pan.x) + "," + px(pan.y) + ")",
                cursor:
                  collision || drawMode
                    ? "crosshair"
                    : exporting
                      ? "default"
                      : tool === "Pan"
                        ? "grab"
                        : "move",
              } as React.CSSProperties
            }
            onPointerDown={start}
            onPointerMove={pointer}
            onPointerUp={(e) => {
              pointer(e);
              drawingNow(false);
              origin.current = null;
            }}
            onPointerCancel={() => {
              origin.current = null;
              drawingNow(false);
              setMove(undefined);
              setDraw(undefined);
              refresh((v) => v + 1);
            }}
          >
            {onion.enabled &&
              !playing &&
              !collision &&
              !exporting &&
              cels
                .slice(Math.max(0, current - onion.before), current + 1 + onion.after)
                .map((c) => {
                  const diff = cels.indexOf(c) - current;
                  return (
                    diff !== 0 &&
                    images.has(c.id) && (
                      <img
                        key={c.id}
                        className="ed-ghost"
                        alt={ui("Onion " + diff)}
                        src={images.get(c.id)}
                        style={{
                          opacity: onion.opacity / 100 / Math.abs(diff),
                          width: (sizes[current + diff].width * 100) / w + "%",
                          height: (sizes[current + diff].height * 100) / h + "%",
                          left: "50%",
                          top: "50%",
                          transform: "translate(-50%,-50%)",
                        }}
                      />
                    )
                  );
                })}
            {currentImage && (
              <img
                className="ed-current"
                alt={ui("Frame " + (current + 1))}
                src={currentImage}
                style={
                  move
                    ? {
                        transform:
                          "translate(" +
                          ((move.x - t.x) * 100) / w +
                          "%," +
                          ((move.y - t.y) * 100) / h +
                          "%)",
                      }
                    : undefined
                }
              />
            )}
            {drawMode && !playing && (
              <canvas
                ref={paint}
                width={w}
                height={h}
                className="ed-ink"
                style={{ opacity: drawing || painting ? 1 : 0 }}
              />
            )}
            {guides &&
              !playing &&
              !exporting &&
              guidePositions.map((n) => (
                <React.Fragment key={n}>
                  <i style={{ left: 100 * n + "%", height: "100%" }} />
                  <i style={{ top: 100 * n + "%", width: "100%" }} />
                </React.Fragment>
              ))}
            {collision &&
              shapes.map((shape) => (
                <span
                  key={shape.id}
                  className={"sb-box " + shape.type}
                  style={rect(shape.bounds)}
                />
              ))}
            {draw && <span className="sb-box" style={rect(draw)} />}
          </div>
        )}
        <div className="ed-zoom">
          {icon("Zoom out", <ZoomOut />, () => zoomBy(-0.25))}
          <Button variant="secondary" className={btn} onClick={reset} title={phrase("Reset view · Ctrl+0")}>
            {Math.round(zoom * 100)}%
          </Button>
          {icon("Zoom in", <ZoomIn />, () => zoomBy(0.25))}
        </div>
      </section>
      <aside className="sb-aside">
        {chooseSequence}
        {feedback}
        {collision ? (
          <Boxes
            shapes={shapes}
            change={boxChange}
            size={sizes[current]}
            kind={kind}
            setKind={setKind}
            add={addBox}
            copy={() => copyBoxes([...shapes])}
            paste={pasteBoxes}
          />
        ) : exporting ? (
          <>
            <h2>{phrase("Download")}</h2>
            <p>
              {ui(track.baked
                ? "PNG and ZIP include your edits. Use the sheet below with the code."
                : "PNG saves this frame. ZIP includes every project slice and the manifest.")}
            </p>
            <div className="ed-grid ed-pair">
              {(["PNG", "ZIP", "GIF", "JSON", "Phaser 3", "Godot"] as const).map((format) => (
                <Button variant={format === "GIF" ? "default" : "secondary"}
                  className={format === "GIF" ? primary : btn}
                  disabled={pending}
                  key={format}
                  onClick={() => exportFile(format)}
                >
                  <Download />
                  {format}
                </Button>
              ))}
            </div>
            <Button variant="secondary" className={btn} onClick={() => run(() => saveFull(p, assets))}>
              {phrase("Save full project")}
            </Button>
            <details open={track.baked}>
              <summary>{phrase("Spritesheet PNG")}</summary>
              <div className="ed-stack">
                <ChoiceField
                  className="sb-field"
                  aria-label={phrase("Layout")}
                  value={sheet.style}
                  onValueChange={(nextValue) =>
                    setSheet({
                      ...sheet,
                      style: nextValue as SheetSettings["style"],
                      line: nextValue === "Grid only" ? Math.max(sheet.line, 1) : sheet.line,
                    })
                  }
                >
                  {["Full sheet", "Grid only", "Numbered"].map((v) => (
                    <option key={v} value={v}>{ui(v)}</option>
                  ))}
                </ChoiceField>
                <div className="ed-grid ed-pair">
                  {(["columns", "line", "marginX", "marginY", "gapX", "gapY"] as const).map(
                    (k, i) => (
                      <Field
                        key={k}
                        label={ui(["Columns", "Line", "Margin X", "Margin Y", "Gap X", "Gap Y"][i])}
                        value={sheet[k]}
                        min={k === "columns" || (k === "line" && sheet.style === "Grid only") ? 1 : 0}
                        max={256}
                        onChange={(v) => setSheet({ ...sheet, [k]: v })}
                      />
                    ),
                  )}
                </div>
                <div className="sb-line">
                  {(["background", "grid"] as const).map((k) => (
                    <label key={k}>
                      {ui(k)}
                      <input
                        type="color"
                        value={sheet[k] || "#111111"}
                        onChange={(e) => setSheet({ ...sheet, [k]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
                <label>
                  <Checkbox

                    checked={!sheet.background}
                    onCheckedChange={() =>
                      setSheet({ ...sheet, background: sheet.background ? "" : "#111111" })
                    }
                  />{" "}
                  {phrase("Transparent")}
                </label>
                <Button variant="secondary"
                  className={btn}
                  onClick={() =>
                    preview
                      ? setPreview(undefined)
                      : run(async () =>
                          setPreview((await renderSheet(sizes, sheet, frameRender)).toDataURL()),
                        )
                  }
                >
                  {ui(preview ? "Back to frame" : "Preview sheet")}
                </Button>
                <Button variant="secondary"
                  className={btn}
                  onClick={() =>
                    run(async () =>
                      download(
                        await png(await renderSheet(sizes, sheet, frameRender)),
                        "sheet.png",
                      ),
                    )
                  }
                >
                  {phrase("Download snapshot")}
                </Button>
              </div>
            </details>
            <details>
              <summary>{phrase("Animation data")}</summary>
              <div className="ed-stack">
                <label>
                  {phrase("Format")}
                  <ChoiceField
                    className="sb-field"
                    value={code}
                    onValueChange={(nextValue) => setCode(nextValue as TextFormat)}
                  >
                    {["JSON", "Phaser 3", "Godot", "Unity JSON"].map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </ChoiceField>
                </label>
                <label>
                  {phrase("Scale")}
                  <ChoiceField
                    className="sb-field"
                    value={scale}
                    onValueChange={(nextValue) => setScale(+nextValue)}
                  >
                    {[1, 2, 4].map((n) => (
                      <option key={n} value={n}>
                        {ui(n)}×
                      </option>
                    ))}
                  </ChoiceField>
                </label>
                <Textarea readOnly rows={6} aria-label={phrase("Animation code")} value={data} />
                <Button variant="secondary"
                  className={btn}
                  onClick={() => run(() => navigator.clipboard.writeText(data))}
                >
                  {phrase("Copy code")}
                </Button>
                <Button variant="secondary" className={btn} onClick={() => exportFile(code)}>
                  {phrase("Download code")}
                </Button>
              </div>
            </details>
            <Button variant="secondary" className={btn} onClick={toCompose}>
              {phrase("Open in Compose")}
            </Button>
            {slicerImage && (
              <Button variant="secondary" className={btn} onClick={handleSaveProject}>
                {phrase("Save original sheet JSON")}
              </Button>
            )}
            {!!sources.length && (
              <Button variant="secondary" className={btn} onClick={more}>
                {phrase("More tools")}
              </Button>
            )}
          </>
        ) : (
          <>
            <Tabs value={panel} onValueChange={(value) => setPanel(value as Mode)} appearance="underline">
              <TabsList className="ed-tabs" aria-label={phrase("Properties")}>
                {(["Frame", "Layers", "Onion", "Library", "Playback"] as const).map((n) =>
                  <TabsTrigger key={n} value={n}>{ui(n)}</TabsTrigger>
                )}
              </TabsList>
            </Tabs>
            {panel === "Frame" ? (
              <>
                <div className="ed-header">
                  <h2>{ui(ids.length > 1 ? ids.length + " frames" : "Frame " + pad(current + 1))}</h2>
                  {icon(
                    cel.locked ? "Unlock frame" : "Lock frame",
                    cel.locked ? <Unlock /> : <Lock />,
                    () =>
                      apply({ type: "cel.update", celId: cel.id, patch: { locked: !cel.locked } }),
                  )}
                </div>
                {drawMode && (
                  <>
                    <div className="sb-line">
                      <Field label={phrase("Brush px")} value={brush} min={1} max={64} onChange={setBrush} />
                      <label>
                        {phrase("Ink")}
                        <input
                          className="sb-field"
                          value={color}
                          type="color"
                          onChange={(e) => setColor(e.target.value)}
                        />
                      </label>
                    </div>
                    <p>
                      {ink ? phrase("Draw or erase on")+" "+ink.name+"." : phrase("Draw to add a paint layer.")}
                    </p>
                  </>
                )}
                <fieldset disabled={locked} className="ed-stack">
                  <Field
                    label={phrase("Duration ms")}
                    value={cel.durationMs}
                    min={1}
                    max={60000}
                    reset={1000 / seq.fps}
                    onChange={(durationMs) => apply(...patches(() => ({ durationMs })))}
                  />
                  <Transform
                    value={t}
                    change={change}
                    size={sizes[current]}
                    source={sizes[current]}
                    pivot={cel.pivot ?? { x: w / 2, y: h / 2 }}
                    onPivot={(pivot) => apply(...patches(() => ({ pivot })))}
                  />
                </fieldset>
                <Button variant="secondary" className={btn} onClick={more}>
                  {phrase("Align frames")}
                </Button>
                <Button variant="secondary" className={btn} onClick={toCompose}>
                  {phrase("Open in Compose")}
                </Button>
              </>
            ) : panel === "Playback" ? (
              <>
                <h2>{phrase("Playback")}</h2>
                <NameField
                  label={phrase("Animation name")}
                  value={seq.name}
                  change={(name) =>
                    apply({ type: "sequence.update", sequenceId: seq.id, patch: { name } })
                  }
                />
                <Field
                  label={phrase("Frames per second")}
                  value={seq.fps}
                  min={1}
                  max={60}
                  reset={12}
                  onChange={(fps) => run(() => setPlayback(store, seq, fps, seq.loop))}
                />
                <label>
                  <Checkbox

                    checked={seq.loop}
                    onCheckedChange={() => run(() => setPlayback(store, seq, seq.fps, !seq.loop))}
                  />{" "}
                  {phrase("Loop")}
                </label>
                <label>
                  {phrase("Timeline size ·")} {thumb}%
                  <Slider aria-label={phrase("Timeline size")} min={70} max={150} step={10}
                    value={thumb} onValueChange={(n) => setThumb(Number(n))} />
                </label>
                <Button variant="default" className={primary} onClick={() => navigate("export")}>
                  {phrase("Export animation")}
                </Button>
                <Button variant="secondary" className={btn} onClick={more}>
                  {phrase("Align frames")}
                </Button>
                {useSlices}
              </>
            ) : panel === "Onion" ? (
              <>
                <h2>{phrase("Onion skin")}</h2>
                <label>
                  <Checkbox

                    checked={onion.enabled}
                    onCheckedChange={() => setOnion({ ...onion, enabled: !onion.enabled })}
                  />{" "}
                  {phrase("Show neighbors · O")}
                </label>
                <div className="sb-line">
                  {(["before", "after"] as const).map((k) => (
                    <Field
                      key={k}
                      label={ui(k === "before" ? "Before" : "After")}
                      value={onion[k]}
                      min={0}
                      max={5}
                      onChange={(v) => setOnion({ ...onion, enabled: true, [k]: v })}
                    />
                  ))}
                </div>
                <Field
                  label={phrase("Onion opacity %")}
                  value={onion.opacity}
                  min={1}
                  max={100}
                  onChange={(opacity) => setOnion({ ...onion, opacity })}
                />
                <p>{phrase("Neighbors fade with distance. Play hides them until you pause.")}</p>
                <label>
                  <Checkbox  checked={guides} onCheckedChange={() => setGuides(!guides)} />{" "}
                  {phrase("Center and thirds · G")}
                </label>
                <label>
                  <Checkbox  checked={snap} onCheckedChange={() => setSnap(!snap)} /> {phrase("Snap to guides")}
                </label>
                <p>{phrase("Hold Alt to bypass snapping. Drag on the canvas to move the frame.")}</p>
              </>
            ) : panel === "Library" ? (
              library
            ) : (
              <>
                <h2>{phrase("Layers")}</h2>
                <div className="ed-row">
                  <label className={btn}>
                    {phrase("Import layer")}
                    <input
                      hidden
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => {
                        loadFiles(Array.from(e.target.files ?? []), true);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <Button variant="secondary" className={btn} onClick={() => setPanel("Library")}>
                    {phrase("Library")}
                  </Button>
                </div>
                {cel.source.type === "region" && (
                  <p>{phrase("Sheet slice · Add a layer or draw over the original.")}</p>
                )}
                {comp &&
                  [...comp.layerIds].reverse().map((id) => {
                    const l = p.layers[id];
                    return (
                      <div className="ed-row" key={id}>
                        <Button variant="secondary"
                          className={btn}
                          aria-pressed={layer?.id === id}
                          onClick={() => {
                            setLayer(id);
                            setTool("Move");
                          }}
                        >
                          {l.name || "Layer"}
                        </Button>
                        <Button variant="secondary"
                          className={btn}
                          onClick={() =>
                            apply({
                              type: "layer.update",
                              layerId: id,
                              patch: { visible: l.visible === false },
                            })
                          }
                        >
                          {ui(l.visible === false ? "Show" : "Hide")}
                        </Button>
                        {icon(
                          l.locked ? "Unlock layer" : "Lock layer",
                          l.locked ? <Unlock /> : <Lock />,
                          () =>
                            apply({
                              type: "layer.update",
                              layerId: id,
                              patch: { locked: !l.locked },
                            }),
                        )}
                      </div>
                    );
                  })}
                {comp && layer && layerSize && (
                  <fieldset disabled={locked} className="ed-stack">
                    <NameField
                      label={phrase("Layer name")}
                      value={layer.name ?? "Layer"}
                      change={(name) =>
                        apply({ type: "layer.update", layerId: layer.id, patch: { name } })
                      }
                    />
                    <div className="ed-row">
                      {[-1, 1].map((delta) => {
                        const toIndex = comp.layerIds.indexOf(layer.id) + delta;
                        return (
                          <Button variant="secondary"
                            key={delta}
                            className={btn}
                            disabled={toIndex < 0 || toIndex >= comp.layerIds.length}
                            onClick={() =>
                              apply({ type: "layer.reorder", layerId: layer.id, toIndex })
                            }
                          >
                            {ui(delta < 0 ? "Down" : "Up")}
                          </Button>
                        );
                      })}
                      {icon("Duplicate layer", <Files />, () =>
                        apply({ type: "layer.duplicate", layerId: layer.id }),
                      )}
                      {icon("Delete layer", <Trash2 />, () =>
                        apply({ type: "layer.remove", layerId: layer.id }),
                      )}
                    </div>
                    <Transform value={t} change={change} size={sizes[current]} source={layerSize} />
                  </fieldset>
                )}
                <Button variant="secondary" className={btn} onClick={toCompose}>
                  {phrase("Open in Compose")}
                </Button>
              </>
            )}
          </>
        )}
      </aside>

      <section className="sb-tray" aria-label={phrase("Frames")} inert={painting}>
        <div className="sb-tools">
          <div className="sb-line">
            {icon("Previous frame", <ArrowLeft />, () => jump(current - 1), count < 2)}
            <Button variant="default" className={primary} disabled={count < 2} onClick={play} title="Space">
              {playing ? <Pause /> : <Play />}
              {ui(playing ? "Pause" : "Play")}
            </Button>
            {icon("Stop", <Square />, () => jump(0))}
            {icon("Next frame", <ArrowRight />, () => jump(current + 1), count < 2)}
            <Button variant="secondary"
              className={btn}
              title={phrase("Playback settings")}
              onClick={() => {
                navigate("animate");
                setPanel("Playback");
              }}
            >
              {seq.fps} fps
            </Button>
          </div>
          {!exporting && !collision && (
            <div className="sb-line">
              <Button variant="secondary" className={btn} onClick={() => blank()}>
                <Plus />
                {phrase("Frame")}
              </Button>
              {icon("Import images", <ImagePlus />, () => input.current?.click())}
              <Button variant="secondary"
                className={btn}
                aria-pressed={multi}
                aria-label={phrase("Select multiple")}
                title={phrase("Select multiple")}
                onClick={() => setMulti(!multi)}
              >
                <CheckCheck />
                {phrase("Select")}
              </Button>
              {icon("Earlier", <ChevronLeft />, () => shift(current - 1), current === 0)}
              {icon(
                "Later",
                <ChevronRight />,
                () => shift(current + 1),
                current + ids.length >= count,
              )}
              {icon("Duplicate · Ctrl+D", <Files />, () => insert(selectedCopies()))}
              {icon("Copy · Ctrl+C", <Copy />, () => copy(selectedCopies()))}
              {icon(
                "Paste · Ctrl+V",
                <ClipboardPaste />,
                () => insert(clipboard),
                !clipboard.length,
              )}
              {icon(
                "Reverse selection or sequence",
                <ArrowLeftRight />,
                () => shift(0, true, ids.length === 1 ? [...seq.celIds] : ids),
                count < 2,
              )}
              {icon(
                "Delete frames · Del",
                <Trash2 />,
                remove,
                ids.some((id) => p.cels[id].locked),
              )}
            </div>
          )}
          <span className="sb-count">
            {pad(current + 1)} / {pad(count)}
          </span>
        </div>
        {multi && (
          <div className="ed-select-tip">{phrase("Tap to select frames. Drag to move the selection.")}</div>
        )}
        <div
          className="sb-strip"
          ref={strip}
          style={{ "--ed-size": thumb / 100 } as React.CSSProperties}
        >
          {page > 0 && <Button variant="ghost" onClick={() => jump(page - 1)}>{phrase("Previous")}</Button>}
          {cels.slice(page, page + 48).map((c, j) => {
            const i = page + j;
            return (
              <button
                key={c.id}
                data-index={i}
                data-current={current === i}
                data-drop={drop === i}
                aria-label={ui("Frame " + (i + 1))}
                aria-pressed={playing ? current === i : ids.includes(c.id)}
                onPointerDown={(e) => {
                  if (e.button !== 0 || playing) return;
                  scrolled.current = false;
                  drag.current = { x: e.clientX, y: e.clientY, index: i };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  const a = drag.current;
                  if (!a || Math.abs(e.clientX - a.x) < 6) return;
                  if (e.pointerType === "touch" && !multi && strip.current) {
                    strip.current.scrollLeft += a.x - e.clientX;
                    a.x = e.clientX;
                    scrolled.current = true;
                    return;
                  }
                  const hit = document
                    .elementFromPoint(e.clientX, e.clientY)
                    ?.closest<HTMLElement>("[data-index]");
                  if (hit) setDrop(Number(hit.dataset.index));
                }}
                onPointerUp={() => {
                  if (drag.current && drop !== undefined && drop !== i) {
                    const which = ids.includes(c.id) ? ids : [c.id];
                    focusFrames(which);
                    shift(drop, false, which);
                    drag.current = null;
                  }
                  setDrop(undefined);
                }}
                onPointerCancel={() => {
                  drag.current = null;
                  setDrop(undefined);
                }}
                onClick={(e) => {
                  if (!e.detail || (drag.current && !scrolled.current)) choose(i, e);
                  drag.current = null;
                }}
              >
                {preferences.frameLabel.visible && (
                  <small
                    data-position={preferences.frameLabel.position}
                    style={{
                      fontSize: preferences.frameLabel.fontSize,
                      background:
                        preferences.frameLabel.position === "outside-top"
                          ? ""
                          : preferences.frameLabel.color,
                      opacity: preferences.frameLabel.opacity,
                    }}
                  >
                    {pad(i + 1)} {ui(c.locked ? "· L" : "")}
                  </small>
                )}
                {images.has(c.id) && <img alt="" draggable={false} src={images.get(c.id)} />}
                <span>{Math.round(c.durationMs)} ms</span>
              </button>
            );
          })}
          {page + 48 < count && <Button variant="ghost" onClick={() => jump(page + 48)}>{phrase("Next")}</Button>}
        </div>
        <div className="ed-hint">
          {phrase("Space · Play ← → · Step Shift · Range Ctrl · Select Ctrl+D · Duplicate Ctrl+C / V · Copy / paste Ctrl+Z / Y · Undo / redo")}
        </div>
      </section>
    </main>
  );
}
