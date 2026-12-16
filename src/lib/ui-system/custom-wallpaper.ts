export const CUSTOM_WALLPAPER_KEY = "inpulse.ui-custom-wallpaper";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_STORED_LENGTH = 550 * 1024;
const MAX_INPUT_EDGE = 12_000;
const MAX_INPUT_PIXELS = 36_000_000;
const MAX_OUTPUT_EDGE = 1440;
const JPEG_PREFIX = "data:image/jpeg;base64,";
const WEBP_PREFIX = "data:image/webp;base64,";

interface Dimensions {
  width: number;
  height: number;
}

interface Raster extends Dimensions {
  mime: "image/jpeg" | "image/png" | "image/webp";
}

function jpegDimensions(data: DataView): Dimensions | null {
  let cursor = 2;
  while (cursor < data.byteLength) {
    if (data.getUint8(cursor++) !== 0xff) return null;
    while (cursor < data.byteLength && data.getUint8(cursor) === 0xff) cursor++;
    if (cursor >= data.byteLength) return null;
    const marker = data.getUint8(cursor++);
    if (marker === 0x00 || marker === 0xd9 || marker === 0xda) return null;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (cursor + 2 > data.byteLength) return null;
    const length = data.getUint16(cursor);
    if (length < 2 || cursor + length > data.byteLength) return null;
    // JPEG Start of Frame markers carry dimensions. The excluded markers carry tables or extensions.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return length >= 8
        ? { width: data.getUint16(cursor + 5), height: data.getUint16(cursor + 3) }
        : null;
    }
    cursor += length;
  }
  return null;
}

function pngDimensions(data: DataView): Dimensions | null {
  const headerLength = 33;
  if (data.byteLength < headerLength || data.getUint32(8) !== 13 || data.getUint32(12) !== 0x49484452) {
    return null;
  }
  for (let cursor = headerLength; cursor + 12 <= data.byteLength;) {
    const length = data.getUint32(cursor);
    const chunk = data.getUint32(cursor + 4);
    if (cursor + 12 + length > data.byteLength || chunk === 0x6163544c) return null; // acTL
    if (chunk === 0x49444154) return { width: data.getUint32(16), height: data.getUint32(20) }; // IDAT
    cursor += 12 + length;
  }
  return null;
}

function webpDimensions(data: DataView): Dimensions | null {
  if (data.byteLength < 25 || data.getUint32(4, true) + 8 !== data.byteLength) return null;
  const chunk = data.getUint32(12);
  const length = data.getUint32(16, true);
  if (length > data.byteLength - 20) return null;
  if (chunk === 0x5650384c && length >= 5 && data.getUint8(20) === 0x2f) { // VP8L
    const size = data.getUint32(21, true);
    return { width: (size & 0x3fff) + 1, height: ((size >>> 14) & 0x3fff) + 1 };
  }
  if (chunk === 0x56503820 && length >= 10 && (data.getUint32(22) & 0xffffff) === 0x9d012a) { // VP8
    return { width: data.getUint16(26, true) & 0x3fff, height: data.getUint16(28, true) & 0x3fff };
  }
  if (chunk === 0x56503858 && length === 10 && (data.getUint8(20) & 0x02) === 0) { // VP8X, still images
    return { width: (data.getUint32(23, true) >>> 8) + 1, height: (data.getUint32(26, true) >>> 8) + 1 };
  }
  return null;
}

function readRaster(buffer: ArrayBuffer): Raster | null {
  const data = new DataView(buffer);
  if (data.byteLength < 12) return null;
  if (data.getUint16(0) === 0xffd8) {
    const size = jpegDimensions(data);
    return size && { ...size, mime: "image/jpeg" };
  }
  if (data.getUint32(0) === 0x89504e47 && data.getUint32(4) === 0x0d0a1a0a) {
    const size = pngDimensions(data);
    return size && { ...size, mime: "image/png" };
  }
  if (data.getUint32(0) === 0x52494646 && data.getUint32(8) === 0x57454250) { // RIFF and WEBP
    const size = webpDimensions(data);
    return size && { ...size, mime: "image/webp" };
  }
  return null;
}

export function readCustomWallpaper(value: string | null): string | null {
  if (value === null || value.length > MAX_STORED_LENGTH) return null;
  const prefix = value.startsWith(JPEG_PREFIX) ? JPEG_PREFIX : WEBP_PREFIX;
  if (!value.startsWith(prefix)) return null;
  const payload = value.slice(prefix.length);
  if (payload.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}(?![\s\S])/.test(payload)) return null;

  const decoded = atob(payload);
  const bytes = Uint8Array.from(decoded, (character) => character.charCodeAt(0));
  const size = readRaster(bytes.buffer);
  const mime = prefix === JPEG_PREFIX ? "image/jpeg" : "image/webp";
  return size?.mime === mime && size.width > 0 && size.height > 0 && Math.max(size.width, size.height) <= MAX_OUTPUT_EDGE
    ? value
    : null;
}

export async function prepareCustomWallpaper(file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) throw new Error("Escolha uma imagem de até 10 MB.");
  const buffer = await file.arrayBuffer().catch(() => {
    throw new Error("Não foi possível ler a imagem selecionada.");
  });
  const source = readRaster(buffer);
  if (!source || source.width === 0 || source.height === 0) {
    throw new Error("Escolha uma imagem estática válida em JPEG, PNG ou WebP.");
  }
  if (Math.max(source.width, source.height) > MAX_INPUT_EDGE || source.width * source.height > MAX_INPUT_PIXELS) {
    throw new Error("A imagem é grande demais. Escolha uma com até 36 megapixels e 12.000 pixels por lado.");
  }

  let url: string | undefined;
  try {
    url = URL.createObjectURL(new Blob([buffer], { type: source.mime }));
    const image = new Image();
    image.src = url;
    await image.decode();
    if (image.naturalWidth === 0 || image.naturalHeight === 0) throw new Error();
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error();

    for (const edge of [MAX_OUTPUT_EDGE, 1080, 768]) {
      const scale = Math.min(1, edge / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.fillStyle = "#ebe7e2";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.84, 0.68]) {
        const encoded = readCustomWallpaper(canvas.toDataURL("image/jpeg", quality));
        if (encoded) return encoded;
      }
    }
  } catch {
    throw new Error("Não foi possível abrir a imagem selecionada.");
  } finally {
    if (url) URL.revokeObjectURL(url);
  }

  throw new Error("Não foi possível reduzir a imagem ao tamanho do fundo.");
}
