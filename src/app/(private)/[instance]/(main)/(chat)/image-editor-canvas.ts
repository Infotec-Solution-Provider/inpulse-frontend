export interface Point {
  x: number;
  y: number;
}

export interface CropArea extends Point {
  width: number;
  height: number;
}

export type QuarterTurns = 0 | 1 | 2 | 3;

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
  quarterTurns: QuarterTurns;
}

export interface TextMark {
  kind: "text";
  position: Point;
  text: string;
  color: string;
  size: number;
  maxWidth: number;
  maxHeight: number;
  placementArea: CropArea;
  quarterTurns: QuarterTurns;
}

export type ImageEdit =
  | Stroke
  | EmojiMark
  | TextMark
  | { kind: "crop"; area: CropArea }
  | { kind: "rotate"; quarterTurns: QuarterTurns };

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

export function getOrientedSize(area: CropArea, quarterTurns: QuarterTurns) {
  return quarterTurns % 2 === 0
    ? { width: area.width, height: area.height }
    : { width: area.height, height: area.width };
}

export function getSourcePoint(
  area: CropArea,
  quarterTurns: QuarterTurns,
  xRatio: number,
  yRatio: number,
): Point {
  const { x, y, width, height } = area;
  switch (quarterTurns) {
    case 0:
      return { x: x + xRatio * width, y: y + yRatio * height };
    case 1:
      return { x: x + yRatio * width, y: y + (1 - xRatio) * height };
    case 2:
      return { x: x + (1 - xRatio) * width, y: y + (1 - yRatio) * height };
    case 3:
      return { x: x + (1 - yRatio) * width, y: y + xRatio * height };
  }
}

function getOrientedPoint(area: CropArea, quarterTurns: QuarterTurns, point: Point): Point {
  const x = point.x - area.x;
  const y = point.y - area.y;
  switch (quarterTurns) {
    case 0:
      return { x, y };
    case 1:
      return { x: area.height - y, y: x };
    case 2:
      return { x: area.width - x, y: area.height - y };
    case 3:
      return { x: y, y: area.width - x };
  }
}

function fitTextAnchor(mark: TextMark, halfWidth: number, halfHeight: number): Point {
  const area = mark.placementArea;
  const point = getOrientedPoint(area, mark.quarterTurns, mark.position);
  const { width, height } = getOrientedSize(area, mark.quarterTurns);
  const marginX = Math.min(halfWidth, width / 2);
  const marginY = Math.min(halfHeight, height / 2);
  const x = Math.max(marginX, Math.min(point.x, width - marginX));
  const y = Math.max(marginY, Math.min(point.y, height - marginY));
  if (x === point.x && y === point.y) return mark.position;
  return getSourcePoint(area, mark.quarterTurns, x / width, y / height);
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

function wrapParagraph(context: CanvasRenderingContext2D, paragraph: string, maxWidth: number) {
  const fits = (text: string) => context.measureText(text).width <= maxWidth;
  if (fits(paragraph)) return [paragraph];

  const lines: string[] = [];
  let line = "";
  for (const word of paragraph.match(/\S+/g) ?? []) {
    const joined = line ? `${line} ${word}` : word;
    if (fits(joined)) {
      line = joined;
      continue;
    }

    if (line) lines.push(line);
    if (fits(word)) {
      line = word;
      continue;
    }

    line = "";
    for (const character of word) {
      if (line && !fits(line + character)) {
        lines.push(line);
        line = "";
      }
      line += character;
    }
  }
  lines.push(line);
  return lines;
}

function orientMark(
  context: CanvasRenderingContext2D,
  position: Point,
  quarterTurns: QuarterTurns,
) {
  context.translate(position.x, position.y);
  context.rotate((-quarterTurns * Math.PI) / 2);
  context.textAlign = "center";
  context.textBaseline = "middle";
}

function drawMark(context: CanvasRenderingContext2D, mark: EmojiMark | TextMark) {
  context.save();
  if (mark.kind === "emoji") {
    orientMark(context, mark.position, mark.quarterTurns);
    context.font = `${mark.size}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    context.fillStyle = "#111827";
    context.fillText(mark.emoji, 0, 0);
  } else {
    const paragraphs = mark.text.split(/\r\n?|\n/);
    const wrap = (size: number) => {
      context.font = `600 ${size}px system-ui, sans-serif`;
      return paragraphs.flatMap((paragraph) => wrapParagraph(context, paragraph, mark.maxWidth));
    };
    let size = mark.size;
    let lines = wrap(size);
    const height = lines.length * size * 1.2;
    if (height > mark.maxHeight) {
      size *= mark.maxHeight / height;
      lines = wrap(size);
    }

    context.fillStyle = mark.color;
    const rgb = Number.parseInt(mark.color.slice(1), 16);
    const brightness = 0.2126 * (rgb >> 16) + 0.7152 * ((rgb >> 8) & 255) + 0.0722 * (rgb & 255);
    context.strokeStyle = brightness < 112 ? "rgba(255, 255, 255, 0.55)" : "rgba(0, 0, 0, 0.65)";
    context.lineWidth = Math.max(0.8, size * 0.08);
    context.lineJoin = "round";
    const lineHeight = size * 1.2;
    const blockWidth = Math.min(
      mark.maxWidth,
      Math.max(...lines.map((line) => context.measureText(line).width)),
    );
    const outlineMargin = context.lineWidth / 2 + 1;
    const anchor = fitTextAnchor(
      mark,
      blockWidth / 2 + outlineMargin,
      (lines.length * lineHeight) / 2 + outlineMargin,
    );
    orientMark(context, anchor, mark.quarterTurns);
    lines.forEach((line, index) => {
      const baseline = (index - (lines.length - 1) / 2) * lineHeight;
      context.strokeText(line, 0, baseline, mark.maxWidth);
      context.fillText(line, 0, baseline, mark.maxWidth);
    });
  }

  context.restore();
}

export function renderImage(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  crop: CropArea,
  edits: ImageEdit[],
  quarterTurns: QuarterTurns,
  selection?: CropArea | null,
) {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas indisponível");

  context.resetTransform();
  context.clearRect(0, 0, canvas.width, canvas.height);
  const orientedSize = getOrientedSize(crop, quarterTurns);
  context.scale(canvas.width / orientedSize.width, canvas.height / orientedSize.height);
  switch (quarterTurns) {
    case 1:
      context.transform(0, 1, -1, 0, crop.height, 0);
      break;
    case 2:
      context.transform(-1, 0, 0, -1, crop.width, crop.height);
      break;
    case 3:
      context.transform(0, -1, 1, 0, 0, crop.width);
      break;
  }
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
    if (edit.kind === "emoji" || edit.kind === "text") drawMark(context, edit);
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
    const pixel = orientedSize.width / canvas.getBoundingClientRect().width;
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
  quarterTurns: QuarterTurns,
): Promise<File> {
  const canvas = document.createElement("canvas");
  const orientedSize = getOrientedSize(crop, quarterTurns);
  canvas.width = orientedSize.width;
  canvas.height = orientedSize.height;
  try {
    renderImage(canvas, image, crop, edits, quarterTurns);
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
