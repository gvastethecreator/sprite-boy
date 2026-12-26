import type { AssetRepository } from "../../core/assets";
import {
  createGridExportPort,
  createBrowserDownloadWriter,
  createGridExportRequest,
  GRID_EXPORT_FORMATS,
  resolveGridExportBundle,
  resolveGridRegionBlob,
  type GridExportRegionPayload,
} from "../../core/engine/gridExport";
import { animationText, encodeGif } from "../../core/engine/animation";
import { png, renderFrame, sheetLayout, type SheetSettings } from "../../core/engine/frameImage";
import type { Snapshot } from "../../core/engine/timeline";
import type { reel } from "../../core/engine/reel";
import { hostDownloadFileName } from "../../utils/hostProjectPolicy";
import { download } from "./editorActions";

type Track = ReturnType<typeof reel>;
export type TextFormat = "JSON" | "Phaser 3" | "Godot" | "Unity JSON";

export function snippet(
  project: Snapshot,
  track: Track,
  format: TextFormat,
  scale: number,
  sheet?: SheetSettings,
) {
  const { animation, frames, regions, sizes } = track;
  const layout = sheet && sheetLayout(sizes, sheet);
  const source = project.assets[regions[0]?.assetId];
  const atlas = layout ?? source;
  const grid = { rows: 1, cols: frames.length, paddingX: 0, paddingY: 0, marginX: 0, marginY: 0 };
  const indexed = layout
    ? frames.map((f, i) => ({
        ...f,
        id: i,
        x: layout.cells[i].x + Math.floor((layout.cells[i].width - f.w) / 2),
        y: layout.cells[i].y + Math.floor((layout.cells[i].height - f.h) / 2),
      }))
    : frames;
  const anim = layout
    ? { ...animation, keyframes: animation.keyframes.map((k, i) => ({ ...k, sourceIndex: i })) }
    : animation;
  return animationText(
    anim,
    indexed,
    grid,
    atlas.width,
    atlas.height,
    scale,
    format === "JSON"
      ? "json_generic"
      : format === "Phaser 3"
        ? "phaser"
        : format === "Unity JSON"
          ? "unity_json"
          : "godot",
  );
}

export async function downloadReel(
  format: "PNG" | "ZIP" | "GIF" | TextFormat,
  project: Snapshot,
  repository: AssetRepository,
  revision: number,
  track: Track,
  current: number,
  scale = 1,
  sheet?: SheetSettings,
) {
  const { animation, frames, regions, cels, baked } = track;
  const resolve = async (i: number): Promise<GridExportRegionPayload> => {
    if (!baked) return resolveGridRegionBlob(project, repository, regions[i].id);
    const cel = cels[i],
      canvas = await renderFrame(project, repository, cel);
    const name = "Frame " + (i + 1);
    return {
      id: cel.id,
      assetId: cel.id,
      name,
      fileName: name + ".png",
      bounds: { x: 0, y: 0, width: canvas.width, height: canvas.height },
      blob: await png(canvas),
    };
  };
  if (format === "PNG" || format === "ZIP") {
    const port = createGridExportPort(createBrowserDownloadWriter());
    const outputs: GridExportRegionPayload[] = [];
    if (baked && format === "ZIP")
      for (let i = 0; i < frames.length; i++) outputs.push(await resolve(i));
    const payload =
      format === "PNG"
        ? { kind: "single" as const, region: await resolve(current) }
        : {
            kind: "bundle" as const,
            bundle: baked
              ? { projectId: project.id, revision, regions: outputs }
              : await resolveGridExportBundle(project, repository, revision),
          };
    await port.run(
      createGridExportRequest(
        project,
        revision,
        format === "PNG" ? GRID_EXPORT_FORMATS.png : GRID_EXPORT_FORMATS.zip,
        payload.kind === "single" ? payload.region.name : project.name || "grid-slices",
        payload,
        { requestId: crypto.randomUUID(), artifactId: crypto.randomUUID() },
      ),
    );
  } else if (format === "GIF") {
    let i = 0;
    const link = document.createElement("a");
    link.href = await encodeGif(
      animation,
      frames,
      async () => {
        const { blob } = await resolve(i++);
        return new Promise<string>((ok, fail) => {
          const reader = new FileReader();
          reader.onload = () => ok(String(reader.result));
          reader.onerror = () => fail(reader.error);
          reader.readAsDataURL(blob);
        });
      },
      cels.map((c) => c.durationMs),
    );
    link.download = hostDownloadFileName(animation.name, "gif", "animation");
    link.click();
  } else {
    const text = snippet(project, track, format, scale, sheet);
    download(
      new Blob([text], { type: format === "Phaser 3" ? "text/javascript" : "application/json" }),
      hostDownloadFileName(animation.name, format === "Phaser 3" ? "js" : "json", "animation"),
    );
  }
}
