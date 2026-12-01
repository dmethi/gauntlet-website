import { z } from 'zod';
import type { ReportListItem as RegistryReportListItem } from '@/lib/reports/dedicated-report-registry';

const reportListItemSchema = z.object({
  title: z.string(),
  href: z.string(),
  date: z.string(),
  week: z.number(),
  season: z.number(),
  tags: z.array(z.string()),
  status: z.enum(['success', 'partial', 'failed']),
  description: z.string().optional(),
}) satisfies z.ZodType<RegistryReportListItem>;
export type ReportListItem = z.output<typeof reportListItemSchema>;

/** The `/api/reports/list` success response. */
export const reportsResponseSchema = z.object({
  success: z.boolean(),
  count: z.number(),
  reports: z.array(reportListItemSchema),
});
export type ReportsResponse = z.output<typeof reportsResponseSchema>;

export const reportsForSeason = (reports: ReportListItem[], season: number) =>
  reports.filter((report) => report.season === season);
