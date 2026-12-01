/**
 * Recharts types a tooltip's payload as `any`. Each entry's `payload` is the
 * chart data row itself, so look the row up in the data instead of casting.
 */
export const findTooltipRow = <Row>(rows: readonly Row[], payload: unknown): Row | undefined => {
  if (!Array.isArray(payload)) return undefined;
  const entry: unknown = payload[0];
  if (typeof entry !== 'object' || entry === null || !('payload' in entry)) return undefined;
  return rows.find((row) => row === entry.payload);
};
