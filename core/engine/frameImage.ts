import type { AssetRepository } from "../assets";
import type { Cel, Dimensions, Point } from "../project";
import { projectCel } from "../render/sceneProjection";
import { compositeScene } from "../render/sceneCompositor";
import { createCanvas2DSceneTarget } from "../render/canvas2dSceneTarget";
import type { Snapshot } from "./timeline";

export function surface({ width, height }: Dimensions) {
  if (
    width < 1 ||
    height < 1 ||
    width > 16384 ||
    height > 16384 ||
    width * height > 64 * 1024 * 1024
  )
    throw Error("This canvas is too large. Reduce the size or the number of frames.");
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
export function png(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((ok, fail) =>
    canvas.toBlob(
      (blob) => (blob ? ok(blob) : fail(Error("Could not encode the image."))),
      "image/png",
    ),
  );
}
export async function renderFrame(project: Snapshot, assets: AssetRepository, cel: Cel) {
  const root = projectCel(project, cel);
  const canvas = surface(root);
  const images: ImageBitmap[] = [];
  try {
    await compositeScene<CanvasImageSource>({
      projection: {
        projectId: project.id,
        revision: 0,
        workspaceId: "animate",
        viewport: { scale: 1, offset: { x: 0, y: 0 } },
        canvas: { width: root.width, height: root.height, background: root.background },
        root,
      },
      resolver: {
        async resolve(asset) {
          const image = await createImageBitmap(await assets.getBlob(asset.assetId));
          images.push(image);
          return image;
        },
      },
      target: createCanvas2DSceneTarget(canvas.getContext("2d")!),
      sampling: "nearest",
    });
    return canvas;
  } finally {
    images.forEach((image) => image.close());
  }
}
export function stroke(
  ctx: CanvasRenderingContext2D,
  a: Point,
  b: Point,
  brush: number,
  color: string | null,
) {
  const count = Math.max(1, Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  const offset = Math.floor(brush / 2);
  if (color) ctx.fillStyle = color;
  for (let i = 0; i <= count; i++) {
    const x = Math.round(a.x + ((b.x - a.x) * i) / count) - offset,
      y = Math.round(a.y + ((b.y - a.y) * i) / count) - offset;
    if (color) ctx.fillRect(x, y, brush, brush);
    else ctx.clearRect(x, y, brush, brush);
  }
}
export interface SheetSettings {
  columns: number;
  marginX: number;
  marginY: number;
  gapX: number;
  gapY: number;
  background: string;
  grid: string;
  line: number;
  style: "Full sheet" | "Grid only" | "Numbered";
}
export function sheetLayout(sizes: Dimensions[], s: SheetSettings) {
  const w = Math.max(...sizes.map((f) => f.width)),
    h = Math.max(...sizes.map((f) => f.height));
  const rows = Math.ceil(sizes.length / s.columns);
  return {
    width: 2 * s.marginX + s.columns * w + (s.columns - 1) * s.gapX,
    height: 2 * s.marginY + rows * h + (rows - 1) * s.gapY,
    cells: sizes.map((_, i) => ({
      x: s.marginX + (i % s.columns) * (w + s.gapX),
      y: s.marginY + Math.floor(i / s.columns) * (h + s.gapY),
      width: w,
      height: h,
    })),
  };
}
export async function renderSheet(
  sizes: Dimensions[],
  settings: SheetSettings,
  render: (i: number) => Promise<HTMLCanvasElement>,
) {
  const layout = sheetLayout(sizes, settings),
    canvas = surface(layout),
    ctx = canvas.getContext("2d")!;
  if (settings.background) {
    ctx.fillStyle = settings.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.lineWidth = settings.line;
  ctx.strokeStyle = settings.grid;
  for (const [i, cell] of layout.cells.entries()) {
    const { x, y, width, height } = cell;
    if (settings.style !== "Grid only") {
      const frame = await render(i);
      ctx.drawImage(
        frame,
        x + Math.floor((width - frame.width) / 2),
        y + Math.floor((height - frame.height) / 2),
      );
    }
    if (settings.line) ctx.strokeRect(x, y, width, height);
    if (settings.style === "Numbered") {
      ctx.fillStyle = settings.grid;
      ctx.font = "bold " + Math.max(8, Math.min(16, height / 5)) + "px monospace";
      ctx.fillText(String(i), x + 2, y + Math.min(16, height));
    }
  }
  return canvas;
}
