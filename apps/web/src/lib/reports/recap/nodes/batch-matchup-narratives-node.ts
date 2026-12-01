/**
 * Batch Matchup Narratives Node
 *
 * Generates narratives for all 12 matchups (6 AFC + 6 NFC) sequentially.
 * Each matchup gets a fresh model instance to avoid context overflow.
 */

import { HumanMessage } from '@langchain/core/messages';
import { createGeminiClient } from '../gemini-client';
import { messageContentToText, parseMatchupNarrativeResponse } from '../llm-output';
import { buildMatchupNarrativePrompt } from '../prompts/sections/matchup-narrative';
import { LEAGUE_IDS } from '@/lib/constants';
import type { MatchupData, MatchupNarrative, RecapReportState } from '../state';
import {
  fetchH2HHistoryTool,
  fetchKeyPlayerPerformancesTool,
  fetchMatchupBoxScoreTool,
  fetchMatchupRostersTool,
  fetchPlayoffImplicationsTool,
  fetchPositionBreakdownTool,
  fetchPreGameProjectionsTool,
  fetchProjectionVsActualTool,
  fetchScoringBreakdownTool,
  fetchTeamRecordsTool,
} from '../tools/matchup-data';
import { gameFlowTool } from '../tools/game-flow';
import { debugLog } from '@/lib/debug-log';

/**
 * Fetches all matchup data for enriching the report.
 * This data is stored alongside narratives for UI rendering.
 */
const fetchMatchupData = async (leagueId: string, week: number, matchupId: number): Promise<MatchupData | null> => {
  try {
    // First fetch boxScore to get roster IDs
    const boxScore = await fetchMatchupBoxScoreTool.execute({ leagueId, week, matchupId });

    // Fetch all data in parallel
    const [
      rosters,
      scoringBreakdown,
      projections,
      projectionVsActual,
      records,
      h2hHistory,
      gameFlow,
      playoffImplications,
      positionBreakdown,
      keyPlayers,
    ] = await Promise.all([
      fetchMatchupRostersTool.execute({ leagueId, week, matchupId }),
      fetchScoringBreakdownTool.execute({ leagueId, week, matchupId }),
      fetchPreGameProjectionsTool.execute({ leagueId, week, matchupId }),
      fetchProjectionVsActualTool.execute({ leagueId, week, matchupId }),
      fetchTeamRecordsTool.execute({
        leagueId,
        week,
        rosterId1: boxScore.team1.rosterId,
        rosterId2: boxScore.team2.rosterId,
      }),
      fetchH2HHistoryTool.execute({
        leagueId,
        currentWeek: week,
        rosterId1: boxScore.team1.rosterId,
        rosterId2: boxScore.team2.rosterId,
      }),
      gameFlowTool.execute({ leagueId, week, matchupId }),
      fetchPlayoffImplicationsTool.execute({
        leagueId,
        week,
        rosterId1: boxScore.team1.rosterId,
        rosterId2: boxScore.team2.rosterId,
      }),
      fetchPositionBreakdownTool.execute({ leagueId, week, matchupId }),
      fetchKeyPlayerPerformancesTool.execute({ leagueId, week, matchupId }),
    ]);

    return {
      boxScore,
      rosters,
      scoringBreakdown,
      projections,
      projectionVsActual,
      records,
      h2hHistory,
      gameFlow,
      playoffImplications,
      positionBreakdown,
      keyPlayers,
    };
  } catch (error) {
    console.error(`   ⚠️  Failed to fetch matchup data:`, error);
    return null;
  }
};

/**
 * Processes all 12 matchups (6 AFC + 6 NFC) and generates narratives.
 *
 * Strategy:
 * - Process sequentially to avoid rate limits and token overflow
 * - Create fresh Gemini client for each matchup (clears context)
 * - Fetch actual matchup data and store it alongside narratives
 * - Track progress and handle failures gracefully
 * - Add 1s delay between calls to respect rate limits
 */
export const batchMatchupNarrativesNode = async (state: RecapReportState): Promise<Partial<RecapReportState>> => {
  const { week } = state;

  if (!week) {
    throw new Error('Missing required state: week');
  }

  debugLog(`\n🎬 Generating narratives for all Week ${week} matchups...`);
  debugLog(`   Total: 12 matchups (6 AFC + 6 NFC)\n`);

  const narratives: MatchupNarrative[] = [];
  const failedMatchups: string[] = [];
  let completed = 0;

  // Define all matchups to process
  const matchups = [
    ...Array.from({ length: 6 }, (_, i) => ({ leagueId: LEAGUE_IDS.AFC, matchupId: i + 1 })),
    ...Array.from({ length: 6 }, (_, i) => ({ leagueId: LEAGUE_IDS.NFC, matchupId: i + 1 })),
  ];

  // Process each matchup sequentially
  for (const matchup of matchups) {
    const { leagueId, matchupId } = matchup;
    const matchupKey = `${leagueId === LEAGUE_IDS.AFC ? 'AFC' : 'NFC'}-${matchupId}`;

    debugLog(`\n[${completed + 1}/12] Processing ${matchupKey}...`);

    try {
      // Fetch matchup data
      const data = await fetchMatchupData(leagueId, week, matchupId);

      if (!data) {
        debugLog(`   ⚠️  Failed to fetch data for ${matchupKey}, skipping...`);
        continue;
      }

      // Create fresh Gemini client for each matchup (clears context)
      const geminiClient = createGeminiClient();

      // Build prompt for this specific matchup
      const prompt = buildMatchupNarrativePrompt(leagueId, week, matchupId, data);

      // Invoke Gemini with the prompt
      const response = await geminiClient.invoke([
        new HumanMessage({
          content: prompt,
        }),
      ]);

      const responseText = messageContentToText(response.content);
      let narrativeData = parseMatchupNarrativeResponse(responseText);
      if (!narrativeData) {
        console.warn('⚠️  Failed to parse JSON response, using raw text');
        // Fallback: treat entire response as narrative
        narrativeData = {
          narrative: responseText,
          metadata: {
            finalScore: 'N/A',
            winner: 'N/A',
            keyPlayers: [],
            wordCount: responseText.split(/\s+/).length,
          },
        };
      }

      // Use the already-fetched matchup data for enriching the JSON
      narratives.push({
        leagueId,
        matchupId,
        narrative: narrativeData.narrative,
        metadata: {
          finalScore: narrativeData.metadata.finalScore,
          winner: narrativeData.metadata.winner,
          excitementLevel: narrativeData.metadata.excitementLevel || 'medium',
          keyPlayers: narrativeData.metadata.keyPlayers,
          wordCount: narrativeData.metadata.wordCount,
        },
        data, // Store fetched data for UI rendering (already fetched at line 127)
      });

      debugLog(
        `   ✅ Generated (${narrativeData.metadata.wordCount} words, excitement: ${narrativeData.metadata.excitementLevel || 'medium'})`,
      );

      completed++;
    } catch (error) {
      console.error(`   ❌ Failed to generate narrative for ${matchupKey}:`, error);

      // Add a fallback narrative
      narratives.push({
        leagueId,
        matchupId,
        narrative: `Error generating narrative for ${matchupKey}. Data tools may have failed.`,
        metadata: {
          finalScore: 'N/A',
          winner: 'N/A',
          excitementLevel: 'low',
          keyPlayers: [],
          wordCount: 0,
          error: true,
        },
      });

      failedMatchups.push(matchupKey);
      completed++;
    }

    // Small delay to respect rate limits (1 second between calls)
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 1000);
    });
  }

  debugLog(`\n✅ Batch processing complete!`);
  debugLog(`   Successful: ${12 - failedMatchups.length}/12`);
  if (failedMatchups.length > 0) {
    debugLog(`   Failed: ${failedMatchups.join(', ')}`);
  }

  return {
    matchupNarratives: narratives,
    progress: {
      totalMatchups: 12,
      completedMatchups: completed,
      failedMatchups,
    },
  };
};
