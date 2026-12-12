import type {
  TIMReleaseWorkbook,
  TIMReleaseValidationReport,
  TIMValidationIssue,
} from './types';

export function validateTIMReleaseWorkbook(
  workbook: TIMReleaseWorkbook
): TIMReleaseValidationReport {
  const issues: TIMValidationIssue[] = [];

  const addIssue = (
    severity: TIMValidationIssue['severity'],
    sheetName: string,
    message: string,
    rowNumber?: number,
    columnName?: string
  ) => {
    issues.push({
      severity,
      sheetName,
      message,
      rowNumber,
      columnName,
    });
  };

  if (workbook.sheetCount === 0) {
    addIssue('error', 'Workbook', 'The workbook contains no worksheets.');
  }

  const allConceptIds = new Map<string, string>();

  workbook.sheets.forEach(sheet => {
    const headers = sheet.originalHeaders.map(value =>
      String(value ?? '').trim()
    );

    if (!sheet.sheetName.trim()) {
      addIssue('error', 'Unknown', 'Worksheet has no name.');
    }

    if (sheet.originalRows.length === 0) {
      addIssue('warning', sheet.sheetName, 'Worksheet is empty.');
      return;
    }

    const nonEmptyHeaders = headers.filter(Boolean);

    if (nonEmptyHeaders.length === 0) {
      addIssue('warning', sheet.sheetName, 'Worksheet has no headers.');
      return;
    }

    const seenHeaders = new Set<string>();

    headers.forEach((header, index) => {
      if (!header) return;

      const normalized = header.toLowerCase();

      if (seenHeaders.has(normalized)) {
        addIssue(
          'warning',
          sheet.sheetName,
          `Duplicate column heading: ${header}`,
          1,
          header
        );
      }

      seenHeaders.add(normalized);
    });

    const conceptIdIndex = headers.findIndex(header =>
      ['concept id', 'concept_id', 'conceptid'].includes(
        header.toLowerCase()
      )
    );

    if (conceptIdIndex >= 0) {
      sheet.originalRows.slice(1).forEach((row, index) => {
        const conceptId = String(
          row[conceptIdIndex] ?? ''
        ).trim();

        if (!conceptId) {
          addIssue(
            'warning',
            sheet.sheetName,
            'Missing concept ID.',
            index + 2,
            headers[conceptIdIndex]
          );
          return;
        }

        const existingSheet = allConceptIds.get(conceptId);

        if (existingSheet && existingSheet === sheet.sheetName) {
          addIssue(
            'warning',
            sheet.sheetName,
            `Duplicate concept ID: ${conceptId}`,
            index + 2,
            headers[conceptIdIndex]
          );
        } else if (!existingSheet) {
          allConceptIds.set(conceptId, sheet.sheetName);
        }
      });
    }
  });

  const errors = issues.filter(
    issue => issue.severity === 'error'
  ).length;

  const warnings = issues.filter(
    issue => issue.severity === 'warning'
  ).length;

  const information = issues.filter(
    issue => issue.severity === 'information'
  ).length;

  return {
    valid: errors === 0,
    totalSheets: workbook.sheetCount,
    totalRows: workbook.sheets.reduce(
      (total, sheet) => total + sheet.rowCount,
      0
    ),
    errors,
    warnings,
    information,
    issues,
  };
}