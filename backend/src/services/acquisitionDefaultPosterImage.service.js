import { createHash } from "node:crypto";
import sharp from "sharp";

export const ACQUISITION_POSTER_FOLDER = "events/garimpeiro-posters";

export async function processAcquisitionPosterImage(input) {
  const image = sharp(input, { limitInputPixels: 40_000_000, failOn: "error" });
  const metadata = await image.metadata();
  if (!["jpeg", "png", "webp"].includes(metadata.format)) {
    throw Object.assign(new Error("Use uma imagem JPG, PNG ou WebP."), { code: "invalid_poster_format" });
  }
  const buffer = await image.rotate()
    .resize(1080, 1350, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 84 })
    .toBuffer();
  return { buffer, checksum: createHash("sha256").update(buffer).digest("hex") };
}
