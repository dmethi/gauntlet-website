/**
 * Runtime guards for the JSON the variance update job reads from disk and from Sleeper.
 */

import { isRecord } from '@/lib';
import type { PositionVarianceRecord, ProjectionErrorRecord } from '@gauntlet/types';

export interface SleeperStats {
  pts_half_ppr: number;
  [key: string]: number | string | null | undefined;
}

type FieldKind = 'string' | 'number';

const hasFields = (value: unknown, fields: Readonly<Record<string, FieldKind>>): boolean => {
  if (!isRecord(value)) {
    return false;
  }
  const actual = new Map(Object.entries(value).map(([key, field]) => [key, typeof field]));
  return Object.entries(fields).every(([key, kind]) => actual.get(key) === kind);
};

const isPositionVarianceRecord = (value: unknown): value is PositionVarianceRecord =>
  hasFields(value, {
    id: 'string',
    position: 'string',
    season: 'string',
    sampleSize: 'number',
    meanError: 'number',
    stdDev: 'number',
    lastUpdated: 'string',
    createdAt: 'string',
  });

const isProjectionErrorRecord = (value: unknown): value is ProjectionErrorRecord =>
  hasFields(value, {
    id: 'string',
    playerId: 'string',
    week: 'number',
    season: 'string',
    projectedPoints: 'number',
    actualPoints: 'number',
    normalizedError: 'number',
    createdAt: 'string',
  });

const readArray = <T>(source: unknown, key: string, isItem: (item: unknown) => item is T): T[] => {
  if (!isRecord(source) || !(key in source)) {
    return [];
  }
  const raw: unknown = Object.entries(source).find(([name]) => name === key)?.[1];
  if (!Array.isArray(raw)) {
    throw new TypeError(`variance data field "${key}" is not an array`);
  }
  const items: unknown[] = raw;
  const invalid = items.findIndex((item) => !isItem(item));
  if (invalid !== -1) {
    throw new TypeError(`variance data field "${key}" has an invalid record at index ${invalid}`);
  }
  return items.filter(isItem);
};

export interface ExistingVarianceData {
  positionVariance: PositionVarianceRecord[];
  projectionErrors: ProjectionErrorRecord[];
}

/**
 * Parse the parts of variance-data.json that the update job builds on
 */
export const parseExistingVarianceData = (json: string): ExistingVarianceData => {
  const parsed: unknown = JSON.parse(json);
  return {
    positionVariance: readArray(parsed, 'positionVariance', isPositionVarianceRecord),
    projectionErrors: readArray(parsed, 'projectionErrors', isProjectionErrorRecord),
  };
};

/**
 * Parse a Sleeper stats or projections response (playerId -> stats), keeping entries
 * that carry a numeric `pts_half_ppr`
 */
export const parseSleeperStatsMap = (value: unknown) => {
  if (!isRecord(value)) {
    throw new TypeError('Sleeper stats response is not an object');
  }
  const result: Record<string, SleeperStats> = {};
  for (const [playerId, entry] of Object.entries(value)) {
    const stats: unknown = entry;
    if (isRecord(stats) && 'pts_half_ppr' in stats && typeof stats.pts_half_ppr === 'number') {
      result[playerId] = { pts_half_ppr: stats.pts_half_ppr };
    }
  }
  return result;
};
