import { z } from 'zod';

/** A JSON value, as carried by LLM function-call arguments. */
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

/** Arguments for a tool call, as the model supplies them. */
export type ToolArgs = Record<string, JsonValue>;

/**
 * Base interface for all report generation tools.
 * Tools are functions that Gemini can call to fetch data.
 */
export interface ReportTool<TArgs = ToolArgs, TResult = unknown> {
  /** Unique identifier for the tool */
  name: string;

  /** Human-readable description for the AI */
  description: string;

  /** JSON schema for tool arguments */
  parameters: {
    type: 'object';
    properties: Record<
      string,
      {
        type: 'string' | 'number' | 'boolean' | 'array' | 'object';
        description: string;
        enum?: string[];
      }
    >;
    required: string[];
  };

  /** Validates model-supplied arguments before `execute` runs (see the tool registry) */
  argsSchema: z.ZodType<TArgs>;

  /** Implementation function */
  execute: (args: TArgs) => Promise<TResult>;
}

/**
 * Result of a tool execution.
 * Includes both the data and metadata about the execution.
 */
export interface ToolExecutionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  executionTime: number; // milliseconds
  timestamp: string;
}

/**
 * Context passed to all tools.
 * Provides access to week, season, and other global data.
 */
export interface ToolContext {
  week: number;
  season: number;
  debug?: boolean;
}

// Argument schemas shared by several tools.
export const weekArgsSchema = z.object({ week: z.number() });
export const currentWeekArgsSchema = z.object({ currentWeek: z.number() });
export const matchupArgsSchema = z.object({ leagueId: z.string(), week: z.number(), matchupId: z.number() });
export const rosterPairArgsSchema = z.object({
  leagueId: z.string(),
  week: z.number(),
  rosterId1: z.number(),
  rosterId2: z.number(),
});
