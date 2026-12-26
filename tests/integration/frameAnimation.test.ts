import { describe, expect, it } from "vitest";
import { createProjectStore } from "../../core/stores";
import { addBox, edit, reel, setPlayback, startSequence } from "../../core/engine/reel";
import {
  boxesFor, compositionOf, identity, insertFrames, reorder, select, setBoxes, withLayer,
} from "../../core/engine/timeline";
import { animationText } from "../../core/engine/animation";
import { studioProjectV1Fixture } from "../contract/fixtures/studioProjectV1";

const region = "region-hero";
const bounds = { x: 1, y: 1, width: 10, height: 20 };
const grid = { rows: 1, cols: 2, marginX: 0, marginY: 0, paddingX: 0, paddingY: 0 };

function editor() {
  const store = createProjectStore(structuredClone(studioProjectV1Fixture), {
    context: { nextId: () => crypto.randomUUID(), now: () => new Date().toISOString() },
  });
  const project = () => store.getSnapshot().project;
  const sequence = () => project().sequences[project().workspace.selectedSequenceId!];
  const frames = () => reel(project(), sequence());
  return { store, project, sequence, frames };
}

describe("editing a sequence without changing its source sheet", () => {
  it("keeps source coordinates, per-frame pivots and custom timing through playback and export", () => {
    const { store, project, sequence, frames } = editor();
    expect(() => startSequence(store, [], "Empty")).toThrow("Slice a sheet first");
    const id = startSequence(store, [region, region], "Walk", 10);
    expect(sequence().id).toBe(id);
    const [first, second] = sequence().celIds;
    select(store, { selectedCelIds: [second] });
    edit(store, { type: "cel.update", celId: second, patch: {
      durationMs: 240, pivot: { x: 32, y: 64 }, transform: identity,
    } });
    setPlayback(store, sequence(), 10, false);
    expect(frames().cels.map(c => c.durationMs)).toEqual([100, 240]);
    setPlayback(store, sequence(), 20, false);
    const track = frames();
    expect(track.cels.map(c => c.durationMs)).toEqual([50, 120]);
    expect(track.baked).toBe(false);
    expect(track.animation.keyframes).toMatchObject([
      { uid: first, sourceIndex: 0 }, { uid: second, sourceIndex: 0, pivotX: 0.25, pivotY: 0.5 },
    ]);
    const args = [track.animation, track.frames, grid, 256, 128, 1] as const;
    expect(JSON.parse(animationText(...args, "json_generic")).animation).toMatchObject({
      name: "Walk", framerate: 20, loop: false,
      frames: [{ collision: [{ label: "body" }] }, { collision: [{ label: "body" }] }],
    });
    expect(animationText(...args, "unity_json")).toBe(animationText(...args, "json_generic"));
    expect(animationText(...args, "phaser")).toContain('"repeat": 0');
    expect(JSON.parse(animationText(...args, "godot")).frames[1].region.w).toBe(128);
    edit(store, { type: "cel.update", celId: first, patch: { transform: { ...identity, flipX: true } } });
    expect(frames().baked).toBe(true);
    expect(reel(project()).frames).toHaveLength(1);
  });

  it("separates inherited and per-frame boxes when a slice becomes a layered cel", () => {
    const { store, project, sequence, frames } = editor();
    startSequence(store, [region], "Impact");
    addBox(store, region, bounds, "hitbox");
    const cel = frames().cels[0];
    const overlay = withLayer(project(), cel, { type: "asset", id: "asset-sheet" });
    edit(store, overlay.command);
    expect(overlay.layer.transform).toMatchObject({ scaleX: 0.5, scaleY: 0.5 });
    const layered = frames().cels[0];
    edit(store, withLayer(project(), layered, { type: "region", id: region }).command);
    expect(compositionOf(project(), layered)?.layerIds).toHaveLength(3);
    expect(boxesFor(project(), layered)).toHaveLength(2);
    const shape = { id: "custom", tag: "landing", type: "solid" as const, bounds };
    edit(store, ...setBoxes(project(), cel.id, [shape]));
    edit(store, ...setBoxes(project(), cel.id, [
      { ...shape, tag: "floor" }, { ...shape, id: "trigger", type: "trigger" },
    ]));
    insertFrames(store, [{ kind: "copy", project: project(), cel: layered }], sequence(), 1);
    const duplicate = frames().cels[1];
    const copy = boxesFor(project(), duplicate);
    expect(copy.map(s => s.type)).toEqual(["solid", "trigger"]);
    expect(copy[0].id).not.toEqual(shape.id);
    expect(compositionOf(project(), duplicate)?.layerIds).not.toEqual(compositionOf(project(), layered)?.layerIds);
    edit(store, ...setBoxes(project(), cel.id, []));
    expect(frames().frames.map(f => f.hitboxes?.length)).toEqual([0, 2]);
    expect(reel(project()).frames[0].hitboxes).toHaveLength(2);
  });

  it("preserves explicit empty collisions across a copy, even on a sheet with shared hitboxes", () => {
    const { store, project, sequence, frames } = editor();
    insertFrames(store, []);
    expect(sequence().celIds).toEqual([]);
    insertFrames(store, [{kind: "region", id: region}], sequence());
    const [cel] = frames().cels;
    edit(store, ...setBoxes(project(), cel.id, []));
    insertFrames(store, [{ kind: "copy", project: project(), cel }], sequence(), 1);
    const previous = project();
    reorder(store, sequence(), [cel.id], 0);
    expect(project()).toBe(previous);
    expect(frames().frames.map(f => f.hitboxes)).toEqual([[], []]);
    expect(reel(project()).frames[0].hitboxes).toHaveLength(1);
  });

  it("creates a collision set for a previously unmarked region", () => {
    const initial = structuredClone(studioProjectV1Fixture);
    initial.collisionSets = {};
    const store = createProjectStore(initial, {
      context: { nextId: () => crypto.randomUUID(), now: () => new Date().toISOString() },
    });
    addBox(store, region, bounds, "hurtbox");
    expect(reel(store.getSnapshot().project).frames[0].hitboxes).toMatchObject([{ tag: "body", w: 10, h: 20 }]);
  });

  it("preserves frame identity across a block move, reverse and copy into a new animation", () => {
    const { store, project, sequence, frames } = editor();
    const template = sequence();
    const p = project();
    expect(compositionOf(p, frames().cels[1])?.id).toBe("composition-variant-a");
    insertFrames(store, [
      { kind: "blank", size: { width: 32, height: 16 } },
      { kind: "region", id: region },
      { kind: "composition", composition: p.compositions["composition-project"], layerId: "layer-project" },
      { kind: "asset", asset: p.assets["asset-processed"] },
    ], undefined, 0, [], template);
    const [a,b,c,d] = sequence().celIds;
    expect(sequence().name).toBe("Main sequence copy");
    expect(frames().sizes[0]).toMatchObject({ width: 32, height: 16 });
    expect(frames().animation.keyframes[0].pivotX).toBe(0.5);
    reorder(store, sequence(), [b,c], 0);
    expect(sequence().celIds).toEqual([b,c,a,d]);
    reorder(store, sequence(), [b,a], 0, true);
    expect(sequence().celIds).toEqual([a,c,b,d]);
    insertFrames(store, [{ kind: "copy", project: project(), cel: project().cels[b] }]);
    expect(frames().cels[0].source).toEqual({ type: "region", regionId: region });
    expect(boxesFor(project(), frames().cels[0])[0].tag).toBe("body");
    expect(() => select(store, { selectedCelIds: ["missing-cel"] })).toThrow();
    expect(() => startSequence(store, ["missing"], "Invalid")).toThrow();
    expect(sequence().celIds).toHaveLength(1);
  });
});
