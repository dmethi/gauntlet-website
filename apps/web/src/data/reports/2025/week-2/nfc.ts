import reportDataJson from '../../../../../data/report-week2.json';
import type { LeagueData, WeeklyReportData } from './types';

type RawWeeklyReportData = Omit<WeeklyReportData, 'upcomingMatchups'> & {
  upcoming: WeeklyReportData['upcomingMatchups'];
};

const reportData = reportDataJson as RawWeeklyReportData;

const nfcLeagueData: LeagueData | undefined = reportData.leagues[1];
if (!nfcLeagueData) {
  throw new Error('Week 2 report data must contain the NFC league');
}

export const nfcData = nfcLeagueData;

export default nfcData;
