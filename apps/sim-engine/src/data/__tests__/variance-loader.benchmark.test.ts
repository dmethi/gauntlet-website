import { describe, it, expect } from 'vitest';
import { getDataInfo, getPositionDistribution, getPlayerOutcomes, prewarmVarianceData } from '../variance-loader';

// Behavioral checks for warmup. Wall-clock bounds are intentionally not asserted:
// they measure how busy the host is rather than whether the loader is correct.
describe('variance-loader warmup', () => {
  it('should mark the loader initialized after prewarming', async () => {
    await prewarmVarianceData();

    expect(getDataInfo().initialized).toBe(true);
  });

  it('should serve position distributions after warmup', async () => {
    await prewarmVarianceData();

    const result = await getPositionDistribution('QB');

    expect(result.outcomes.length).toBeGreaterThan(0);
  });

  it('should serve player outcomes after warmup', async () => {
    await prewarmVarianceData();

    const result = await getPlayerOutcomes('4866'); // Patrick Mahomes

    expect(result.outcomes.length).toBeGreaterThan(0);
  });

  it('should use <60MB memory after initialization', async () => {
    const memBefore = process.memoryUsage().heapUsed / 1024 / 1024;
    await prewarmVarianceData();
    const memAfter = process.memoryUsage().heapUsed / 1024 / 1024;

    // Memory delta should be reasonable (60MB limit accounts for test overhead)
    expect(memAfter - memBefore).toBeLessThan(60);
  });

  it('should resolve concurrent lookups', async () => {
    await prewarmVarianceData();

    const results = await Promise.all([
      getPositionDistribution('QB'),
      getPositionDistribution('RB'),
      getPositionDistribution('WR'),
      getPlayerOutcomes('4866'),
      getPlayerOutcomes('7564'),
    ]);

    expect(results).toHaveLength(5);
    expect(results.slice(0, 3).every((r) => r.outcomes.length > 0)).toBe(true);
  });
});
