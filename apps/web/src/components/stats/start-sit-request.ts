import type { StartSitData } from '@/features/start-sit/types';

export interface FetchOutcome {
  data: StartSitData | null;
  error: string | null;
}

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;

const isStartSitData = (value: unknown): value is StartSitData =>
  isObject(value) &&
  'managerEfficiencies' in value &&
  Array.isArray(value.managerEfficiencies) &&
  'worstDecisions' in value &&
  Array.isArray(value.worstDecisions) &&
  'bestRiskyDecisions' in value &&
  Array.isArray(value.bestRiskyDecisions) &&
  'leagueStats' in value &&
  isObject(value.leagueStats);

/** The refresh endpoint wraps the payload in `{ data }`; the GET endpoint does not. */
const unwrapStartSitData = (body: unknown): StartSitData | null => {
  if (isObject(body) && 'data' in body && isStartSitData(body.data)) return body.data;
  return isStartSitData(body) ? body : null;
};

const readErrorDetails = async (response: Response): Promise<string | undefined> => {
  const body: unknown = await response.json().catch(() => null);
  return isObject(body) && 'details' in body && typeof body.details === 'string' && body.details
    ? body.details
    : undefined;
};

export const requestStartSitData = async (
  url: string,
  init: RequestInit,
  failureLabel: string,
): Promise<FetchOutcome> => {
  try {
    const response = await fetch(url, init);

    if (!response.ok) {
      const details = await readErrorDetails(response);
      throw new Error(details || `HTTP ${response.status}: ${response.statusText}`);
    }

    const data = unwrapStartSitData(await response.json());
    if (!data) {
      throw new Error('Unexpected start/sit response');
    }
    return { data, error: null };
  } catch (error_) {
    console.error(failureLabel, error_);
    return { data: null, error: error_ instanceof Error ? error_.message : 'Unknown error occurred' };
  }
};
