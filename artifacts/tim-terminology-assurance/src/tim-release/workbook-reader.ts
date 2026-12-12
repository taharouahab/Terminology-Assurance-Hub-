import readExcelFile from 'read-excel-file/browser';

import type {
  TIMReleaseWorkbook,
  TIMReleaseSheet,
  ExcelCellValue,
} from './types';

/**
 * Reads every worksheet without modifying
 * the original workbook data.
 */
export async function readTIMReleaseWorkbook(
  file: File
): Promise<TIMReleaseWorkbook> {

  const sourceSheets = await readExcelFile(file);

  const sheets: TIMReleaseSheet[] = sourceSheets.map(
    ({ sheet, data }, index) => {

      const originalRows = data.map(
        row => row.map(cell => cell ?? null)
      ) as ExcelCellValue[][];

      return {
        sheetName: sheet,
        sheetIndex: index,
        originalHeaders: originalRows[0] ?? [],
        originalRows,
        rowCount: Math.max(originalRows.length - 1, 0),
      };
    }
  );

  return {
    fileName: file.name,
    importedAt: new Date().toISOString(),
    sheetCount: sheets.length,
    sheets,
  };
}