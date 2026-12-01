import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseStoredReport } from '../schemas';
import { getAvailableReports, loadRecapReport } from './report-loader';

// Reads the committed report files under apps/web/data (vitest runs with cwd = apps/web).
const STORED_WEEKS = [5, 6, 7, 9];
const LEGACY_WEEKS = [2, 3, 4];

describe('loadRecapReport', () => {
  it.each(STORED_WEEKS)('parses the committed 2025 week %i report', async (week) => {
    const report = await loadRecapReport(2025, week);
    expect(report?.metadata.week).toBe(week);
    expect(report?.sections.matchupNarratives.length).toBeGreaterThan(0);
    expect(report?.standingsData?.length).toBe(2);
    expect(report?.sections.hallOfFame.records?.length).toBeGreaterThan(0);
  });

  it.each(LEGACY_WEEKS)('transforms the committed legacy week %i report', async (week) => {
    const report = await loadRecapReport(2025, week);
    expect(report?.metadata.version).toBe('1.0-legacy');
    expect(report?.sections.matchupNarratives.length).toBeGreaterThan(0);
  });

  it('returns null for a week with no report', async () => {
    expect(await loadRecapReport(2025, 42)).toBeNull();
  });
});

describe('parseStoredReport', () => {
  it('rejects a report whose sections have the wrong shape', async () => {
    const raw: unknown = JSON.parse(
      await readFile(path.join(process.cwd(), 'data/reports/recap/2025/week-5.json'), 'utf8'),
    );
    expect(() => parseStoredReport(raw)).not.toThrow();
    expect(() => parseStoredReport({ ...Object(raw), sections: { leagueOverview: { narrative: 1 } } })).toThrow();
  });
});

describe('getAvailableReports', () => {
  it('lists every committed stored report', async () => {
    const reports = await getAvailableReports();
    const weeks2025 = reports.filter((r) => r.season === 2025).map((r) => r.week);
    for (const week of [...STORED_WEEKS, ...LEGACY_WEEKS]) expect(weeks2025).toContain(week);
  });
});
