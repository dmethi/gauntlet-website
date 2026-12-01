import { describe, expect, it } from 'vitest';
import artifact from '../../../../../data/reports/opening-2026/week-1-preview.json';
import { weeklyPreviewReportSchema } from './preview-schema';

describe('weeklyPreviewReportSchema', () => {
  it('parses the committed Week 1 preview artifact', () => {
    const report = weeklyPreviewReportSchema.parse(artifact);
    expect(report.leagues).toHaveLength(3);
  });

  it('rejects an artifact for another week', () => {
    const report = weeklyPreviewReportSchema.parse(artifact);
    const result = weeklyPreviewReportSchema.safeParse({ ...report, metadata: { ...report.metadata, week: 2 } });
    expect(result.success).toBe(false);
  });
});
