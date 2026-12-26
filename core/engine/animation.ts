import type { CodeFormat, FrameData, GridConfig, SpriteAnimation } from "../../types";
import { calculateGeometry } from "../../utils/renderUtils";
import { clampHostFps } from "../../utils/hostProjectPolicy";
import { generateGenericJSON, generateGodotSpriteFrames, generatePhaser3 } from "./exportFormats";

type Render = (index: number) => Promise<string | null>;

export async function frameArchive(frames: FrameData[], render: Render) {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const folder = zip.folder("sprites");
  for (const frame of frames) {
    if (frame.hidden) continue;
    const dataUrl = await render(frame.id);
    if (dataUrl) {
      const base64Data = dataUrl.split(",")[1];
      folder?.file(`frame_${frame.id}.png`, base64Data, { base64: true });
    }
  }
  const content = await zip.generateAsync({ type: "blob" });
  return content;
}

// Gifshot accepts one interval. For hand-timed sequences edit the existing
// graphic control extensions, skipping image data and color tables.
function timedGif(url: string, timing: number[]) {
  const prefix = url.slice(0, url.indexOf(",") + 1);
  const bytes = Uint8Array.from(atob(url.slice(prefix.length)), (c) => c.charCodeAt(0));
  const table = (flag: number) => (flag & 128 ? 6 << (flag & 7) : 0);
  let i = 13 + table(bytes[10]),
    frame = 0;
  while (i < bytes.length && bytes[i] !== 59) {
    const marker = bytes[i++];
    if (marker === 33) {
      if (bytes[i++] === 249) {
        const delay = Math.min(65535, Math.max(1, Math.round(timing[frame++] / 10)));
        bytes[i + 2] = delay;
        bytes[i + 3] = delay >> 8;
      }
    } else if (marker === 44) i += 10 + table(bytes[i + 8]);
    else throw Error("Unexpected GIF block.");
    while (bytes[i]) i += bytes[i] + 1;
    i++;
  }
  if (frame !== timing.length) throw Error("Could not apply all frame durations.");
  let binary = "";
  for (let j = 0; j < bytes.length; j += 8192)
    binary += String.fromCharCode(...bytes.subarray(j, j + 8192));
  return prefix + btoa(binary);
}
export async function encodeGif(
  anim: SpriteAnimation,
  frames: FrameData[],
  render: Render,
  timing: number[] = [],
) {
  const { default: gifshot } = await import("gifshot");
  const frameImages: string[] = [];
  for (const kf of anim.keyframes) {
    const dataUrl = await render(kf.sourceIndex);
    if (dataUrl) frameImages.push(dataUrl);
  }
  if (!frameImages.length) throw new Error("There are no frames to encode.");
  const fps = clampHostFps(anim.fps, 12);
  return new Promise<string>((resolve, reject) => {
    gifshot.createGIF(
      {
        images: frameImages,
        interval: 1 / fps,
        gifWidth: anim.keyframes[0]
          ? frames.find((f) => f.id === anim.keyframes[0].sourceIndex)?.w || 100
          : 100,
        gifHeight: anim.keyframes[0]
          ? frames.find((f) => f.id === anim.keyframes[0].sourceIndex)?.h || 100
          : 100,
      },
      (obj: any) => {
        if (!obj.error) {
          try {
            resolve(
              timing.some((ms) => Math.abs(ms - 1000 / fps) > 0.001)
                ? timedGif(obj.image, timing)
                : obj.image,
            );
          } catch (error) {
            reject(error);
          }
        } else {
          reject(obj.error);
        }
      },
    );
  });
}

export function animationText(
  anim: SpriteAnimation,
  frames: FrameData[],
  grid: GridConfig,
  w: number,
  h: number,
  scale: number,
  format: CodeFormat,
) {
  const geo = calculateGeometry(w, h, grid);
  switch (format) {
    case "phaser":
      return generatePhaser3(anim, frames, geo);
    case "godot":
      return generateGodotSpriteFrames(anim, frames, geo, w, h);
    case "unity_json":
    case "json_generic":
    default:
      return generateGenericJSON(anim, frames, geo, scale);
  }
}
