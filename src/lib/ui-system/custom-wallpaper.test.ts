import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { prepareCustomWallpaper, readCustomWallpaper } from "./custom-wallpaper";

const raster = () => sharp({ create: { width: 12, height: 8, channels: 4, background: "#c99a83" } });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("stored custom wallpaper", () => {
  it("reads encoded JPEG and lossy or lossless WebP", async () => {
    for (const [mime, bytes] of [
      ["jpeg", await raster().jpeg().toBuffer()],
      ["webp", await raster().webp().toBuffer()],
      ["webp", await raster().webp({ lossless: true }).toBuffer()],
    ] as const) {
      const value = `data:image/${mime};base64,${bytes.toString("base64")}`;
      expect(readCustomWallpaper(value)).toBe(value);
    }
  });

  it("rejects unsafe, mismatched, oversized and malformed values", async () => {
    const jpeg = (await raster().jpeg().toBuffer()).toString("base64");
    for (const value of [
      null,
      "https://example.com/wallpaper.jpeg",
      "data:image/svg+xml;base64,PHN2Zy8+",
      "data:image/jpeg;base64,broken==",
      `data:image/jpeg;base64,${jpeg}\n`,
      `data:image/webp;base64,${jpeg}`,
      `data:image/jpeg;base64,${"A".repeat(600_000)}`,
    ]) {
      expect(readCustomWallpaper(value)).toBeNull();
    }
  });
});

describe("custom wallpaper upload", () => {
  it("rejects oversized files, non-raster content and huge decoded dimensions", async () => {
    await expect(prepareCustomWallpaper(new File([new Uint8Array(10 * 1024 * 1024 + 1)], "photo.png")))
      .rejects.toThrow("até 10 MB");
    await expect(prepareCustomWallpaper(new File(["<svg />"], "photo.png", { type: "image/png" })))
      .rejects.toThrow("JPEG, PNG ou WebP");

    const png = Uint8Array.from(await raster().png().toBuffer());
    new DataView(png.buffer).setUint32(16, 50_000); // IHDR width
    await expect(prepareCustomWallpaper(new File([png], "huge.png"))).rejects.toThrow("grande demais");
  });

  it("releases the object URL when decoding fails", async () => {
    const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:wallpaper");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.stubGlobal("Image", class {
      decode() {
        return Promise.reject(new Error("invalid bytes"));
      }
    });
    const png = Uint8Array.from(await raster().png().toBuffer());
    await expect(prepareCustomWallpaper(new File([png], "broken.png"))).rejects.toThrow("abrir a imagem");
    expect(create).toHaveBeenCalledOnce();
    expect(revoke).toHaveBeenCalledWith("blob:wallpaper");
  });
});
