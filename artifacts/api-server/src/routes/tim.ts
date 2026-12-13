import { Router } from "express";
import { asc, eq, sql } from "drizzle-orm";
import multer from "multer";
import {
  db,
  timImportBatches,
  timImportSourceRows,
  timConcepts,
  timConceptReviews,
} from "@workspace/db";

const router = Router();

// Created on first use so existing databases need no manual migration.
let reviewTableReady: Promise<unknown> | null = null;
function ensureReviewTable() {
  reviewTableReady ??= db
    .execute(
      sql`CREATE TABLE IF NOT EXISTS tim_concept_reviews (
        concept_id text PRIMARY KEY,
        pairs jsonb NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now()
      )`,
    )
    .catch((error) => {
      reviewTableReady = null;
      throw error;
    });
  return reviewTableReady;
}

// All saved reviewer actions.
router.get("/tim/reviews", async (_req, res) => {
  try {
    await ensureReviewTable();
    const rows = await db.select().from(timConceptReviews);
    res.json({ success: true, reviews: rows });
  } catch {
    res.status(500).json({ error: "Failed to load saved reviews." });
  }
});

// Save (replace) the review state of one concept.
router.put("/tim/reviews/:conceptId", async (req, res) => {
  const pairs = req.body?.pairs;
  if (!pairs || typeof pairs !== "object" || Array.isArray(pairs)) {
    res.status(400).json({ error: "Body must contain a pairs object." });
    return;
  }
  try {
    await ensureReviewTable();
    await db
      .insert(timConceptReviews)
      .values({ conceptId: req.params.conceptId, pairs })
      .onConflictDoUpdate({
        target: timConceptReviews.conceptId,
        set: { pairs, updatedAt: new Date() },
      });
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: "Failed to save review." });
  }
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    // Original workbook.
    fileSize: 25 * 1024 * 1024,
    // The parsed release package is sent as a text field and contains every
    // worksheet row; multer's 1 MB default rejects any real termbase.
    fieldSize: 64 * 1024 * 1024,
    files: 1,
  },
});

const allowedExtensions = [".xlsx", ".csv"];

function isAllowedFile(filename: string): boolean {
  const lowerName = filename.toLowerCase();

  return allowedExtensions.some((extension) =>
    lowerName.endsWith(extension),
  );
}

router.post("/tim/imports/:id/concepts", async (req, res) => {
  try {
    console.log("TIM CONCEPTS POST RECEIVED");
    const batchId = Number(req.params.id);
    const concepts = req.body?.concepts;
console.log("Received concepts:", Array.isArray(concepts) ? concepts.length : "not an array");
    if (!Number.isInteger(batchId) || batchId < 1) {
      res.status(400).json({ error: "Invalid import batch ID." });
      return;
    }

    if (!Array.isArray(concepts) || concepts.length === 0) {
      res.status(400).json({ error: "No concepts supplied." });
      return;
    }

    const [batch] = await db
      .select({ id: timImportBatches.id })
      .from(timImportBatches)
      .where(eq(timImportBatches.id, batchId))
      .limit(1);

    if (!batch) {
      res.status(404).json({ error: "Import batch not found." });
      return;
    }

    const values = concepts.map((concept: any) => {
      if (
        typeof concept.conceptId !== "string" ||
        !concept.conceptId.trim() ||
        typeof concept.domain !== "string"
      ) {
        throw new Error("A concept has an invalid ID or domain.");
      }

      return {
        conceptId: concept.conceptId.trim(),
        domain: concept.domain,
        enTerm: concept.en || null,
        frTerm: concept.fr || null,
        arTerm: concept.ar || null,
        definition: concept.definition || null,
        sourceReferences: Array.isArray(concept.sourceReferences)
          ? concept.sourceReferences
          : [],
        terminologyStatus: "Unverified",
        verificationStatus: "Unverified",
        approvalStatus: "Pending",
        qaNotes: concept.qaNotes || null,
        importBatchId: batchId,
      };
    });

    // Insert in chunks: Postgres allows at most 65,535 bind parameters per
    // statement, so one giant insert fails for large termbases.
    let insertedCount = 0;
    await db.transaction(async (tx) => {
      for (let i = 0; i < values.length; i += 500) {
        const rows = await tx
          .insert(timConcepts)
          .values(values.slice(i, i + 500))
          .onConflictDoNothing()
          .returning({ id: timConcepts.id });
        insertedCount += rows.length;
      }
    });
    const inserted = { length: insertedCount };

    res.status(201).json({
      success: true,
      importBatchId: batchId,
      received: values.length,
      inserted: inserted.length,
      skipped: values.length - inserted.length,
    });
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error
        ? error.message
        : "Failed to save concepts.",
    });
  }
});
// All saved concepts, so the workspace can reload them after a page refresh.
router.get("/tim/concepts", async (_req, res) => {
  try {
    const concepts = await db
      .select()
      .from(timConcepts)
      .orderBy(asc(timConcepts.id));

    res.json({ success: true, total: concepts.length, concepts });
  } catch {
    res.status(500).json({ error: "Failed to retrieve saved concepts." });
  }
});

router.get("/tim/imports/:id/concepts", async (req, res) => {
  try {
    const batchId = Number(req.params.id);

    const concepts = await db
      .select()
      .from(timConcepts)
      .where(eq(timConcepts.importBatchId, batchId));

    res.json({
      success: true,
      importBatchId: batchId,
      total: concepts.length,
      concepts,
    });
  } catch (error) {
    res.status(500).json({
      error: "Failed to retrieve imported concepts.",
    });
  }
});
// Temporary diagnostic: inspect existing concept IDs and batch links.
router.get("/tim/debug/concept-ids", async (_req, res) => {
  try {
    const records = await db
      .select({
        conceptId: timConcepts.conceptId,
        importBatchId: timConcepts.importBatchId,
      })
      .from(timConcepts);

    res.json({
      success: true,
      total: records.length,
      records,
    });
  } catch (error) {
    res.status(500).json({
      error: "Failed to inspect concept records.",
    });
  }
});
// API health check
router.get("/tim/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "TIM API",
  });
});

// Retrieve import history without returning the large original files.
router.get("/tim/imports", async (_req, res) => {
  try {
    const batches = await db
      .select({
        id: timImportBatches.id,
        originalFilename: timImportBatches.originalFilename,
        mimeType: timImportBatches.mimeType,
        fileSize: timImportBatches.fileSize,
        worksheetNames: timImportBatches.worksheetNames,
        totalRows: timImportBatches.totalRows,
        uploadedAt: timImportBatches.uploadedAt,
        status: timImportBatches.status,
        releaseVersion: timImportBatches.releaseVersion,
        releaseStatus: timImportBatches.releaseStatus,
        validationReport: timImportBatches.validationReport,
        historicalDecisions: timImportBatches.historicalDecisions,
      })
      .from(timImportBatches);

    res.json({
      total: batches.length,
      imports: batches,
    });
  } catch {
    res.status(500).json({
      error: "Failed to retrieve import batches",
    });
  }
});

// Save the original file and its complete release package.

router.get("/tim/imports/:id/verify", async (req, res) => {
  try {
    const batchId = Number(req.params.id);

    if (!Number.isInteger(batchId) || batchId < 1) {
      res.status(400).json({ error: "Invalid import batch ID." });
      return;
    }

    const [batch] = await db
      .select({
        id: timImportBatches.id,
        originalFilename: timImportBatches.originalFilename,
        originalFile: timImportBatches.originalFile,
        worksheetNames: timImportBatches.worksheetNames,
      })
      .from(timImportBatches)
      .where(eq(timImportBatches.id, batchId))
      .limit(1);

    if (!batch) {
      res.status(404).json({ error: "Import batch not found." });
      return;
    }

    const rows = await db
      .select({
        worksheetName: timImportSourceRows.worksheetName,
        rowNumber: timImportSourceRows.rowNumber,
      })
      .from(timImportSourceRows)
      .where(eq(timImportSourceRows.importBatchId, batchId));

    const worksheetCounts = (batch.worksheetNames || []).map(name => ({
      worksheet: name,
      storedRows: rows.filter(row => row.worksheetName === name).length,
    }));

    res.json({
      success: true,
      importBatchId: batch.id,
      filename: batch.originalFilename,
      originalFilePresent: Boolean(batch.originalFile),
      originalFileBase64Length: batch.originalFile?.length || 0,
      storedSourceRows: rows.length,
      worksheetCounts,
    });
  } catch {
    res.status(500).json({
      error: "Failed to verify saved import.",
    });
  }
});

router.post(
  "/tim/imports",
  upload.single("file"),
  async (req, res) => {
    try {
      const file = req.file;

      if (!file) {
        res.status(400).json({
          error: "No file was uploaded. Use the file field.",
        });
        return;
      }

      if (!isAllowedFile(file.originalname)) {
        res.status(400).json({
          error: "Only .xlsx and .csv files are supported.",
        });
        return;
      }

      if (typeof req.body.release !== "string") {
        res.status(400).json({
          error: "The TIM release package is missing.",
        });
        return;
      }

      let release: any;

      try {
        release = JSON.parse(req.body.release);
      } catch {
        res.status(400).json({
          error: "The TIM release package contains invalid JSON.",
        });
        return;
      }

      const workbook = release?.workbook;
      const sheets = workbook?.sheets;

      if (
        !Array.isArray(sheets) ||
        !Array.isArray(release?.historicalDecisions) ||
        !release?.validation
      ) {
        res.status(400).json({
          error: "The TIM release package has an invalid structure.",
        });
        return;
      }

      const worksheetNames = sheets.map((sheet: any) => {
        if (
          typeof sheet.sheetName !== "string" ||
          !Array.isArray(sheet.originalRows) ||
          !Array.isArray(sheet.originalHeaders)
        ) {
          throw new Error("Invalid worksheet structure.");
        }

        return sheet.sheetName;
      });

      const totalRows = sheets.reduce(
        (total: number, sheet: any) =>
          total + Number(sheet.rowCount || 0),
        0,
      );

      const originalFile = file.buffer.toString("base64");

      const savedBatch = await db.transaction(async (tx) => {
        const [batch] = await tx
          .insert(timImportBatches)
          .values({
            originalFilename: file.originalname,
            mimeType: file.mimetype || null,
            fileSize: file.size,
            originalFile,
            worksheetNames,
            totalRows,
            status: "uploaded",
            releaseVersion: String(
              release.releaseVersion || "Unassigned",
            ),
            releaseStatus: String(
              release.releaseStatus || "Unknown",
            ),
            validationReport: release.validation,
            historicalDecisions: release.historicalDecisions,
          })
          .returning({
            id: timImportBatches.id,
          });

        for (const sheet of sheets) {
          const sourceRows = sheet.originalRows.map(
            (row: unknown[], index: number) => ({
              importBatchId: batch.id,
              worksheetName: sheet.sheetName,
              rowNumber: index + 1,
              originalValues: {
                kind: index === 0 ? "header" : "data",
                headers: sheet.originalHeaders,
                values: row,
              },
            }),
          );

          // Insert in batches to avoid oversized database queries.
          for (let i = 0; i < sourceRows.length; i += 500) {
            await tx
              .insert(timImportSourceRows)
              .values(sourceRows.slice(i, i + 500));
          }
        }

        return batch;
      });

      res.status(201).json({
        success: true,
        message: "TIM source file and worksheet data saved.",
        importBatchId: savedBatch.id,
        filename: file.originalname,
        worksheets: worksheetNames.length,
        totalRows,
      });
    } catch (error) {
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : "Failed to save TIM import.",
      });
    }
  },
);

export default router;
