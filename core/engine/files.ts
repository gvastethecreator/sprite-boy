import type { AssetRepository } from "../assets";
import type { StudioProject } from "../project";
import type { parseLegacyProjectFile } from "../../utils/hostProjectPolicy";
import { migrateLegacyProjectV0 } from "../persistence/legacyProjectV0Migration";
import { importSpriteBoyPackage } from "../persistence/spriteBoyPackage";

export async function readPackage(file: File, assets: AssetRepository) {
  const { project, blobs } = await importSpriteBoyPackage(file);
  const restored = structuredClone(project);
  restored.id = assets.projectId;
  for (const entry of blobs) {
    for (const id of entry.assetIds) {
      const {
        name,
        width,
        height,
        createdAt,
        updatedAt,
        provenance,
        media,
        mimeType,
        contentHash,
      } = project.assets[id];
      const record = await assets.put(entry.blob, {
        id,
        name,
        width,
        height,
        createdAt,
        updatedAt,
        provenance,
        media,
        declaredMimeType: mimeType,
        expectedContentHash: contentHash,
      });
      restored.assets[id] = record;
    }
  }
  return restored;
}

// Legacy JSON carries its sheet inline. Builder references can be session-only
// URLs. Only materialize the assets used by the document.
export async function readSheet(
  data: ReturnType<typeof parseLegacyProjectFile>,
  assets: AssetRepository,
  library: ReadonlyMap<string, Blob> = new Map(),
) {
  const { project, ui } = data;
  const image = project.imageMeta;

  const used = new Set(
    [...Object.values(project.builderSlots), ...project.builderFreeObjects].map((o) => o.assetId),
  );
  const builderAssets = project.builderAssets.filter(
    (asset) => used.has(asset.id) || asset.src.startsWith("data:image/"),
  );
  // Old animation copies reused the original frame IDs. Studio IDs are global.
  const seen = new Set<string>();
  const animations = project.animations.map((animation) => ({
    ...animation,
    keyframes: animation.keyframes.map((frame) => {
      const uid = seen.has(frame.uid) ? crypto.randomUUID() : frame.uid;
      seen.add(uid);
      return { ...frame, uid };
    }),
  }));
  const celSourceResolutions = Object.fromEntries(
    animations.flatMap((a) =>
      a.keyframes
        .filter(
          (k) =>
            image &&
            project.frames.some((f) => f.id === k.sourceIndex) &&
            project.builderSlots[k.sourceIndex],
        )
        .map((k) => [k.uid, { type: "frame" as const, frameId: k.sourceIndex }]),
    ),
  );
  const timestamp = new Date().toISOString();
  const resolutions: Record<
    string,
    { assetId: string; contentHash: string; mimeType: string; byteSize: number; blobKey: string }
  > = Object.create(null);
  for (const source of [image, ...builderAssets]) {
    if (!source || resolutions[source.src]) continue;
    if (!/^(?:data:image\/|blob:)/i.test(source.src)) throw new Error("Invalid image reference.");
    const stored =
      "id" in source && source.src.startsWith("blob:") ? library.get(source.id) : undefined;
    let blob = stored;
    if (!blob) {
      const response = await fetch(source.src);
      if (!response.ok) throw Error("Image missing from this project.");
      blob = await response.blob();
    }
    const record = await assets.put(blob, {
      id: crypto.randomUUID(),
      name: source.name,
      width: source.width,
      height: source.height,
      createdAt: timestamp,
      updatedAt: timestamp,
      provenance: { source: "legacy", importedAt: timestamp },
      declaredMimeType: blob.type,
    });
    const { id: assetId, contentHash, blobKey, byteSize, mimeType } = record;
    resolutions[source.src] = { assetId, contentHash, blobKey, byteSize, mimeType };
  }
  const result = await migrateLegacyProjectV0(
    JSON.parse(
      JSON.stringify({
        project: { ...project, frames: image ? project.frames : [], builderAssets, animations },
        ui: { ...ui, currentMode: "SLICE" },
      }),
    ),
    {
      timestamp,
      projectId: assets.projectId,
      projectName: image?.name ?? "Animation",
      celSourceResolutions,
      assetResolutions: resolutions,
    },
  );
  if (result.report.status !== "migrated")
    throw new Error(result.report.issues[0]?.code ?? "Cannot open the sheet.");
  const restored = structuredClone(result.document) as StudioProject;
  restored.workspace.activeWorkspace = animations.length ? "animate" : image ? "slice" : "compose";
  return restored;
}
