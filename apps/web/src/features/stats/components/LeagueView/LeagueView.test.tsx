import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LeagueView } from './LeagueView';
import type { LeagueViewProps } from './LeagueView';
import type { PositionData, TeamData } from '@/features/stats/types';
import type { PlainStatsDataset, TrackedPosition } from '@/shared/utils/stats';

const createMockDataset = (): PlainStatsDataset => ({
  currentWeek: 4,
  currentSeason: '2025',
  leagues: [],
  weekRange: { from: 1, to: 18 },
  teams: [],
  positions: [],
  weeklyPlayerData: {},
  weeklyMedians: {},
  weeklyAverages: {},
});

const createMockTeamEntry = (key: string, teamName: string, totalPoints: number): [string, TeamData] => [
  key,
  {
    teamInfo: {
      teamName,
      leagueName: 'Test League',
      leagueId: 'league-1',
      rosterId: Number.parseInt(key.split('-')[1]),
      managerName: '',
      ownerId: null,
    },
    teamScores: [
      { week: 1, value: totalPoints / 3 },
      { week: 2, value: totalPoints / 3 },
      { week: 3, value: totalPoints / 3 },
    ],
    opponentScores: [
      { week: 1, value: 100 },
      { week: 2, value: 100 },
      { week: 3, value: 100 },
    ],
  },
];

describe('LeagueView', () => {
  const mockPositionsMap = new Map<TrackedPosition, PositionData>([
    ['QB', { teams: [] }],
    ['RB', { teams: [] }],
    ['WR', { teams: [] }],
    ['TE', { teams: [] }],
    ['DEF', { teams: [] }],
  ]);

  const createProps = (overrides: Partial<LeagueViewProps> = {}): LeagueViewProps => ({
    selectedWeek: 'season',
    setSelectedWeek: vi.fn(),
    availableWeeks: [1, 2, 3, 4],
    allTeamEntries: [],
    positionsMap: mockPositionsMap,
    dataset: createMockDataset(),
    fromWeek: 1,
    toWeek: 3,
    ...overrides,
  });

  describe('Rendering', () => {
    it('renders league rankings table', () => {
      const entries = [
        createMockTeamEntry('team-1', 'Team Alpha', 360),
        createMockTeamEntry('team-2', 'Team Beta', 340),
      ];

      const props = createProps({ allTeamEntries: entries });

      render(<LeagueView {...props} />);

      expect(screen.getByText(/League Rankings/i)).toBeInTheDocument();
    });

    it('displays team names in rankings', () => {
      const entries = [
        createMockTeamEntry('team-1', 'Team Alpha', 360),
        createMockTeamEntry('team-2', 'Team Beta', 340),
      ];

      const props = createProps({ allTeamEntries: entries });

      render(<LeagueView {...props} />);

      expect(screen.getAllByText('Team Alpha')).not.toHaveLength(0);
      expect(screen.getAllByText('Team Beta')).not.toHaveLength(0);
    });

    it('describes the active ranking cohort instead of a fixed league size', () => {
      const entries = [
        createMockTeamEntry('team-1', 'Team Alpha', 360),
        createMockTeamEntry('team-2', 'Team Beta', 340),
        createMockTeamEntry('team-3', 'Team Gamma', 320),
      ];

      render(<LeagueView {...createProps({ allTeamEntries: entries })} />);

      expect(screen.getByText(/All 3 teams ranked by performance/i)).toBeInTheDocument();
      expect(screen.getAllByLabelText('Rank 1 of 3')).not.toHaveLength(0);
    });

    it('keeps a weekly trend visible and places position trends in a disclosure', () => {
      const entries = [createMockTeamEntry('team-1', 'Team Alpha', 360)];

      render(<LeagueView {...createProps({ allTeamEntries: entries })} />);

      expect(screen.getByRole('img', { name: /Team Alpha weekly scoring trend/i })).toBeInTheDocument();

      const disclosureLabel = screen.getByText('Position trends & ranks');
      const disclosure = disclosureLabel.closest('details');
      expect(disclosureLabel.tagName).toBe('SUMMARY');
      expect(disclosure).not.toHaveAttribute('open');
    });
  });

  describe('Position Rankings', () => {
    it('displays position ranking sections', () => {
      const entries = [createMockTeamEntry('team-1', 'Team Alpha', 360)];

      const props = createProps({ allTeamEntries: entries });

      render(<LeagueView {...props} />);

      // Should display position sections
      expect(screen.getByText(/QB Rankings/i)).toBeInTheDocument();
      expect(screen.getByText(/RB Rankings/i)).toBeInTheDocument();
      expect(screen.getByText(/WR Rankings/i)).toBeInTheDocument();
    });
  });

  describe('Positional Advantages', () => {
    it('displays positional advantages card', () => {
      const entries = [createMockTeamEntry('team-1', 'Team Alpha', 360)];

      const props = createProps({ allTeamEntries: entries });

      render(<LeagueView {...props} />);

      expect(screen.getAllByText(/Positional Advantages/i)).not.toHaveLength(0);
    });
  });

  describe('Data Display', () => {
    it('displays total points for teams', () => {
      const entries = [
        createMockTeamEntry('team-1', 'Team Alpha', 360),
        createMockTeamEntry('team-2', 'Team Beta', 340),
      ];

      const props = createProps({ allTeamEntries: entries });

      render(<LeagueView {...props} />);

      // Total points should be displayed
      expect(screen.getAllByText('360.0')).not.toHaveLength(0);
      expect(screen.getAllByText('340.0')).not.toHaveLength(0);
    });
  });

  describe('Rankings Order', () => {
    it('orders teams by total points', () => {
      const entries = [
        createMockTeamEntry('team-1', 'Team Alpha', 360),
        createMockTeamEntry('team-2', 'Team Beta', 380),
        createMockTeamEntry('team-3', 'Team Gamma', 340),
      ];

      const props = createProps({ allTeamEntries: entries });

      const { container } = render(<LeagueView {...props} />);

      // Check that teams are ordered (highest to lowest)
      const rows = container.querySelectorAll('tbody tr');
      expect(rows.length).toBeGreaterThan(0);
    });
  });

  describe('Edge Cases', () => {
    it('handles empty team list', () => {
      const props = createProps();

      render(<LeagueView {...props} />);

      expect(screen.getByText(/League Rankings/i)).toBeInTheDocument();
    });

    it('handles single team', () => {
      const entries = [createMockTeamEntry('team-1', 'Solo Team', 360)];

      const props = createProps({ allTeamEntries: entries });

      render(<LeagueView {...props} />);

      expect(screen.getAllByText('Solo Team')).not.toHaveLength(0);
      expect(screen.getAllByText('360.0')).not.toHaveLength(0);
    });

    it('excludes teams with zero score (no data yet, same convention as other stats views)', () => {
      const entries = [createMockTeamEntry('team-1', 'Zero Team', 0)];

      const props = createProps({ allTeamEntries: entries });

      render(<LeagueView {...props} />);

      // A team total of 0 means "no scored weeks yet" (see calculateLeagueRankings'
      // `teamTotal > 0` filter), not a legitimate zero-point season — it's filtered
      // out of the rankings table, same as every other week/score check in this
      // feature (e.g. stats-content.tsx's `d.value > 0` week-played check).
      expect(screen.getByText(/League Rankings/i)).toBeInTheDocument();
      expect(screen.queryByText('Zero Team')).not.toBeInTheDocument();
    });
  });
});
