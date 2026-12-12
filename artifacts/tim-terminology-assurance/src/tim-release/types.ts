/**
 * TIM Terminology Assurance
 * TIM Release Import Engine v1.0
 *
 * Purpose:
 * Preserve original Excel workbook structure,
 * source values, evidence and historical decisions.
 */

// Supported Excel cell values
export type ExcelCellValue =
  | string
  | number
  | boolean
  | Date
  | null;

// One original worksheet
export type TIMReleaseSheet = {
  sheetName: string;
  sheetIndex: number;
  originalHeaders: ExcelCellValue[];
  originalRows: ExcelCellValue[][];
  rowCount: number;
};

// Original workbook information
export type TIMReleaseWorkbook = {
  fileName: string;
  importedAt: string;
  sheetCount: number;
  sheets: TIMReleaseSheet[];
};

// Validation severity
export type TIMValidationSeverity =
  | 'error'
  | 'warning'
  | 'information';

// Validation finding
export type TIMValidationIssue = {
  severity: TIMValidationSeverity;
  sheetName: string;
  rowNumber?: number;
  columnName?: string;
  message: string;
};

// Import validation report
export type TIMReleaseValidationReport = {
  valid: boolean;
  totalSheets: number;
  totalRows: number;
  errors: number;
  warnings: number;
  information: number;
  issues: TIMValidationIssue[];
};

// Historical source decisions
export type TIMHistoricalDecision = {
  sourceStatus: string;
  sourceApproval: string;
  sourceEvidence: string;
  sourceSheet: string;
  sourceRow: number;
};

// Complete TIM release package
export type TIMReleasePackage = {
  workbook: TIMReleaseWorkbook;

  // Original worksheet data is always preserved.
  validation: TIMReleaseValidationReport;

  // Historical decisions are kept separate
  // from current workspace reviewer decisions.
  historicalDecisions: TIMHistoricalDecision[];

  // Release identification
  releaseVersion: string;
  releaseStatus: string;
};