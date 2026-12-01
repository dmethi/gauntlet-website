'use client';

import { useEffect, useState } from 'react';
import { StartSitEfficiency } from '@/features/start-sit/components/StartSitEfficiency';
import { Card, CardContent } from '@/components/ui/card';
import { GauntletLogo } from '@/components/gauntlet-logo';
import { PageHeaderHero, WarRoomLoader } from '@gauntlet/ui';
import { requestStartSitData } from '@/components/stats/start-sit-request';
import type { FetchOutcome } from '@/components/stats/start-sit-request';

const ErrorMessage = ({ error, onRetry }: { error: string; onRetry: () => void }) => (
  <Card mobileFlat className="max-w-2xl mx-auto mt-8">
    <CardContent className="pt-6 text-center">
      <div className="text-destructive mb-4">
        <h3 className="text-lg font-semibold">Analysis Failed</h3>
        <p className="text-sm mt-2">{error}</p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="bg-primary text-primary-foreground px-4 py-2 rounded hover:opacity-90 transition-opacity"
      >
        Retry Analysis
      </button>
    </CardContent>
  </Card>
);

const LoadingScreen = () => (
  <div className="max-w-7xl mx-auto">
    <PageHeaderHero title="Start/Sit Efficiency" crestSrc="/gauntlet_logo.svg" />
    <WarRoomLoader show logo={<GauntletLogo size="lg" />} />

    <div className="mx-auto max-w-md space-y-6 py-5 text-center md:px-6 md:py-8">
      <Card mobileFlat>
        <CardContent className="pt-6 space-y-4 text-sm text-muted-foreground">
          <p>Analyzing start/sit decisions...</p>
          <div className="text-xs bg-muted/40 p-3 rounded text-left">
            <strong className="text-foreground">What we&apos;re analyzing:</strong>
            <br />• Your start/sit decisions across all positions
            <br />• Available alternatives (bench + waiver wire)
            <br />• Position-weighted skill assessment
            <br />• Points gained/lost vs league median
          </div>
        </CardContent>
      </Card>

      <p className="text-sm text-muted-foreground">This usually takes 15-30 seconds...</p>
    </div>
  </div>
);

export default function StartSitPage() {
  const [outcome, setOutcome] = useState<FetchOutcome | null>(null);
  // True while a user-triggered retry/refresh is in flight.
  const [busy, setBusy] = useState(false);

  const data = outcome?.data ?? null;
  const error = outcome?.error ?? null;
  const loading = busy || outcome === null;

  const fetchData = async () => {
    setBusy(true);
    setOutcome(null);
    setOutcome(
      await requestStartSitData(
        '/api/start-sit-efficiency',
        { method: 'GET', headers: { 'Cache-Control': 'no-cache' } },
        'Failed to fetch start/sit data:',
      ),
    );
    setBusy(false);
  };

  // Force refresh data (for manual refresh button)
  const forceRefresh = async () => {
    setBusy(true);
    setOutcome(null);
    setOutcome(
      await requestStartSitData(
        '/api/start-sit-efficiency',
        { method: 'POST' }, // POST forces fresh analysis
        'Failed to refresh start/sit data:',
      ),
    );
    setBusy(false);
  };

  useEffect(() => {
    let cancelled = false;
    void requestStartSitData(
      '/api/start-sit-efficiency',
      { method: 'GET', headers: { 'Cache-Control': 'no-cache' } },
      'Failed to fetch start/sit data:',
    ).then((result) => {
      if (!cancelled) setOutcome(result);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return <LoadingScreen />;
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <ErrorMessage error={error} onRetry={() => void fetchData()} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold">No Data Available</h2>
          <p className="text-muted-foreground mt-2">Unable to load start/sit efficiency data</p>
          <button
            type="button"
            onClick={() => void fetchData()}
            className="mt-4 bg-primary text-primary-foreground px-4 py-2 rounded hover:opacity-90 transition-opacity"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-screen max-w-7xl">
      <PageHeaderHero
        title="Start/Sit Efficiency"
        crestSrc="/gauntlet_logo.svg"
        actions={
          <button
            type="button"
            onClick={() => void forceRefresh()}
            className="min-h-11 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
            disabled={loading}
          >
            {loading ? '⟳' : '↻'} Refresh
          </button>
        }
      />
      <StartSitEfficiency data={data} />
    </div>
  );
}
