import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  jsonb,
  uniqueIndex,
} from "drizzle-orm/pg-core";
// Stores the original uploaded Excel or CSV file and its provenance.
export const timImportBatches = pgTable("tim_import_batches", {
  id: serial("id").primaryKey(),
  originalFilename: text("original_filename").notNull(),
  mimeType: text("mime_type"),
  fileSize: integer("file_size").notNull(),
  originalFile: text("original_file").notNull(),
  worksheetNames: jsonb("worksheet_names").$type<string[]>().notNull(),
  totalRows: integer("total_rows").notNull().default(0),
  uploadedAt: timestamp("uploaded_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  status: text("status").notNull().default("uploaded"),
  releaseVersion: text("release_version"),
releaseStatus: text("release_status"),
validationReport: jsonb("validation_report")
  .$type<Record<string, unknown>>(),
historicalDecisions: jsonb("historical_decisions")
  .$type<unknown[]>()
  .notNull()
  .default([]),
});

// Stores original worksheet rows without losing their source values.
export const timImportSourceRows = pgTable(
  "tim_import_source_rows",
  {
    id: serial("id").primaryKey(),
    importBatchId: integer("import_batch_id")
      .notNull()
      .references(() => timImportBatches.id, { onDelete: "cascade" }),
    worksheetName: text("worksheet_name").notNull(),
    rowNumber: integer("row_number").notNull(),
    originalValues: jsonb("original_values")
      .$type<Record<string, unknown>>()
      .notNull(),
  },
  (table) => [
    uniqueIndex("tim_import_source_rows_unique").on(
      table.importBatchId,
      table.worksheetName,
      table.rowNumber,
    ),
  ],
);

// Stores normalized TIM terminology concepts.
export const timConcepts = pgTable("tim_concepts", {
  id: serial("id").primaryKey(),
  conceptId: text("concept_id").notNull().unique(),
  domain: text("domain").notNull(),
  enTerm: text("en_term"),
  frTerm: text("fr_term"),
  arTerm: text("ar_term"),
  definition: text("definition"),
  context: text("context"),
  sourceReferences: jsonb("source_references")
    .$type<string[]>()
    .notNull()
    .default([]),
  terminologyStatus: text("terminology_status")
    .notNull()
    .default("Unverified"),
  verificationStatus: text("verification_status")
    .notNull()
    .default("Unverified"),
  approvalStatus: text("approval_status")
    .notNull()
    .default("Pending"),
  qaNotes: text("qa_notes"),
  importBatchId: integer("import_batch_id")
    .references(() => timImportBatches.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});


// Stores human reviewer actions (verification, approval, audit trail) per concept.
export const timConceptReviews = pgTable("tim_concept_reviews", {
  conceptId: text("concept_id").primaryKey(),
  pairs: jsonb("pairs").$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
