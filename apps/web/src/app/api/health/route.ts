import type { HealthResponse } from '@/shared/types/api';

export const GET = async () => {
  const body: HealthResponse = { status: 'ok', timestamp: new Date().toISOString() };
  return Response.json(body);
};
