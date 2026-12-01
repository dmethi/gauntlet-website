/**
 * Closing Commentary Generation Node
 * Synthesizes all section context to create a cohesive closing for the recap report.
 */

import { HumanMessage } from '@langchain/core/messages';
import { z } from 'zod';
import { createGeminiClient } from '../gemini-client';
import { messageContentToText, parseJsonResponse } from '../llm-output';
import { buildClosingPrompt } from '../prompts/sections/closing';
import type { RecapReportState } from '../state';
import { debugLog } from '@/lib/debug-log';

/** The JSON object the closing prompt asks Gemini to return. */
const closingResponseSchema = z.object({
  narrative: z.string(),
  themes: z.array(z.string()).optional(),
  keyTakeaway: z.string().optional(),
});

/**
 * Builds a context summary from all previous sections in the state.
 */
const buildContextSummary = (state: RecapReportState): string => {
  let summary = '';

  // Week info
  summary += `Week ${state.week} of the ${state.season} season\n\n`;

  // League overview
  if (state.leagueOverview) {
    summary += `League Overview:\n${state.leagueOverview}\n\n`;
  }

  // Matchup narratives summary
  if (state.matchupNarratives && state.matchupNarratives.length > 0) {
    const excitementCounts = state.matchupNarratives.reduce(
      (acc, m) => {
        const level = m.metadata?.excitementLevel || 'medium';
        acc[level] = (acc[level] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );
    summary += `Matchups: ${state.matchupNarratives.length} games (${excitementCounts.high || 0} high-excitement, ${excitementCounts.medium || 0} medium, ${excitementCounts.low || 0} low).\n`;

    // Include a few highlights
    const excitementLevelToNumber = { high: 3, medium: 2, low: 1 };
    const topMatchups = [...state.matchupNarratives]
      .sort(
        (a, b) =>
          excitementLevelToNumber[b.metadata?.excitementLevel || 'medium'] -
          excitementLevelToNumber[a.metadata?.excitementLevel || 'medium'],
      )
      .slice(0, 3);

    summary += 'Top matchups:\n';
    topMatchups.forEach((m) => {
      summary += `- ${m.metadata.finalScore} (${m.metadata.winner} wins, excitement: ${m.metadata.excitementLevel})\n`;
    });
    summary += '\n';
  }

  // Hall of Fame
  if (state.hallOfFame) {
    summary += `Hall of Fame:\n${state.hallOfFame}\n\n`;
  }

  // Hall of Shame
  if (state.hallOfShame) {
    summary += `Hall of Shame:\n${state.hallOfShame}\n\n`;
  }

  // Power Rankings
  if (state.powerRankings) {
    summary += `Power Rankings:\n${state.powerRankings}\n\n`;
  }

  // Standings
  if (state.standings) {
    summary += `Standings & Playoff Picture:\n${state.standings}\n\n`;
  }

  // Upcoming
  if (state.upcoming) {
    summary += `Upcoming Matchups:\n${state.upcoming}\n\n`;
  }

  return summary.trim() || 'Limited context available.';
};

/**
 * Generates the closing commentary that ties together all sections.
 *
 * This node:
 * 1. Builds a context summary from all previous sections
 * 2. Sends it to Gemini with the closing prompt
 * 3. Parses the response
 * 4. Returns the closing commentary in state
 *
 * @param state - Current state (should have all sections populated)
 * @returns Updated state with closing commentary
 */
export const closingCommentaryNode = async (state: RecapReportState): Promise<Partial<RecapReportState>> => {
  debugLog('\n📝 Generating closing commentary...');

  try {
    // Build context summary from all sections
    const contextSummary = buildContextSummary(state);

    debugLog(
      `   📊 Context built from ${Object.entries(state).filter(([k, value]) => value && k !== 'week' && k !== 'season').length} sections`,
    );

    // Create Gemini client
    const geminiClient = createGeminiClient();

    // Build the prompt
    const prompt = buildClosingPrompt(contextSummary);

    // Invoke Gemini
    const response = await geminiClient.invoke([
      new HumanMessage({
        content: prompt,
      }),
    ]);

    const responseText = messageContentToText(response.content);

    const parsedClosing = parseJsonResponse(responseText, closingResponseSchema);
    if (!parsedClosing) console.warn('⚠️  Failed to parse JSON response, using raw text');
    const closingData = {
      narrative: parsedClosing?.narrative ?? responseText,
      themes: parsedClosing?.themes ?? [],
      keyTakeaway: parsedClosing?.keyTakeaway ?? 'Another week in the books.',
    };

    const wordCount = closingData.narrative.split(/\s+/).length;
    debugLog(`✅ Closing commentary generated (${wordCount} words)`);
    debugLog(`   Themes: ${closingData.themes.join(', ')}`);
    debugLog(`   Key takeaway: "${closingData.keyTakeaway}"`);

    // Format the closing as a string for consistency with other sections
    const formattedClosing = `${closingData.narrative}

**Key Themes**: ${closingData.themes.join(', ')}

**Key Takeaway**: ${closingData.keyTakeaway}`;

    return {
      closing: formattedClosing,
    };
  } catch (error) {
    console.error('❌ Failed to generate closing commentary:', error);

    return {
      closing: 'Error generating closing commentary. Another eventful week in the books.',
      errors: [
        ...(state.errors || []),
        `Closing commentary: ${error instanceof Error ? error.message : 'Unknown error'}`,
      ],
    };
  }
};
