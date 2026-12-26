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

export async function encodeGif(anim: SpriteAnimation, frames: FrameData[], render: Render) {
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
          resolve(obj.image);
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
