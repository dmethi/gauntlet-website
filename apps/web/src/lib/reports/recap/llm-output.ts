/**
 * Parsing for Gemini output. Model output is untrusted text: every value read
 * from it goes through a zod schema here before the nodes use it.
 */

import { z } from 'zod';

const textPartSchema = z.object({ text: z.string() });

/** Joins the text parts of a chat model response. Non-text parts are dropped. */
// Parts are parsed, not trusted: a provider can return parts of any shape.
export const messageContentToText = (content: string | readonly unknown[]): string => {
  if (typeof content === 'string') return content;
  return content
    .map((item) => {
      if (typeof item === 'string') return item;
      const part = textPartSchema.safeParse(item);
      return part.success ? part.data.text : '';
    })
    .join('');
};

/** Returns the body of the first ```json (or bare ```) fence, or the whole text when there is none. */
const stripCodeFence = (text: string): string => {
  const match = text.match(/```json\s*([\s\S]*?)\s*```/) || text.match(/```\s*([\s\S]*?)\s*```/);
  return match ? match[1] : text;
};

type JsonParseResult<T> = { kind: 'invalid-json' } | { kind: 'mismatch' } | { kind: 'ok'; data: T };

const parseJsonAs = <T>(text: string, schema: z.ZodType<T>): JsonParseResult<T> => {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { kind: 'invalid-json' };
  }
  const parsed = schema.safeParse(raw);
  return parsed.success ? { kind: 'ok', data: parsed.data } : { kind: 'mismatch' };
};

/**
 * Parses a JSON response (optionally in a code fence) against a schema.
 * Returns undefined when the text is not JSON or does not match.
 */
export const parseJsonResponse = <T>(text: string, schema: z.ZodType<T>): T | undefined => {
  const result = parseJsonAs(stripCodeFence(text), schema);
  return result.kind === 'ok' ? result.data : undefined;
};

const narrativeObjectSchema = z.object({ narrative: z.string() });

/**
 * Returns the `narrative` string from a `{ "narrative": ... }` JSON response, or the raw
 * text when the response is not JSON of that shape or the narrative is empty.
 */
export const narrativeOrRawText = (text: string): string => {
  const parsed = parseJsonResponse(text, narrativeObjectSchema);
  if (!parsed) console.warn('⚠️  Failed to parse JSON response, using raw text');
  return parsed?.narrative || text;
};

const countWords = (text: string): number => text.split(/\s+/).length;

// Each field is optional: a missing one falls back to a default below.
const matchupNarrativeMetadataSchema = z.object({
  finalScore: z.string().optional(),
  winner: z.string().optional(),
  excitementLevel: z.enum(['low', 'medium', 'high']).optional(),
  keyPlayers: z.array(z.string()).optional(),
  wordCount: z.number().optional(),
});

type MatchupNarrativeMetadata = z.infer<typeof matchupNarrativeMetadataSchema>;

// `metadata` is checked on its own so a malformed metadata object keeps the narrative.
const matchupNarrativeResponseSchema = z.object({
  narrative: z.string(),
  metadata: z.unknown(),
});

export interface ParsedMatchupNarrative {
  narrative: string;
  metadata: {
    finalScore: string;
    winner: string;
    excitementLevel?: 'low' | 'medium' | 'high';
    keyPlayers: string[];
    wordCount: number;
  };
}

const toParsedNarrative = (narrative: string, metadata: MatchupNarrativeMetadata): ParsedMatchupNarrative => ({
  narrative,
  metadata: {
    finalScore: metadata.finalScore ?? 'N/A',
    winner: metadata.winner ?? 'N/A',
    excitementLevel: metadata.excitementLevel,
    keyPlayers: metadata.keyPlayers ?? [],
    wordCount: metadata.wordCount ?? countWords(narrative),
  },
});

const parseMetadata = (raw: unknown): MatchupNarrativeMetadata => {
  const parsed = matchupNarrativeMetadataSchema.safeParse(raw);
  return parsed.success ? parsed.data : {};
};

/**
 * Pulls the narrative out of raw JSON text that JSON.parse rejects (Gemini sometimes
 * emits literal control characters inside the string). Expects the prompt's layout:
 * `"narrative": "...",\n  "metadata": { ... }`.
 */
const extractNarrativeManually = (jsonString: string): ParsedMatchupNarrative | null => {
  const narrativeStart = jsonString.indexOf('"narrative"');
  if (narrativeStart === -1) return null;
  const valueStart = jsonString.indexOf('"', narrativeStart + '"narrative"'.length);
  if (valueStart === -1) return null;
  const metadataPos = jsonString.indexOf('",\n  "metadata"', valueStart);
  if (metadataPos === -1) return null;

  const narrative = jsonString.slice(valueStart + 1, metadataPos);
  const metadataStart = jsonString.indexOf('"metadata"');
  const metadataObjStart = metadataStart === -1 ? -1 : jsonString.indexOf('{', metadataStart);
  const metadataObjEnd = jsonString.lastIndexOf('}');
  const metadata =
    metadataObjStart !== -1 && metadataObjEnd !== -1
      ? parseJsonAs(jsonString.slice(metadataObjStart, metadataObjEnd + 1), matchupNarrativeMetadataSchema)
      : undefined;
  return toParsedNarrative(narrative, metadata?.kind === 'ok' ? metadata.data : {});
};

/**
 * Parses a matchup narrative response (`{ narrative, metadata }` JSON, optionally fenced).
 * Falls back to manual extraction when the JSON is malformed. Returns null when neither works.
 */
export const parseMatchupNarrativeResponse = (text: string): ParsedMatchupNarrative | null => {
  const jsonString = stripCodeFence(text);
  const result = parseJsonAs(jsonString, matchupNarrativeResponseSchema);
  if (result.kind === 'invalid-json') return extractNarrativeManually(jsonString);
  if (result.kind === 'mismatch') return null;
  return toParsedNarrative(result.data.narrative, parseMetadata(result.data.metadata));
};
