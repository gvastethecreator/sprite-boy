import type { AssetRepository } from "../../core/assets";
import type { StudioProject } from "../../core/project";
import type { DeepReadonly } from "../../core/stores";
import {
  createGridExportPort,
  createBrowserDownloadWriter,
  createGridExportRequest,
  GRID_EXPORT_FORMATS,
  resolveGridExportBundle,
  resolveGridRegionBlob,
} from "../../core/engine/gridExport";
import { animationText, encodeGif } from "../../core/engine/animation";
import type { reel } from "../../core/engine/reel";
import { hostDownloadFileName } from "../../utils/hostProjectPolicy";

export async function downloadReel(
  format: "PNG" | "ZIP" | "GIF" | "JSON" | "Phaser 3" | "Godot",
  project: DeepReadonly<StudioProject>,
  repository: AssetRepository,
  revision: number,
  { animation, frames, regions }: ReturnType<typeof reel>,
  current: number,
) {
  const resolve = (i: number) => resolveGridRegionBlob(project, repository, regions[i].id);
  if (format === "PNG" || format === "ZIP") {
    const port = createGridExportPort(createBrowserDownloadWriter());
    const payload =
      format === "PNG"
        ? { kind: "single" as const, region: await resolve(current) }
        : {
            kind: "bundle" as const,
            bundle: await resolveGridExportBundle(project, repository, revision),
          };
    await port.run(
      createGridExportRequest(
        project,
        revision,
        format === "PNG" ? GRID_EXPORT_FORMATS.png : GRID_EXPORT_FORMATS.zip,
        format === "PNG" ? (regions[current].name ?? "Slice") : project.name || "grid-slices",
        payload,
        { requestId: crypto.randomUUID(), artifactId: crypto.randomUUID() },
      ),
    );
    return;
  }
  const link = document.createElement("a");
  if (format === "GIF") {
    const positions = new Map(frames.map((frame, i) => [frame.id, i]));
    link.href = await encodeGif(animation, frames, async (sourceIndex) => {
      const { blob } = await resolve(positions.get(sourceIndex)!);
      return new Promise<string>((ok, fail) => {
        const reader = new FileReader();
        reader.onload = () => ok(String(reader.result));
        reader.onerror = () => fail(reader.error);
        reader.readAsDataURL(blob);
      });
    });
    link.download = hostDownloadFileName(animation.name, "gif", "animation");
  } else {
    const asset = project.assets[regions[0].assetId];
    const text = animationText(
      animation,
      frames,
      { rows: 1, cols: frames.length, paddingX: 0, paddingY: 0, marginX: 0, marginY: 0 },
      asset.width,
      asset.height,
      1,
      format === "JSON" ? "json_generic" : format === "Phaser 3" ? "phaser" : "godot",
    );
    link.href = URL.createObjectURL(
      new Blob([text], { type: format === "Phaser 3" ? "text/javascript" : "application/json" }),
    );
    link.download = hostDownloadFileName(
      animation.name,
      format === "Phaser 3" ? "js" : "json",
      "animation",
    );
  }
  link.click();
  if (link.href.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(link.href), 0);
}
