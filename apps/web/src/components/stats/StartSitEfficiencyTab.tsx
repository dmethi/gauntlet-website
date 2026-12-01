'use client';

import { useEffect, useState } from 'react';
import { StartSitEfficiency } from '@/features/start-sit/components/StartSitEfficiency';
import { Card, CardContent } from '@/components/ui/card';
import { WarRoomLoader } from '@gauntlet/ui';
import { GauntletLogo } from '@/components/gauntlet-logo';
import type { StartSitData } from '@/features/start-sit/types';
import { requestStartSitData } from './start-sit-request';
import type { FetchOutcome } from './start-sit-request';

const ErrorMessage = ({ error, onRetry }: { error: string; onRetry: () => void }) => (
  <Card className="max-w-2xl mx-auto mt-8">
    <CardContent className="pt-6 text-center">
      <div className="text-destructive mb-4">
        <h3 className="text-lg font-semibold">Analysis Failed</h3>
        <p className="text-sm mt-2">{error}</p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="bg-primary text-primary-foreground px-4 py-2 rounded hover:bg-primary/90 transition-colors"
      >
        Retry Analysis
      </button>
    </CardContent>
  </Card>
);

const LoadingContent = () => (
  <div className="space-y-6">
    <WarRoomLoader show logo={<GauntletLogo size="lg" />} />
    <Card className="max-w-md mx-auto text-xs text-muted-foreground">
      <CardContent className="pt-6">
        <strong>What we&apos;re analyzing:</strong>
        <br />• Your start/sit decisions across all positions
        <br />• Available alternatives (bench + waiver wire)
        <br />• Position-weighted skill assessment
        <br />• Points gained/lost vs league median
      </CardContent>
    </Card>
  </div>
);

export default function StartSitEfficiencyTab({
  prefetchedData,
  season,
}: {
  prefetchedData?: StartSitData | null;
  /** Non-default season (e.g. "2025" in the dev-only stats preview) to scope the analysis to. */
  season?: string;
}) {
  const fetchUrl = season ? `/api/start-sit-efficiency?season=${season}` : '/api/start-sit-efficiency';

  // Latest outcome of a request, tagged with the URL it answered so a season
  // change reads as "loading" without resetting state inside an effect.
  const [outcome, setOutcome] = useState<(FetchOutcome & { url: string }) | null>(null);
  // True while a user-triggered retry/refresh is in flight.
  const [busy, setBusy] = useState(false);

  const current = outcome?.url === fetchUrl ? outcome : null;
  const data = current?.data ?? prefetchedData ?? null;
  const error = current?.error ?? null;
  const loading = busy || (!prefetchedData && current === null);

  const fetchData = async () => {
    setBusy(true);
    setOutcome(null);
    const result = await requestStartSitData(
      fetchUrl,
      { method: 'GET', headers: { 'Cache-Control': 'no-cache' } },
      'Failed to fetch start/sit data:',
    );
    setOutcome({ ...result, url: fetchUrl });
    setBusy(false);
  };

  // Force refresh data (for manual refresh button)
  const forceRefresh = async () => {
    setBusy(true);
    setOutcome(null);
    const result = await requestStartSitData(
      fetchUrl,
      { method: 'POST' }, // POST forces fresh analysis
      'Failed to refresh start/sit data:',
    );
    setOutcome({ ...result, url: fetchUrl });
    setBusy(false);
  };

  useEffect(() => {
    // Only fetch if we don't have prefetched data
    if (prefetchedData) return;

    let cancelled = false;
    void requestStartSitData(
      fetchUrl,
      { method: 'GET', headers: { 'Cache-Control': 'no-cache' } },
      'Failed to fetch start/sit data:',
    ).then((result) => {
      if (!cancelled) setOutcome({ ...result, url: fetchUrl });
    });

    return () => {
      cancelled = true;
    };
  }, [prefetchedData, fetchUrl]);

  if (loading) {
    return <LoadingContent />;
  }

  if (error) {
    return <ErrorMessage error={error} onRetry={() => void fetchData()} />;
  }

  if (!data) {
    return (
      <div className="text-center">
        <h2 className="text-xl font-semibold text-foreground">No Data Available</h2>
        <p className="text-muted-foreground mt-2">Unable to load start/sit efficiency data</p>
        <button
          type="button"
          onClick={() => void fetchData()}
          className="mt-4 bg-primary text-primary-foreground px-4 py-2 rounded hover:bg-primary/90 transition-colors"
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold">Start/Sit Efficiency Analysis</h3>
          <p className="text-sm text-muted-foreground mt-1">
            Skill-weighted decision making analysis across {data.leagueStats.totalDecisions} decisions
            {data.timestamp && (
              <span className="text-xs text-muted-foreground/70 ml-2">
                • Updated {new Date(data.timestamp).toLocaleString()}
              </span>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void forceRefresh()}
          className="bg-primary text-primary-foreground px-3 py-1 rounded-lg text-sm hover:bg-primary/90 transition-colors"
          disabled={loading}
        >
          {loading ? '⟳' : '↻'} Refresh
        </button>
      </div>

      <StartSitEfficiency data={data} />
    </div>
  );
}
