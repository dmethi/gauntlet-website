import { describe, expect, it } from 'vitest';
import artifact from '../../../data/reports/opening-2026/draft-report.json';
import { draftReportSchema } from './draft-report-schema';

describe('draftReportSchema', () => {
  it('parses the committed 2026 draft report artifact', () => {
    const result = draftReportSchema.safeParse(artifact);
    expect(result.error).toBeUndefined();
    expect(result.data?.teamGrades.length).toBeGreaterThan(0);
  });

  it('rejects a report for another season', () => {
    const result = draftReportSchema.safeParse({ ...artifact, metadata: { ...artifact.metadata, season: 2025 } });
    expect(result.success).toBe(false);
  });
});
