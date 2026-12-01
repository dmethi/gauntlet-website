/**
 * Waiver Analysis Hub
 *
 * Main container component for comprehensive waiver/FAAB analysis.
 * Provides tabbed interface for different analysis views.
 */

'use client';

import { memo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeftRight, DollarSign, TrendingUp, Users } from 'lucide-react';
import { WarRoomLoader } from '@gauntlet/ui';
import { GauntletLogo } from '@/components/gauntlet-logo';
import { useWaiverAnalytics } from '../hooks';
import { CrossLeagueView } from './CrossLeagueView';
import { ManagerView } from './ManagerView';
import { PlayerMovementView } from './PlayerMovementView';

const WAIVER_VIEWS = ['managers', 'cross-league', 'players'] as const;
type WaiverView = (typeof WAIVER_VIEWS)[number];
const isWaiverView = (value: string): value is WaiverView => WAIVER_VIEWS.some((view) => view === value);

/**
 * Props for WaiverAnalysisHub component
 */
export interface WaiverAnalysisHubProps {
  readonly currentWeek: number;
  readonly season: string;
}

/**
 * Waiver Analysis Hub Component
 *
 * Main entry point for waiver analysis feature.
 * Shows manager spending, cross-league comparisons, and player movement.
 *
 * @example
 * <WaiverAnalysisHub currentWeek={dataset.currentWeek} />
 */
export const WaiverAnalysisHub = memo<WaiverAnalysisHubProps>((props) => {
  const { currentWeek, season } = props;
  const { data, isLoading, isError, error } = useWaiverAnalytics(currentWeek, season);
  const [currentView, setCurrentView] = useState<WaiverView>('cross-league');

  // Loading state
  if (isLoading) {
    return <WarRoomLoader show logo={<GauntletLogo size="lg" />} />;
  }

  // Error state
  if (isError || !data) {
    return (
      <Card mobileFlat>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <DollarSign className="h-5 w-5" />
            Waiver Analysis - Error
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-6">
            <div className="text-destructive font-semibold mb-2">Failed to load waiver analysis</div>
            <p className="text-destructive/80 text-sm">
              {error?.message || 'An unknown error occurred while loading waiver data'}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Main content
  return (
    <div className="space-y-6">
      <Card mobileFlat>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="h-5 w-5" />
            Waiver & FAAB Analysis
          </CardTitle>
          <CardDescription>
            Waiver wire analysis across every {season} league, including competing bids and player movement tracking
          </CardDescription>

          {/* Quick stats summary */}
          <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-md bg-border md:grid-cols-4">
            {data.leagueTrends.map((league) => (
              <div key={league.leagueId} className="bg-background p-3">
                <div className="text-sm font-medium text-muted-foreground">{league.leagueName}</div>
                <div className="text-2xl font-bold">${league.totalFAABSpent}</div>
                <div className="text-xs text-muted-foreground">FAAB spent</div>
              </div>
            ))}
            <div className="bg-background p-3">
              <div className="text-sm font-medium text-muted-foreground">Total Waivers</div>
              <div className="text-2xl font-bold">
                {data.leagueTrends.reduce((total, league) => total + league.totalWaivers, 0)}
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <Tabs
            value={currentView}
            onValueChange={(value) => {
              if (isWaiverView(value)) setCurrentView(value);
            }}
          >
            <TabsList className="grid h-auto w-full grid-cols-3">
              <TabsTrigger value="cross-league" className="min-h-11 gap-1.5 px-2 sm:gap-2">
                <ArrowLeftRight className="h-4 w-4" />
                <span className="sm:hidden">Leagues</span>
                <span className="hidden sm:inline">League Activity</span>
              </TabsTrigger>
              <TabsTrigger value="managers" className="min-h-11 gap-1.5 px-2 sm:gap-2">
                <Users className="h-4 w-4" />
                Managers
              </TabsTrigger>
              <TabsTrigger value="players" className="min-h-11 gap-1.5 px-2 sm:gap-2">
                <TrendingUp className="h-4 w-4" />
                <span className="sm:hidden">Players</span>
                <span className="hidden sm:inline">Player Movement</span>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="cross-league" className="mt-6">
              <CrossLeagueView data={data} />
            </TabsContent>

            <TabsContent value="managers" className="mt-6">
              <ManagerView data={data} />
            </TabsContent>

            <TabsContent value="players" className="mt-6">
              <PlayerMovementView data={data} />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
});

WaiverAnalysisHub.displayName = 'WaiverAnalysisHub';
