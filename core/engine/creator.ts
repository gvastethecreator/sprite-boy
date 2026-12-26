// Gemini Interactions REST API. Only send the images explicitly attached to this request.
interface ContentBlock {
  type: string;
  text?: string;
  data?: string;
  mime_type?: string;
}

export async function createSprite(
  key: string,
  engine: string,
  mode: string,
  prompt: string,
  images: Blob[],
) {
  const analyze = mode === "Analyze";
  const model = analyze ? "gemini-3.6-flash" : engine;
  const instruction: Record<string, string> = {
    "New asset": "Draw a standalone pixel art sprite on a transparent background.",
    Variation: "Make a variation matching the reference palette, style and pixel scale.",
    "In-between": "Draw one intermediate frame between the supplied poses.",
    "Full sheet": "Draw a complete sprite sheet in a regular grid.",
    Edit: "Edit this sprite preserving its pose and style.",
    Analyze: "Review the sheet for consistency, palette and layout.",
  };
  const text = instruction[mode] + " " + prompt;
  const input: ContentBlock[] = [{type: "text", text}];
  for (const image of images) {
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(image);
    });
    input.push({type: "image", mime_type: image.type, data});
  }
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": key,
      "Api-Revision": "2026-05-20",
    },
    body: JSON.stringify({model, input, store: false}),
  });
  if (!response.ok)
    throw Error(
      "Google rejected the request (" + response.status + "). Check the model, API key and quota.",
    );
  const data: { steps?: { type: string; content?: ContentBlock[] }[] } = await response.json();
  const result = data.steps?.flatMap(step => step.type === "model_output" ? step.content ?? [] : []) ?? [];
  if (analyze) {
    return result.filter(block => block.type === "text").map(block => block.text).join("\n") || "No analysis returned.";
  }
  const image = result.find(block => block.type === "image" && block.data);
  if (!image?.data) throw Error("No image returned.");
  const type = image.mime_type ?? "image/png";
  const extension = type === "image/jpeg" ? "jpg" : type === "image/webp" ? "webp" : "png";
  return new File([Uint8Array.from(atob(image.data), (c) => c.charCodeAt(0))], "Sprite." + extension, { type });
}
