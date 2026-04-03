import { Router, type IRouter } from "express";
import { eq, sql, desc, and, isNull, or, gt } from "drizzle-orm";
import { db, filesTable } from "@workspace/db";
import {
  CreateFileBody,
  GetFileParams,
  DeleteFileParams,
  RecordDownloadParams,
  ListFilesResponseItem,
  ListFilesResponse,
  GetFileResponse,
  RecordDownloadResponse,
  GetStatsResponse,
} from "@workspace/api-zod";
import crypto from "crypto";

const router: IRouter = Router();

function isExpired(file: typeof filesTable.$inferSelect): boolean {
  if (file.isDeleted) return true;
  if (file.expiresAt && new Date() > file.expiresAt) return true;
  if (file.maxDownloads != null && file.downloadCount >= file.maxDownloads) return true;
  return false;
}

function toApiRecord(file: typeof filesTable.$inferSelect) {
  return {
    id: file.id,
    fileName: file.fileName,
    originalName: file.originalName,
    fileSize: Number(file.fileSize),
    mimeType: file.mimeType,
    objectPath: file.objectPath,
    downloadCount: file.downloadCount,
    maxDownloads: file.maxDownloads ?? null,
    expiresAt: file.expiresAt ? file.expiresAt.toISOString() : null,
    createdAt: file.createdAt.toISOString(),
    isExpired: isExpired(file),
  };
}

router.get("/files/stats", async (req, res): Promise<void> => {
  const allFiles = await db
    .select()
    .from(filesTable)
    .where(eq(filesTable.isDeleted, false))
    .orderBy(desc(filesTable.createdAt));

  const now = new Date();
  const activeFiles = allFiles.filter((f) => !isExpired(f));

  const totalDownloads = allFiles.reduce((acc, f) => acc + f.downloadCount, 0);
  const totalSizeBytes = activeFiles.reduce((acc, f) => acc + Number(f.fileSize), 0);

  const recentActivity = allFiles.slice(0, 5).map(toApiRecord);

  const stats = GetStatsResponse.parse({
    totalFiles: allFiles.length,
    activeFiles: activeFiles.length,
    totalDownloads,
    totalSizeBytes,
    recentActivity,
  });

  res.json(stats);
});

router.get("/files", async (req, res): Promise<void> => {
  const files = await db
    .select()
    .from(filesTable)
    .where(eq(filesTable.isDeleted, false))
    .orderBy(desc(filesTable.createdAt));

  const mapped = files.map(toApiRecord);
  res.json(ListFilesResponse.parse(mapped));
});

router.post("/files", async (req, res): Promise<void> => {
  const parsed = CreateFileBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ error: parsed.error.message }, "Invalid create file body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { fileName, originalName, fileSize, mimeType, objectPath, maxDownloads, expiryHours } = parsed.data;

  let expiresAt: Date | null = null;
  if (expiryHours != null && expiryHours > 0) {
    expiresAt = new Date(Date.now() + expiryHours * 60 * 60 * 1000);
  }

  const id = crypto.randomUUID();

  const [file] = await db
    .insert(filesTable)
    .values({
      id,
      fileName,
      originalName,
      fileSize,
      mimeType,
      objectPath,
      maxDownloads: maxDownloads ?? null,
      expiresAt,
    })
    .returning();

  res.status(201).json(GetFileResponse.parse(toApiRecord(file)));
});

router.get("/files/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = GetFileParams.safeParse({ id: raw });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [file] = await db
    .select()
    .from(filesTable)
    .where(and(eq(filesTable.id, params.data.id), eq(filesTable.isDeleted, false)));

  if (!file) {
    res.status(404).json({ error: "File not found" });
    return;
  }

  res.json(GetFileResponse.parse(toApiRecord(file)));
});

router.delete("/files/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteFileParams.safeParse({ id: raw });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [file] = await db
    .update(filesTable)
    .set({ isDeleted: true })
    .where(eq(filesTable.id, params.data.id))
    .returning();

  if (!file) {
    res.status(404).json({ error: "File not found" });
    return;
  }

  res.sendStatus(204);
});

router.post("/files/:id/download", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = RecordDownloadParams.safeParse({ id: raw });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [file] = await db
    .select()
    .from(filesTable)
    .where(and(eq(filesTable.id, params.data.id), eq(filesTable.isDeleted, false)));

  if (!file) {
    res.status(404).json({ error: "File not found" });
    return;
  }

  if (isExpired(file)) {
    res.status(410).json({ error: "File has expired or reached download limit" });
    return;
  }

  const [updated] = await db
    .update(filesTable)
    .set({ downloadCount: sql`${filesTable.downloadCount} + 1` })
    .where(eq(filesTable.id, file.id))
    .returning();

  const downloadUrl = `/api/storage${file.objectPath}`;
  const remainingDownloads =
    file.maxDownloads != null ? file.maxDownloads - (updated.downloadCount) : null;

  const response = RecordDownloadResponse.parse({
    downloadUrl,
    fileName: file.originalName,
    fileSize: Number(file.fileSize),
    mimeType: file.mimeType,
    remainingDownloads,
  });

  res.json(response);
});

export default router;
