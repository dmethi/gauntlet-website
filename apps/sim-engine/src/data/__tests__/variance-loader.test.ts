import { describe, it, expect } from 'vitest';
import { getPositionDistribution, getPlayerOutcomes, getDataInfo } from '../variance-loader';

describe('getPositionDistribution', () => {
  it('should return variance for QB position', async () => {
    const result = await getPositionDistribution('QB');

    expect(result.outcomes.length).toBeGreaterThan(0);
    expect(result.sampleSize).toBeGreaterThanOrEqual(0);
  });

  it('should return variance for all standard positions', async () => {
    const positions = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];

    for (const pos of positions) {
      const result = await getPositionDistribution(pos);
      expect(result.outcomes.length).toBeGreaterThan(0);
    }
  });

  it('should fallback to defaults for unknown position', async () => {
    const result = await getPositionDistribution('UNKNOWN');

    expect(result.outcomes.length).toBeGreaterThan(0);
    expect(result.sampleSize).toBeGreaterThanOrEqual(0);
  });

  it('should return sorted outcomes', async () => {
    const result = await getPositionDistribution('QB');
    const outcomes = result.outcomes;

    for (let i = 1; i < outcomes.length; i++) {
      expect(outcomes[i]).toBeGreaterThanOrEqual(outcomes[i - 1]);
    }
  });

  it('should return a stable sample size across repeated calls', async () => {
    const first = await getPositionDistribution('QB');
    const second = await getPositionDistribution('QB');

    expect(second.sampleSize).toBe(first.sampleSize);
    expect(second.outcomes).toHaveLength(first.outcomes.length);
  });

  it('should return outcomes around 1.0 mean', async () => {
    const result = await getPositionDistribution('QB');
    const mean = result.outcomes.reduce((a, b) => a + b, 0) / result.outcomes.length;

    // Mean should be close to 1.0 (normalized outcomes)
    expect(mean).toBeGreaterThan(0.7);
    expect(mean).toBeLessThan(1.3);
  });
});

describe('getPlayerOutcomes', () => {
  it('should return outcomes for known player', async () => {
    const result = await getPlayerOutcomes('4866'); // Patrick Mahomes

    expect(result.outcomes).toBeDefined();
    expect(result.sampleSize).toBeGreaterThanOrEqual(0);
  });

  it('should return empty for unknown player', async () => {
    const result = await getPlayerOutcomes('UNKNOWN_PLAYER_ID');

    expect(result.outcomes.length).toBe(0);
    expect(result.sampleSize).toBe(0);
  });

  it('should normalize outcomes around 1.0', async () => {
    const result = await getPlayerOutcomes('4866');

    // Patrick Mahomes has 16 projection errors in the bundled data
    expect(result.outcomes.length).toBeGreaterThan(0);

    const sorted = [...result.outcomes].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];

    // Median should be close to 1.0 after normalization
    expect(median).toBeGreaterThan(0.8);
    expect(median).toBeLessThan(1.2);
  });

  it('should cache results', async () => {
    const first = await getPlayerOutcomes('4866');
    const second = await getPlayerOutcomes('4866');

    // The cached record is returned as-is
    expect(second).toBe(first);
  });

  it('should return sorted outcomes', async () => {
    const result = await getPlayerOutcomes('4866');

    expect(result.outcomes.length).toBeGreaterThan(0);
    expect(result.outcomes).toEqual([...result.outcomes].sort((a, b) => a - b));
  });
});

describe('getDataInfo', () => {
  it('should return data export metadata', () => {
    const info = getDataInfo();

    expect(info.exportedAt).toBeDefined();
    expect(info.positionVarianceCount).toBeGreaterThanOrEqual(0);
    expect(info.playerVarianceCount).toBeGreaterThanOrEqual(0);
    expect(info.projectionErrorCount).toBeGreaterThanOrEqual(0);
  });

  it('should have reasonable data counts', () => {
    const info = getDataInfo();

    // Should have at least some variance data
    expect(info.positionVarianceCount).toBeGreaterThan(0);
  });
});
