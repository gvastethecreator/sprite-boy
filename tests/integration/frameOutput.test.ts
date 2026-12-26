import { afterEach, expect, it, vi } from "vitest";
import JSZip from "jszip";
import type { AssetRepository } from "../../core/assets";
import { encodeGif, frameArchive } from "../../core/engine/animation";
import { createSprite } from "../../core/engine/creator";
import { png, renderFrame, renderSheet, sheetLayout, stroke, surface } from "../../core/engine/frameImage";
import { reel } from "../../core/engine/reel";
import { spacedCells } from "../../core/engine/timeline";
import { studioProjectV1Fixture as project } from "../contract/fixtures/studioProjectV1";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const track = reel(project, project.sequences["sequence-main"]);

it("aligns mixed sizes to slice cells, including margins, gaps and numbering", async () => {
  const sizes = [{ width: 9, height: 7 }, { width: 5, height: 11 }, { width: 1, height: 1 }];
  const settings = { columns: 2, marginX: 2, marginY: 1, gapX: 3, gapY: 2,
    background: "#000", grid: "#fff", line: 1, style: "Numbered" as const };
  const layout = sheetLayout(sizes, settings);
  expect(spacedCells(layout, 2, 2, settings).slice(0, 3)).toEqual(layout.cells);
  expect(spacedCells(sizes[2], 2, 2, settings)).toEqual([]);
  const ctx = { drawImage: vi.fn(), fillText: vi.fn(), fillRect: vi.fn(), strokeRect: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  const frames = sizes.map(surface);
  const render = vi.fn(async (i: number) => frames[i]);
  const sheet = await renderSheet(sizes, settings, render);
  expect(sheet).toMatchObject({ width: 25, height: 26 });
  expect(ctx.drawImage).toHaveBeenCalledWith(frames[1], 16, 1);
  expect(ctx.fillText).toHaveBeenCalledWith("2", 4, 25);
  await renderSheet(sizes, { ...settings, style: "Grid only", background: "" }, render);
  expect(render).toHaveBeenCalledTimes(3);
  expect(ctx.strokeRect).toHaveBeenCalledTimes(6);
  await renderSheet(sizes, { ...settings, line: 0, style: "Full sheet" }, render);
  expect(ctx.strokeRect).toHaveBeenCalledTimes(6);
  expect(() => surface({ width: 16384, height: 8192 })).toThrow("too large");
});

it("draws continuous strokes and erases a single pixel on a stationary tap", () => {
  const ctx = { fillRect: vi.fn(), clearRect: vi.fn() };
  const canvas = ctx as unknown as CanvasRenderingContext2D;
  stroke(canvas, { x: 1, y: 3 }, { x: 3, y: 1 }, 2, "#fff");
  expect(ctx.fillRect.mock.calls).toEqual([[0,2,2,2], [1,1,2,2], [2,0,2,2]]);
  stroke(canvas, { x: 1, y: 2 }, { x: 1, y: 2 }, 1, null);
  expect(ctx.clearRect).toHaveBeenCalledWith(1, 2, 1, 1);
});

it("releases the source bitmap after compositing and reports a failed PNG encoder", async () => {
  const bitmap = { close: vi.fn(), width: 128, height: 128 };
  vi.stubGlobal("createImageBitmap", async () => bitmap);
  const ctx = { canvas: surface(bitmap), drawImage: vi.fn(), setTransform: vi.fn(), clearRect: vi.fn(),
    fillRect: vi.fn(), save: vi.fn(), restore: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  const assets = { getBlob: async () => new Blob(["image"]) } as unknown as AssetRepository;
  const canvas = await renderFrame(project, assets, project.cels["cel-composition"]);
  expect(ctx.drawImage.mock.calls[0][0]).toBe(bitmap);
  expect(bitmap.close).toHaveBeenCalledOnce();
  const image = new Blob(["png"], { type: "image/png" });
  canvas.toBlob = (callback, type) => callback(type === image.type ? image : null);
  await expect(png(canvas)).resolves.toBe(image);
  canvas.toBlob = callback => callback(null);
  await expect(png(canvas)).rejects.toThrow("Could not encode");
});

it("writes only rendered, visible frames into the archive, keeping their original IDs", async () => {
  const [a, b] = track.frames;
  const archive = await frameArchive([a, { ...b, hidden: true }, { ...a, id: 99 }],
    async id => id === 99 ? null : "data:image/png;base64,YWJj");
  const zip = await JSZip.loadAsync(archive);
  expect(Object.keys(zip.files).filter(p => p.endsWith(".png"))).toEqual(["sprites/frame_" + a.id + ".png"]);
  expect(await zip.file("sprites/frame_" + a.id + ".png")?.async("string")).toBe("abc");
});

const gif = vi.hoisted(() => vi.fn());
vi.mock("gifshot", () => ({ default: { createGIF: gif } }));

it("keeps image blocks intact when writing individual GIF frame delays", async () => {
  const header = "GIF89a\x01\0\x01\0\x80\0\0\0\0\0\xff\xff\xff";
  const block = (delay: number) => "!\xf9\x04\0" + String.fromCharCode(delay) +
    "\0\0\0,\0\0\0\0\x01\0\x01\0\0\x02\x02D\x01\0";
  const url = (a: number, b: number) => "data:image/gif;base64," + btoa(header + block(a) + block(b) + ";");
  gif.mockImplementation((_, callback) => callback({ image: url(8, 8) }));
  const render = async (id: number) => "image-" + id;
  const { animation, frames } = track;
  await expect(encodeGif(animation, frames, render, [120, 75])).resolves.toBe(url(12, 8));
  await expect(encodeGif(animation, frames, render)).resolves.toBe(url(8, 8));
  await expect(encodeGif(animation, frames, render, [200])).rejects.toThrow("all frame durations");
  gif.mockImplementationOnce((_, callback) => callback({ error: new Error("Encoding failed") }));
  await expect(encodeGif(animation, frames, render)).rejects.toThrow("Encoding failed");
  await expect(encodeGif(animation, frames, async () => null)).rejects.toThrow("no frames");
});

it("sends only attached images and reads model output instead of echoing the input", async () => {
  const image = { type: "image", data: "YWJj", mime_type: "image/webp" };
  const request = vi.fn().mockResolvedValueOnce(Response.json({ steps: [
    { type: "user_input", content: [{ type: "image", data: "AAAA" }] },
    { type: "model_output", content: [image] },
  ] })).mockResolvedValueOnce(Response.json({ steps: [
    { type: "model_output", content: [{ type: "text", text: "Four poses." }, image] },
  ] })).mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(new Response(null, { status: 429 }));
  vi.stubGlobal("fetch", request);
  const file = await createSprite("test", "model", "Edit", "Turn", [new Blob(["abc"], {type:"image/png"})]);
  expect(file).toMatchObject({ name: "Sprite.webp", type: "image/webp", size: 3 });
  expect(JSON.parse(request.mock.calls[0][1].body)).toMatchObject({
    model: "model", store: false, input: [{ type: "text" }, { type: "image", mime_type: "image/png", data: "YWJj" }],
  });
  await expect(createSprite("test", "model", "Analyze", "", [])).resolves.toBe("Four poses.");
  await expect(createSprite("test", "model", "Full sheet", "", [])).rejects.toThrow("No image");
  request.mockResolvedValueOnce(Response.json({ steps: [{ type: "model_output" }] }));
  for (const mime of ["image/jpeg", undefined]) {
    request.mockResolvedValueOnce(Response.json({ steps: [
      { type: "model_output", content: [{ ...image, mime_type: mime }] },
    ] }));
  }
  await expect(createSprite("test", "model", "New asset", "", [])).rejects.toThrow("429");
  await expect(createSprite("test", "model", "Analyze", "", [])).resolves.toBe("No analysis returned.");
  await expect(createSprite("test", "model", "New asset", "", [])).resolves.toMatchObject({ name: "Sprite.jpg" });
  await expect(createSprite("test", "model", "Edit", "", [])).resolves.toMatchObject({ name: "Sprite.png" });
});
