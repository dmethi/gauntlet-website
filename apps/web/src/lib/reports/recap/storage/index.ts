/**
 * File System Storage - Public API
 *
 * Exports all storage functions for saving, loading, and managing recap reports.
 */

export {
  saveReport,
  loadReport,
  loadBackup,
  reportExists,
  deleteReport,
  getWeekMetadata,
  listReports,
  listSeasons,
} from './file-system';
