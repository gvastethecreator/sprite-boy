import type {
  AssetRecord,
  Cel,
  CollisionShape,
  Composition,
  Dimensions,
  Layer,
  LayerSource,
  ProjectCommand,
  Sequence,
  StudioProject,
  WorkspacePatch,
} from "../project";
import type { DeepReadonly, ProjectStore } from "../stores";
import { edit } from "./edit";

export type Snapshot = DeepReadonly<StudioProject>;
type Frame = DeepReadonly<Cel>;
export const identity = {
  x: 0,
  y: 0,
  rotation: 0,
  scaleX: 1,
  scaleY: 1,
  flipX: false,
  flipY: false,
  opacity: 1,
};
const uid = () => crypto.randomUUID();
export function stamps() {
  const time = new Date().toISOString();
  return { createdAt: time, updatedAt: time };
}
export function select(store: ProjectStore, patch: WorkspacePatch) {
  const { result } = store.dispatch({
    command: { type: "workspace.update", patch },
    metadata: {
      commandId: uid(),
      origin: "user",
      history: "ignore",
      issuedAt: new Date().toISOString(),
    },
  });
  if (!result.ok) throw Error(result.diagnostics[0].message);
}
export function compositionOf(p: Snapshot, frame: Frame) {
  const source = frame.source;
  if (source.type === "region") return;
  if (source.type === "composition") return p.compositions[source.compositionId];
  const v = p.variantSets[source.variantSetId];
  return p.compositions[v.variants[v.activeVariant]!];
}
export function frameSize(p: Snapshot, frame: Frame): Dimensions {
  const s = frame.source;
  return s.type === "region" ? p.regions[s.regionId].bounds : compositionOf(p, frame)!;
}
export function newLayer(
  p: Snapshot,
  composition: Dimensions & { id: string },
  source: LayerSource,
  record?: AssetRecord,
): Layer {
  const item = record ?? (source.type === "asset" ? p.assets[source.id] : p.regions[source.id]);
  const size = "bounds" in item ? item.bounds : item;
  const scale = Math.min(1, composition.width / size.width, composition.height / size.height);
  return {
    id: uid(),
    compositionId: composition.id,
    name: item.name || "Layer",
    source,
    transform: {
      ...identity,
      x: composition.width / 2,
      y: composition.height / 2,
      scaleX: scale,
      scaleY: scale,
    },
    ...stamps(),
  };
}
function blank(celId: string, size: Dimensions): Composition {
  return {
    id: uid(),
    name: "Frame",
    width: size.width,
    height: size.height,
    owner: { type: "cel", celId },
    layerIds: [],
    ...stamps(),
  };
}
export function withLayer(p: Snapshot, cel: Frame, source: LayerSource, record?: AssetRecord) {
  const existing = compositionOf(p, cel);
  const comp = existing ?? blank(cel.id, frameSize(p, cel));
  const layer = newLayer(p, comp, source, record);
  let command: ProjectCommand;
  if (existing) command = { type: "layer.add", compositionId: comp.id, layer };
  else {
    if (cel.source.type !== "region") throw Error("Missing frame source.");
    const base = newLayer(p, comp, { type: "region", id: cel.source.regionId });
    command = {
      type: "cel.replaceSource",
      celId: cel.id,
      policy: "cascade",
      source: { type: "composition", compositionId: comp.id },
      ownedComposition: { ...comp, layerIds: [base.id, layer.id] },
      ownedLayers: [base, layer],
    };
  }
  return { command, layer };
}
export function boxesFor(p: Snapshot, cel: Frame) {
  const source = cel.source;
  const sets = Object.values(p.collisionSets);
  const own = sets.find((s) => s.owner.type === "cel" && s.owner.celId === cel.id);
  if (own) return own.shapes;
  const comp = compositionOf(p, cel);
  const first = comp && p.layers[comp.layerIds[0]]?.source;
  const regionId =
    source.type === "region" ? source.regionId : first?.type === "region" ? first.id : null;
  return sets
    .filter((s) =>
      s.owner.type === "region"
        ? s.owner.regionId === regionId
        : s.owner.type === "composition" && s.owner.compositionId === comp?.id,
    )
    .flatMap((s) => s.shapes);
}
export function setBoxes(
  p: Snapshot,
  celId: string,
  shapes: readonly CollisionShape[],
): ProjectCommand[] {
  const previous = Object.values(p.collisionSets).find(
    (s) => s.owner.type === "cel" && s.owner.celId === celId,
  );
  const commands: ProjectCommand[] = [];
  if (previous) {
    const collisionSetId = previous.id;
    for (const shape of previous.shapes)
      if (!shapes.some((s) => s.id === shape.id))
        commands.push({ type: "collision.remove", collisionSetId, shapeId: shape.id });
    for (const shape of shapes) {
      const existing = previous.shapes.find((s) => s.id === shape.id);
      if (!existing) commands.push({ type: "collision.add", collisionSetId, shape });
      else if (shape !== existing)
        commands.push({
          type: "collision.update",
          collisionSetId,
          shapeId: shape.id,
          patch: { type: shape.type, tag: shape.tag, bounds: shape.bounds },
        });
    }
    return commands;
  }
  commands.push({
    type: "collisionSet.create",
    collisionSet: {
      id: uid(),
      owner: { type: "cel", celId },
      shapes: shapes.map((shape) => ({ ...shape, bounds: { ...shape.bounds } })),
      ...stamps(),
    },
  });
  return commands;
}
export type FrameInput =
  | { kind: "blank"; size: Dimensions }
  | { kind: "region"; id: string }
  | { kind: "asset"; asset: AssetRecord }
  | { kind: "composition"; composition: DeepReadonly<Composition>; layerId?: string }
  | { kind: "copy"; project: Snapshot; cel: Frame };

function makeFrame(p: Snapshot, seq: DeepReadonly<Sequence>, input: FrameInput, atIndex: number) {
  const id = uid();
  const copy = input.kind === "copy" ? input.cel : undefined;
  const cel: Cel = {
    ...copy,
    id,
    sequenceId: seq.id,
    durationMs: copy?.durationMs ?? seq.defaultDurationMs ?? 1000 / seq.fps,
    source: { type: "region", regionId: "" },
    ...stamps(),
  };
  const add: Extract<ProjectCommand, { type: "cel.add" }> = {
    type: "cel.add",
    sequenceId: seq.id,
    cel,
    atIndex,
  };
  const commands: ProjectCommand[] = [add];
  if (input.kind === "region") cel.source = { type: "region", regionId: input.id };
  else if (input.kind === "copy" && input.cel.source.type === "region")
    cel.source = { ...input.cel.source };
  else {
    const original =
      input.kind === "composition"
        ? input.composition
        : input.kind === "copy"
          ? compositionOf(input.project, input.cel)
          : undefined;
    const size =
      input.kind === "blank" ? input.size : input.kind === "asset" ? input.asset : original!;
    const comp: Composition = { ...original, ...blank(id, size) };
    const from = input.kind === "copy" ? input.project : p;
    const layers: Layer[] =
      input.kind === "asset"
        ? [newLayer(p, comp, { type: "asset", id: input.asset.id }, input.asset)]
        : (original?.layerIds ?? [])
            .filter(
              (layerId) =>
                input.kind !== "composition" || !input.layerId || input.layerId === layerId,
            )
            .map((layerId) => ({
              ...from.layers[layerId],
              id: uid(),
              compositionId: comp.id,
              ...stamps(),
            }));
    comp.layerIds = layers.map((l) => l.id);
    add.ownedComposition = comp;
    add.ownedLayers = layers;
    cel.source = { type: "composition", compositionId: comp.id };
  }
  if (input.kind === "copy") {
    const shapes = boxesFor(input.project, input.cel);
    if (
      shapes.length ||
      Object.values(input.project.collisionSets).some(
        (s) => s.owner.type === "cel" && s.owner.celId === input.cel.id,
      )
    )
      commands.push(
        ...setBoxes(
          p,
          id,
          shapes.map((s) => ({ ...s, id: uid() })),
        ),
      );
  }
  return { id, commands };
}
export function insertFrames(
  store: ProjectStore,
  inputs: FrameInput[],
  seq?: DeepReadonly<Sequence>,
  index = 0,
  imports: AssetRecord[] = [],
  template?: DeepReadonly<Sequence>,
) {
  const p = store.getSnapshot().project;
  const fps = template?.fps ?? 12;
  const target: DeepReadonly<Sequence> = seq ?? {
    id: uid(),
    name: template ? template.name + " copy" : "Animation " + (p.rootOrder.sequenceIds.length + 1),
    fps,
    loop: template?.loop ?? true,
    defaultDurationMs: template?.defaultDurationMs ?? 1000 / fps,
    celIds: [],
    ...stamps(),
  };
  const commands: ProjectCommand[] = imports.map((asset) => ({ type: "asset.import", asset }));
  if (!seq) commands.push({ type: "sequence.create", sequence: { ...target, celIds: [] } });
  const added = inputs.map((item, i) => makeFrame(p, target, item, index + i));
  for (const entry of added) commands.push(...entry.commands);
  commands.push({
    type: "workspace.update",
    patch: { selectedSequenceId: target.id, selectedCelIds: added.length ? [added[0].id] : [] },
  });
  edit(store, ...commands);
}
export function reorder(
  store: ProjectStore,
  seq: DeepReadonly<Sequence>,
  ids: string[],
  destination: number,
  reverse = false,
) {
  const order = [...seq.celIds];
  const wanted = order.filter((id) => !ids.includes(id));
  if (reverse) {
    const reversed = [...ids].reverse();
    wanted.splice(
      0,
      wanted.length,
      ...order.map((id) => (ids.includes(id) ? reversed.shift()! : id)),
    );
  } else wanted.splice(Math.max(0, Math.min(destination, wanted.length)), 0, ...ids);
  const commands: ProjectCommand[] = [];
  for (const [toIndex, celId] of wanted.entries()) {
    if (order[toIndex] === celId) continue;
    order.splice(order.indexOf(celId), 1);
    order.splice(toIndex, 0, celId);
    commands.push({ type: "cel.reorder", celId, toIndex });
  }
  if (commands.length) edit(store, ...commands);
}

export function spacedCells(
  size: Dimensions,
  rows: number,
  cols: number,
  spacing: { marginX: number; marginY: number; gapX: number; gapY: number },
) {
  const { marginX, marginY, gapX, gapY } = spacing;
  const width = Math.floor((size.width - 2 * marginX - (cols - 1) * gapX) / cols);
  const height = Math.floor((size.height - 2 * marginY - (rows - 1) * gapY) / rows);
  if (width < 1 || height < 1) return [];
  return Array.from({ length: rows * cols }, (_, i) => ({
    width,
    height,
    x: marginX + (i % cols) * (width + gapX),
    y: marginY + Math.floor(i / cols) * (height + gapY),
  }));
}
