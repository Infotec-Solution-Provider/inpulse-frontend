export interface Point {
  x: number;
  y: number;
}

export interface CropArea extends Point {
  width: number;
  height: number;
}

export interface Stroke {
  kind: "stroke";
  points: Point[];
  color: string;
  width: number;
}

export interface EmojiMark {
  kind: "emoji";
  position: Point;
  emoji: string;
  size: number;
}

export type ImageEdit = Stroke | EmojiMark | { kind: "crop"; area: CropArea };

const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function getCropArea(start: Point, end: Point): CropArea | null {
  const x = Math.round(Math.min(start.x, end.x));
  const y = Math.round(Math.min(start.y, end.y));
  const width = Math.round(Math.max(start.x, end.x)) - x;
  const height = Math.round(Math.max(start.y, end.y)) - y;
  return width && height ? { x, y, width, height } : null;
}

function drawStroke(context: CanvasRenderingContext2D, stroke: Stroke) {
  const [start, ...points] = stroke.points;
  context.beginPath();
  if (points.length === 0) {
    context.arc(start.x, start.y, stroke.width / 2, 0, 2 * Math.PI);
    context.fillStyle = stroke.color;
    context.fill();
    return;
  }

  context.moveTo(start.x, start.y);
  for (const point of points) context.lineTo(point.x, point.y);
  context.strokeStyle = stroke.color;
  context.lineWidth = stroke.width;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.stroke();
}

export function renderImage(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  crop: CropArea,
  edits: ImageEdit[],
  selection?: CropArea | null,
) {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas indisponível");

  context.resetTransform();
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.scale(canvas.width / crop.width, canvas.height / crop.height);
  context.translate(-crop.x, -crop.y);
  context.drawImage(
    image,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
  );

  for (const edit of edits) {
    if (edit.kind === "stroke") drawStroke(context, edit);
    if (edit.kind === "emoji") {
      context.font = `${edit.size}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillStyle = "#111827";
      context.fillText(edit.emoji, edit.position.x, edit.position.y);
    }
  }

  if (selection) {
    const right = crop.x + crop.width;
    const bottom = crop.y + crop.height;
    const selectionRight = selection.x + selection.width;
    const selectionBottom = selection.y + selection.height;
    context.fillStyle = "rgba(0, 0, 0, 0.55)";
    context.fillRect(crop.x, crop.y, crop.width, selection.y - crop.y);
    context.fillRect(crop.x, selectionBottom, crop.width, bottom - selectionBottom);
    context.fillRect(crop.x, selection.y, selection.x - crop.x, selection.height);
    context.fillRect(selectionRight, selection.y, right - selectionRight, selection.height);
    const pixel = crop.width / canvas.getBoundingClientRect().width;
    context.beginPath();
    for (const fraction of [1 / 3, 2 / 3]) {
      const x = selection.x + selection.width * fraction;
      const y = selection.y + selection.height * fraction;
      context.moveTo(x, selection.y);
      context.lineTo(x, selectionBottom);
      context.moveTo(selection.x, y);
      context.lineTo(selectionRight, y);
    }
    context.strokeStyle = "rgba(255, 255, 255, 0.42)";
    context.lineWidth = pixel;
    context.stroke();
    context.strokeStyle = "#fff";
    context.lineWidth = 2 * pixel;
    context.strokeRect(selection.x, selection.y, selection.width, selection.height);
  }
}

export async function exportEditedImage(
  original: File,
  image: HTMLImageElement,
  crop: CropArea,
  edits: ImageEdit[],
): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = crop.width;
  canvas.height = crop.height;
  try {
    renderImage(canvas, image, crop, edits);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => (result?.size ? resolve(result) : reject(new Error("Imagem vazia"))),
        original.type,
        0.92,
      );
    });
    const name =
      blob.type === original.type
        ? original.name
        : `${original.name.replace(/\.[^.]+$/, "")}.${extensions[blob.type] ?? "png"}`;
    return new File([blob], name, { type: blob.type });
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
