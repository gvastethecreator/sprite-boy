// Model IDs and output modes from legacy projects. A key lives only for the request.
export async function createSprite(
  key: string,
  engine: string,
  mode: string,
  prompt: string,
  images: Blob[],
) {
  const analyze = mode === "Analyze";
  const model = analyze ? "gemini-3-pro-preview" : engine;
  const imagen = model === "imagen-4.0-generate-001";
  const parts = [];
  if (!imagen)
    for (const blob of images) {
      const data = await new Promise<string>((ok, fail) => {
        const reader = new FileReader();
        reader.onload = () => ok(String(reader.result).split(",")[1]);
        reader.onerror = () => fail(reader.error);
        reader.readAsDataURL(blob);
      });
      parts.push({ inlineData: { mimeType: blob.type, data } });
    }
  const instruction: Record<string, string> = {
    "New asset": "Draw a standalone pixel art sprite on a transparent background.",
    Variation: "Make a variation matching the reference palette, style and pixel scale.",
    "In-between": "Draw one intermediate frame between the supplied poses.",
    "Full sheet": "Draw a complete sprite sheet in a regular grid.",
    Edit: "Edit this sprite preserving its pose and style.",
    Analyze: "Review the sheet for consistency, palette and layout.",
  };
  const text = instruction[mode] + " " + prompt;
  const body = imagen
    ? { instances: [{ prompt: text }], parameters: { sampleCount: 1, aspectRatio: "1:1" } }
    : {
        contents: [{ parts: [...parts, { text }] }],
        ...(!analyze ? { generationConfig: { responseModalities: ["TEXT", "IMAGE"] } } : {}),
      };
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(model) +
      (imagen ? ":predict" : ":generateContent"),
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
    },
  );
  if (!response.ok)
    throw Error(
      "Google rejected the request (" + response.status + "). Check the model, API key and quota.",
    );
  const data = await response.json();
  const outputs = data.candidates?.[0]?.content?.parts;
  if (analyze) return String(outputs?.[0]?.text ?? "No analysis returned.");
  const image = outputs?.find((p: { inlineData?: unknown }) => p.inlineData)?.inlineData;
  const base64 = imagen ? data.predictions?.[0]?.bytesBase64Encoded : image?.data;
  if (!base64) throw Error("No image returned.");
  const type = image?.mimeType ?? data.predictions?.[0]?.mimeType ?? "image/png";
  return new File(
    [Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))],
    "Sprite." + (type === "image/jpeg" ? "jpg" : "png"),
    { type },
  );
}
