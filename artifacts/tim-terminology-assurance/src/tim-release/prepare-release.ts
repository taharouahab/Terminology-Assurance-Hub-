import { readTIMReleaseWorkbook } from './workbook-reader';
import { validateTIMReleaseWorkbook } from './validator';
import { createTIMImportReport } from './import-report';

import type { TIMReleasePackage } from './types';

export async function prepareTIMRelease(
  file: File
): Promise<{
  release: TIMReleasePackage;
  report: string;
}> {
  // Step 1: Read and preserve every worksheet.
  const workbook = await readTIMReleaseWorkbook(file);

  // Step 2: Validate workbook structure.
  const validation = validateTIMReleaseWorkbook(workbook);

  // Step 3: Generate an import report.
  const report = createTIMImportReport(
    workbook,
    validation
  );

  // Step 4: Prepare the release package.
  const release: TIMReleasePackage = {
    workbook,
    validation,
    historicalDecisions: [],
    releaseVersion: 'Unassigned',
    releaseStatus: validation.valid
      ? 'Prepared for review'
      : 'Blocked by validation errors',
  };

  return {
    release,
    report,
  };
}