import type { AssetRepository } from "../../core/assets";
import type { AssetRecord, StudioProject } from "../../core/project";
import { png, surface } from "../../core/engine/frameImage";
import { stamps, type Snapshot } from "../../core/engine/timeline";
import { prepareSourceFile } from "../../features/slice/source/sourceFilePolicy";
import { exportSpriteBoyPackage } from "../../core/persistence/spriteBoyPackage";

export function download(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export async function saveFull(project: Snapshot, assets: AssetRepository) {
  const blob = await exportSpriteBoyPackage(project as StudioProject, {
    getBlob: (id, opts) => assets.getBlob(id, opts),
  });
  download(blob, "project.spriteboy");
}
export async function importImages(
  assets: AssetRepository,
  files: File[],
  commit: (records: AssetRecord[]) => void,
  paint = false,
) {
  const records: AssetRecord[] = [];
  try {
    for (const file of files) {
      const result = await prepareSourceFile(file);
      if (!result.valid) throw Error(result.error.message);
      const { blob, metadata } = result.source;
      const image = await createImageBitmap(blob);
      const { width, height } = image;
      image.close();
      if (width > 16384 || height > 16384 || width * height > 64 * 1024 * 1024)
        throw Error("Choose a smaller image.");
      records.push(
        await assets.put(blob, {
          id: crypto.randomUUID(),
          name: metadata.name,
          width,
          height,
          declaredMimeType: metadata.mimeType,
          provenance: { source: paint ? "paint" : "import" },
          ...stamps(),
        }),
      );
    }
    commit(records);
  } catch (e) {
    await Promise.allSettled(
      records.map((record) => assets.remove(record.id, "release-and-remove")),
    );
    throw e;
  }
}

// The bundled library uses SVG. Decode it as an image before putting the
// pixels in the project, just as we do for the raster image picker.
export async function libraryImage(item: import("../../utils/db").StoredAsset) {
  if (item.blob.type !== "image/svg+xml")
    return new File([item.blob], item.name, { type: item.blob.type });
  const image = new Image();
  image.src = URL.createObjectURL(item.blob);
  try {
    await image.decode();
    const canvas = surface(item);
    canvas.getContext("2d")!.drawImage(image, 0, 0, item.width, item.height);
    return new File([await png(canvas)], item.name.replace(/\.svg$/i, ".png"), {
      type: "image/png",
    });
  } finally {
    URL.revokeObjectURL(image.src);
  }
}
