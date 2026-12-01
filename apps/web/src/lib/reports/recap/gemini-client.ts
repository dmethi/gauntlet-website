import { ChatGoogleGenerativeAI } from '@langchain/google-genai';

/**
 * Configuration for Gemini API client.
 * Uses Gemini 2.0 Flash for speed and cost efficiency.
 */
const GEMINI_CONFIG = {
  model: 'gemini-2.0-flash',
  temperature: 0.7, // Creative but consistent
  maxOutputTokens: 8192, // Enough for long narratives
} as const;

/**
 * Creates a Gemini API client for report generation.
 *
 * Model choice rationale:
 * - Gemini 2.0 Flash: Fast, cost-effective, 2M token context window
 * - Temperature 0.7: Balanced creativity for narratives
 * - Function calling: Required for tool integration
 *
 * @throws Error if GEMINI_API_KEY is not set
 */
export const createGeminiClient = (): ChatGoogleGenerativeAI => {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not set. Please add it to the root .env file.');
  }

  return new ChatGoogleGenerativeAI({
    apiKey,
    model: GEMINI_CONFIG.model,
    temperature: GEMINI_CONFIG.temperature,
    maxOutputTokens: GEMINI_CONFIG.maxOutputTokens,
  });
};
