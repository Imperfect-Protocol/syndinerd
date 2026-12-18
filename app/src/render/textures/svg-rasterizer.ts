/**
 * Browser-side SVG rasterizer seam for imperfect-graphics.
 *
 * The library owns the GPU texture; this app module owns the DOM
 * (Image + 2D canvas) and turns an SVG string into a drawable canvas
 * once. `Texture.fromSVG` calls this callback.
 */
export async function rasterizeSvg(svg: string, width: number, height: number): Promise<HTMLCanvasElement> {
  const image = new Image();
  image.decoding = "async";
  const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("SVG rasterization failed"));
    image.src = url;
    if (typeof image.decode === "function") {
      image.decode().then(() => resolve()).catch(() => { /* onload/onerror will settle */ });
    }
  });
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2D canvas context unavailable for SVG rasterization");
  }
  ctx.drawImage(image, 0, 0, width, height);
  return canvas;
}
