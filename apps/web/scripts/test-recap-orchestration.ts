#!/usr/bin/env tsx
/**
 * Test script for complete recap orchestration (RECAP-017 + RECAP-019)
 * Tests the full pipeline with all sections wired together + file storage.
 *
 * Usage:
 *   npm run test:recap-orchestration -- --week 5
 *   npm run test:recap-orchestration -- --week 5 --save          # Save to file system
 *   npm run test:recap-orchestration -- --week 5 --save --force  # Overwrite existing
 */

import { Command } from 'commander';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { generateAndSave } from '../src/lib/reports/recap/integration';
import { generateWeeklyRecap } from '../src/lib/reports/recap/generate';
import type { WeeklyRecapReport } from '../src/lib/reports/recap/generate';

const cliOptionsSchema = z.object({
  week: z.string(),
  season: z.string(),
  output: z.string(),
  save: z.boolean(),
  force: z.boolean(),
});

const narrativeSchema = z.object({ narrative: z.string() });

// `generateAndSave` returns the full stored report (metadata + sections), not the flat
// shape `generateWeeklyRecap` returns. Parse the fields this script prints and flatten them.
const storedReportSchema = z.object({
  metadata: z.object({
    week: z.number(),
    season: z.number(),
    generatedAt: z.string(),
    errors: z.array(z.string()).optional(),
  }),
  sections: z.object({
    leagueOverview: narrativeSchema,
    matchupNarratives: z.array(z.object({ matchupId: z.string(), narrative: z.string() })),
    hallOfFame: narrativeSchema.nullish(),
    hallOfShame: narrativeSchema.nullish(),
    powerRankings: narrativeSchema.nullish(),
    standings: narrativeSchema.nullish(),
    closing: narrativeSchema.nullish(),
  }),
});

const flattenStoredReport = (report: unknown): WeeklyRecapReport => {
  const { metadata, sections } = storedReportSchema.parse(report);
  return {
    week: metadata.week,
    season: metadata.season,
    generatedAt: metadata.generatedAt,
    leagueOverview: sections.leagueOverview.narrative,
    hallOfFame: sections.hallOfFame?.narrative ?? '',
    hallOfShame: sections.hallOfShame?.narrative ?? '',
    powerRankings: sections.powerRankings?.narrative ?? '',
    standings: sections.standings?.narrative ?? '',
    matchupNarratives: sections.matchupNarratives.map((m) => ({ ...m, league: '' })),
    closing: sections.closing?.narrative ?? '',
    errors: metadata.errors ?? [],
  };
};

const program = new Command();

program
  .name('test-recap-orchestration')
  .description('Test complete recap report orchestration')
  .requiredOption('-w, --week <number>', 'NFL week number')
  .option('-s, --season <number>', 'NFL season year', '2025')
  .option('-o, --output <path>', 'Output markdown file path', 'week-recap-output.md')
  .option('--save', 'Save report to file system (data/reports/recap/)', false)
  .option('--force', 'Force regeneration if report already exists', false)
  .action(async (rawOptions: unknown) => {
    const options = cliOptionsSchema.parse(rawOptions);
    const week = Number.parseInt(options.week);
    const season = Number.parseInt(options.season);
    const outputPath = options.output;
    const saveToFile = options.save;
    const forceRegenerate = options.force;

    console.log(`\n🧪 Testing complete recap generation for Week ${week}, ${season} season\n`);

    try {
      let result: WeeklyRecapReport;
      let storageResult: Awaited<ReturnType<typeof generateAndSave>> | undefined;

      if (saveToFile) {
        // Use integrated generation + storage
        console.log('💾 Storage enabled - will save to file system\n');
        storageResult = await generateAndSave({
          week,
          season,
          forceRegenerate,
          saveToFile: true,
        });

        if (!storageResult.success) {
          console.error(`\n❌ Generation/Storage failed: ${storageResult.error}\n`);
          process.exit(1);
        }

        result = flattenStoredReport(storageResult.report);
      } else {
        // Just generate without saving
        result = await generateWeeklyRecap(week, season);
      }

      console.log('\n📋 RESULT SUMMARY:');
      console.log('==================');
      console.log(`Week: ${result.week}`);
      console.log(`Season: ${result.season}`);
      console.log(`Generated At: ${result.generatedAt}`);
      console.log(`Total Errors: ${result.errors?.length || 0}`);

      if (saveToFile && storageResult) {
        console.log(`Saved: ${storageResult.saved ? '✅' : '❌'}`);
        if (storageResult.filePath) {
          console.log(`File: ${storageResult.filePath}`);
        }
        if (storageResult.backupCreated) {
          console.log(`Backup: Created ✅`);
        }
        console.log(`Duration: ${(storageResult.duration / 1000).toFixed(2)}s`);
      }

      console.log('\n📝 SECTIONS STATUS:');
      console.log('==================');
      console.log(`League Overview: ${result.leagueOverview ? '✅' : '❌'}`);
      console.log(`Hall of Fame: ${result.hallOfFame ? '✅' : '❌'}`);
      console.log(`Hall of Shame: ${result.hallOfShame ? '✅' : '❌'}`);
      console.log(`Power Rankings: ${result.powerRankings ? '✅' : '❌'}`);
      console.log(`Standings: ${result.standings ? '✅' : '❌'}`);
      console.log(`Matchup Narratives: ${result.matchupNarratives?.length || 0}/12 generated`);
      console.log(`Closing: ${result.closing ? '✅' : '❌'}`);

      if (result.errors && result.errors.length > 0) {
        console.log('\n⚠️  ERRORS:');
        console.log('==================');
        result.errors.forEach((err) => console.log(`- ${err}`));
      }

      // Build markdown output
      const markdown = buildMarkdownReport(result);
      const fullPath = join(process.cwd(), outputPath);
      writeFileSync(fullPath, markdown, 'utf8');
      console.log(`\n📄 Generated narratives saved to: ${fullPath}`);

      console.log('\n✅ TEST PASSED: Orchestration completed successfully\n');
      process.exit(0);
    } catch (error) {
      console.error('\n❌ TEST FAILED:', error);
      console.error('\nStack trace:', error instanceof Error ? error.stack : 'No stack trace');
      process.exit(1);
    }
  });

const buildMarkdownReport = (result: WeeklyRecapReport): string => {
  const lines: string[] = [];

  lines.push(
    `# Week ${result.week} Recap - ${result.season} Season`,
    '',
    `Generated: ${new Date(result.generatedAt).toLocaleString()}`,
    '',
    '---',
    '',
  );

  // League Overview
  if (result.leagueOverview) {
    lines.push('## League Overview', '', result.leagueOverview, '', '---', '');
  }

  // Hall of Fame
  if (result.hallOfFame) {
    lines.push('## Hall of Fame', '', result.hallOfFame, '', '---', '');
  }

  // Hall of Shame
  if (result.hallOfShame) {
    lines.push('## Hall of Shame', '', result.hallOfShame, '', '---', '');
  }

  // Power Rankings
  if (result.powerRankings) {
    lines.push('## Power Rankings', '', result.powerRankings, '', '---', '');
  }

  // Standings
  if (result.standings) {
    lines.push('## Standings & Playoff Picture', '', result.standings, '', '---', '');
  }

  // Matchup Narratives
  if (result.matchupNarratives && result.matchupNarratives.length > 0) {
    lines.push('## Matchup Narratives', '');
    result.matchupNarratives.forEach((narrative) => {
      lines.push(`### ${narrative.matchupId}`, '', narrative.narrative || '_Failed to generate narrative_', '');
    });
    lines.push('---', '');
  }

  // Closing Commentary
  if (result.closing) {
    lines.push('## Closing Commentary', '', result.closing, '');
  }

  // Errors
  if (result.errors && result.errors.length > 0) {
    lines.push('---', '', '## Generation Errors', '');
    result.errors.forEach((err) => {
      lines.push(`- ${err}`);
    });
    lines.push('');
  }

  return lines.join('\n');
};

program.parse();
