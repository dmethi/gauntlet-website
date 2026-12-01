/**
 * Runtime guards for untyped JSON.
 */

export const isRecord = (value: unknown): value is object =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
