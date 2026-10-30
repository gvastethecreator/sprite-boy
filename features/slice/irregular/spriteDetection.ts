import type { DetectedSprites, SpriteDetectOptions, StrayFragment } from "sprite-detect";
import type { ProjectCommand, ProjectCommandBatch, StudioProject } from "../../../core/project";
import type { DeepReadonly } from "../../../core/stores";
import type { SpriteDetectRequest } from "./spriteDetect.worker";

type SpriteDetection = Omit<DetectedSprites, "labels">;
type SpriteDetectResponse = ({ readonly ok: true } & SpriteDetection) | { readonly ok: false; readonly message: string };

export interface SpriteRegionRequest {
  readonly imageSrc: string;
  readonly width: number;
  readonly height: number;
  readonly sourceAssetId: string;
  readonly count: number;
  readonly options: SpriteDetectOptions;
  /** Read after detection, so the batch matches the project it is dispatched to. */
  readonly getProject: () => DeepReadonly<StudioProject>;
  readonly newRegionId: () => string;
}

export interface SpriteRegionBatch {
  readonly batch: ProjectCommandBatch;
  readonly spriteCount: number;
  readonly strays: readonly StrayFragment[];
}

async function readPixels(src: string, width: number, height: number): Promise<Uint8ClampedArray> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const context = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("The source pixels could not be read.");
  context.drawImage(image, 0, 0, width, height);
  return context.getImageData(0, 0, width, height).data;
}

/** Runs detection off the main thread. The pixel buffer is transferred to the worker. */
function detectInWorker(request: SpriteDetectRequest): Promise<SpriteDetection> {
  const worker = new Worker(new URL("./spriteDetect.worker.ts", import.meta.url), {
    type: "module",
    name: "spriteboy-sprite-detect",
  });
  return new Promise<SpriteDetection>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<SpriteDetectResponse>) => {
      if (data.ok) resolve({ cells: data.cells, flags: data.flags, strays: data.strays });
      else reject(new Error(data.message));
    };
    worker.onerror = () => reject(new Error("The sprite detection worker failed."));
    worker.postMessage(request, [request.buffer.data.buffer as ArrayBuffer]);
  }).finally(() => worker.terminate());
}

/**
 * Detects sprites and builds one single-undo batch: it removes the previous detection
 * for the source and creates one Region per sprite.
 */
export async function buildSpriteRegionBatch(request: SpriteRegionRequest): Promise<SpriteRegionBatch> {
  const { width, height, sourceAssetId } = request;
  const data = await readPixels(request.imageSrc, width, height);
  const { cells, flags, strays } = await detectInWorker({
    buffer: { data, width, height },
    count: request.count,
    options: request.options,
  });
  const timestamp = new Date().toISOString();
  const project = request.getProject();
  const previous = project.rootOrder.regionIds.filter((regionId) => {
    const region = project.regions[regionId];
    return region?.assetId === sourceAssetId && region.provenance?.source === "sprite-detect";
  });
  const commands: ProjectCommand[] = [
    ...previous.map((regionId): ProjectCommand => ({ type: "region.remove", regionId, policy: "reject" })),
    ...cells.map((cell, index): ProjectCommand => {
      const note = flags[index]?.join(", ");
      return {
        type: "region.create",
        region: {
          id: request.newRegionId(),
          assetId: sourceAssetId,
          name: `Sprite ${index + 1}`,
          bounds: { x: cell.x, y: cell.y, width: cell.w, height: cell.h },
          createdAt: timestamp,
          updatedAt: timestamp,
          provenance: { source: "sprite-detect", importedAt: timestamp, ...(note ? { note } : {}) },
        },
      };
    }),
  ];
  return { batch: { type: "command.batch", commands }, spriteCount: cells.length, strays };
}
