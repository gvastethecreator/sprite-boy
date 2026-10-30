/// <reference lib="webworker" />

import { detectSprites, type PixelBuffer, type SpriteDetectOptions } from "sprite-detect";

export interface SpriteDetectRequest {
  readonly buffer: PixelBuffer;
  readonly count: number;
  readonly options: SpriteDetectOptions;
}

const workerScope = globalThis as unknown as DedicatedWorkerGlobalScope;

workerScope.onmessage = ({ data }: MessageEvent<SpriteDetectRequest>) => {
  try {
    // Labels stay here: the Regions only need the boxes.
    const { cells, flags, strays } = detectSprites(data.buffer, data.count, data.options);
    workerScope.postMessage({ ok: true, cells, flags, strays });
  } catch (error) {
    workerScope.postMessage({ ok: false, message: error instanceof Error ? error.message : "The sprites could not be detected." });
  }
};
