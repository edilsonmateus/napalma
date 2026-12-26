import { randomUUID } from "node:crypto";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { deleteObjectsFromR2, uploadBufferToR2 } from "../services/r2Storage.service.js";
import { ACQUISITION_POSTER_FOLDER, processAcquisitionPosterImage } from "../services/acquisitionDefaultPosterImage.service.js";

const localFolder = new URL(`../../uploads/${ACQUISITION_POSTER_FOLDER}/`, import.meta.url);
const assetFields = { id: true, name: true, imageUrl: true, active: true };
const posterIdSchema = z.string().uuid();
const posterStatusSchema = z.object({ active: z.boolean() });

export async function listAcquisitionDefaultPosters(_req, res, next) {
  try {
    const items = await prisma.acquisitionDefaultPoster.findMany({
      select: assetFields,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }]
    });
    res.json({ items });
  } catch (error) {
    next(error);
  }
}

export async function createAcquisitionDefaultPoster(req, res, next) {
  if (!req.file) return res.status(400).json({ message: "Selecione uma imagem para enviar." });

  let processed;
  try {
    processed = await processAcquisitionPosterImage(req.file.buffer);
  } catch (error) {
    const message = error.code === "invalid_poster_format" ? error.message : "Não foi possível processar esta imagem.";
    return res.status(400).json({ message });
  }

  const { buffer, checksum } = processed;
  const where = { checksum };
  let cleanup;
  try {
    const existing = await prisma.acquisitionDefaultPoster.findUnique({ where, select: assetFields });
    if (existing) return res.json({ item: existing, duplicate: true });

    let imageUrl;
    if (process.env.NODE_ENV === "production") {
      const uploaded = await uploadBufferToR2({
        buffer, mimeType: "image/webp", extension: "webp", keyPrefix: ACQUISITION_POSTER_FOLDER
      });
      imageUrl = uploaded.url;
      cleanup = () => deleteObjectsFromR2([uploaded.storageKey]);
    } else {
      const filename = `${randomUUID()}.webp`;
      const path = new URL(filename, localFolder);
      await mkdir(localFolder, { recursive: true });
      await writeFile(path, buffer, { flag: "wx" });
      imageUrl = `/uploads/${ACQUISITION_POSTER_FOLDER}/${filename}`;
      cleanup = () => unlink(path);
    }

    const name = req.file.originalname.replace(/\.[^.]*$/, "").trim().slice(0, 120) || "Ilustração de evento";
    const item = await prisma.acquisitionDefaultPoster.create({
      data: { name, imageUrl, ...where }, select: assetFields
    });
    cleanup = undefined;
    res.status(201).json({ item });
  } catch (error) {
    await cleanup?.().catch((cleanupError) => {
      console.error("Falha ao remover arte do Garimpeiro após erro de cadastro:", cleanupError.code);
    });
    if (error?.code === "P2002") {
      try {
        const existing = await prisma.acquisitionDefaultPoster.findUniqueOrThrow({ where, select: assetFields });
        return res.json({ item: existing, duplicate: true });
      } catch (lookupError) {
        return next(lookupError);
      }
    }
    if (error?.code === "r2_not_configured") {
      return res.status(503).json({ message: "O armazenamento de imagens está indisponível." });
    }
    next(error);
  }
}

export async function updateAcquisitionDefaultPoster(req, res, next) {
  try {
    const id = posterIdSchema.parse(req.params.id);
    const data = posterStatusSchema.parse(req.body);
    const item = await prisma.acquisitionDefaultPoster.update({ where: { id }, data, select: assetFields });
    res.json({ item });
  } catch (error) {
    if (error?.code === "P2025") return res.status(404).json({ message: "Arte não encontrada." });
    next(error);
  }
}
