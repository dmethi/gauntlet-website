import reportDataJson from '../../../../../data/report-week2.json';
import type { LeagueData, WeeklyReportData } from './types';

type RawWeeklyReportData = Omit<WeeklyReportData, 'upcomingMatchups'> & {
  upcoming: WeeklyReportData['upcomingMatchups'];
};

const reportData = reportDataJson as RawWeeklyReportData;

const [afcData, nfcData]: (LeagueData | undefined)[] = reportData.leagues;
if (!afcData || !nfcData) {
  throw new Error('Week 2 report data must contain both the AFC and NFC leagues');
}

const { season, week, lastUpdated, dataSource, powerRankings, standings, upcoming: upcomingMatchups } = reportData;

export default {
  season,
  week,
  lastUpdated,
  dataSource,
  leagues: [afcData, nfcData],
  powerRankings,
  standings,
  upcomingMatchups,
} satisfies WeeklyReportData;

export { afcData, nfcData, season, week, lastUpdated, dataSource, powerRankings, standings, upcomingMatchups };

export type { WeeklyReportData } from './types';
