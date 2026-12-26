import type { ProjectStore, DeepReadonly } from "../stores";
import type { ProjectCommand, StudioProject, Sequence, Rect, CollisionShapeType } from "../project";
import { HitboxType, type FrameData, type SpriteAnimation } from "../../types";

export function edit(store: ProjectStore, ...commands: ProjectCommand[]) {
  const id = crypto.randomUUID();
  const { result } = store.dispatch({
    command: { type: "command.batch", commands },
    metadata: {
      origin: "user",
      history: "record",
      commandId: id,
      transactionId: id,
      issuedAt: new Date().toISOString(),
    },
  });
  if (!result.ok) throw new Error(result.diagnostics[0]?.message ?? "Could not save this change.");
}

export function startSequence(
  store: ProjectStore,
  regionIds: readonly string[],
  name: string,
  fps = 12,
) {
  if (!regionIds.length) throw new Error("Slice a sheet first.");
  const id = crypto.randomUUID();
  const time = new Date().toISOString();
  const stamps = { createdAt: time, updatedAt: time };
  const sequence: Sequence = {
    id,
    name,
    fps,
    celIds: [],
    loop: true,
    defaultDurationMs: 1000 / fps,
    ...stamps,
  };
  const cels = regionIds.map((regionId) => ({
    id: crypto.randomUUID(),
    sequenceId: id,
    source: { type: "region" as const, regionId },
    durationMs: 1000 / fps,
    ...stamps,
  }));
  edit(
    store,
    { type: "sequence.create", sequence },
    ...cels.map((cel, atIndex) => ({ type: "cel.add" as const, sequenceId: id, cel, atIndex })),
    {
      type: "workspace.update",
      patch: {
        selectedSequenceId: id,
        selectedRegionId: regionIds[0],
        selectedCelIds: [cels[0].id],
      },
    },
  );
  return id;
}

export function setPlayback(
  store: ProjectStore,
  sequence: DeepReadonly<Sequence>,
  fps: number,
  loop: boolean,
) {
  const timing = sequence.fps !== fps;
  const durationMs = 1000 / fps;
  edit(
    store,
    {
      type: "sequence.update",
      sequenceId: sequence.id,
      patch: { fps, loop, ...(timing ? { defaultDurationMs: durationMs } : {}) },
    },
    ...(timing
      ? sequence.celIds.map((celId) => ({
          type: "cel.update" as const,
          celId,
          patch: { durationMs },
        }))
      : []),
  );
}

export function addBox(
  store: ProjectStore,
  regionId: string,
  bounds: Rect,
  type: CollisionShapeType,
) {
  const p = store.getSnapshot().project;
  const set = Object.values(p.collisionSets).find(
    (s) => s.owner.type === "region" && s.owner.regionId === regionId,
  );
  const id = set?.id ?? crypto.randomUUID();
  const now = new Date().toISOString();
  const commands: ProjectCommand[] = [];
  if (!set)
    commands.push({
      type: "collisionSet.create",
      collisionSet: {
        id,
        owner: { type: "region", regionId },
        shapes: [],
        createdAt: now,
        updatedAt: now,
      },
    });
  commands.push({
    type: "collision.add",
    collisionSetId: id,
    shape: { id: crypto.randomUUID(), type, tag: "body", bounds },
  });
  edit(store, ...commands);
}

const kinds = {
  hitbox: HitboxType.HITBOX,
  hurtbox: HitboxType.HURTBOX,
  solid: HitboxType.SOLID,
  trigger: HitboxType.TRIGGER,
};

export function reel(project: DeepReadonly<StudioProject>, sequence?: DeepReadonly<Sequence>) {
  const cels = sequence?.celIds.map((id) => project.cels[id]) ?? [];
  const regionIds = sequence
    ? cels.map((cel) => (cel.source.type === "region" ? cel.source.regionId : ""))
    : project.rootOrder.regionIds;
  // A repeated cel still points to the same frame in the source atlas.
  const sources = new Map(project.rootOrder.regionIds.map((id, i) => {
    const provenance = project.regions[id].provenance;
    const source = provenance?.source === "legacy" ? Number(provenance.sourceId) : NaN;
    return [id, Number.isSafeInteger(source) ? source : i] as const;
  }));
  const boxes = Object.values(project.collisionSets);
  const regions = regionIds.map((id) => project.regions[id]).filter(Boolean);
  const frames: FrameData[] = regions.map(({ id: regionId, bounds }) => ({
    id: sources.get(regionId)!,
    x: bounds.x,
    y: bounds.y,
    w: bounds.width,
    h: bounds.height,
    hitboxes: boxes
      .filter((s) => s.owner.type === "region" && s.owner.regionId === regionId)
      .flatMap((s) =>
        s.shapes.map((b) => ({
          id: b.id,
          type: kinds[b.type],
          tag: b.tag ?? "",
          x: b.bounds.x,
          y: b.bounds.y,
          w: b.bounds.width,
          h: b.bounds.height,
        })),
      ),
  }));
  const animation: SpriteAnimation = {
    id: sequence?.id ?? project.id,
    name: sequence?.name ?? project.name,
    loop: sequence?.loop ?? true,
    fps: sequence?.fps ?? 12,
    keyframes: regions.map((r, i) => {
      const pivot = cels[i]?.pivot ?? r.pivot;
      return {
        uid: cels[i]?.id ?? r.id,
        sourceIndex: frames[i].id,
        pivotX: pivot ? pivot.x / r.bounds.width : 0.5,
        pivotY: pivot ? pivot.y / r.bounds.height : 0.5,
      };
    }),
  };
  return { regions, frames, animation, cels };
}
