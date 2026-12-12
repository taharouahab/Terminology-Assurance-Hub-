import type {
  TIMReleaseWorkbook,
  TIMReleaseValidationReport,
} from './types';

export function createTIMImportReport(
  workbook: TIMReleaseWorkbook,
  validation: TIMReleaseValidationReport
): string {
  const sheetDetails = workbook.sheets.map(sheet =>
    `- ${sheet.sheetName}: ${sheet.rowCount} data rows`
  );

  const issueDetails = validation.issues.map(issue => {
    const location = issue.rowNumber
      ? ` (row ${issue.rowNumber})`
      : '';

    return `- [${issue.severity.toUpperCase()}] ${issue.sheetName}${location}: ${issue.message}`;
  });

  return [
    'TIM RELEASE IMPORT REPORT',
    '=========================',
    `File: ${workbook.fileName}`,
    `Imported at: ${workbook.importedAt}`,
    `Worksheets: ${validation.totalSheets}`,
    `Total data rows: ${validation.totalRows}`,
    '',
    'WORKSHEET DETAILS',
    ...sheetDetails,
    '',
    'VALIDATION SUMMARY',
    `Errors: ${validation.errors}`,
    `Warnings: ${validation.warnings}`,
    `Information: ${validation.information}`,
    `Structurally valid: ${validation.valid ? 'Yes' : 'No'}`,
    '',
    'VALIDATION FINDINGS',
    ...(issueDetails.length > 0
      ? issueDetails
      : ['No structural issues detected.']),
    '',
    'SOURCE PRESERVATION',
    'Original worksheet names, headers and cell values are retained.',
    'No terminology records have been merged or modified.',
  ].join('\n');
}