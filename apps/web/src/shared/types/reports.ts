/**
 * Competition report types
 * Types for weekly competition reports, standings, and power rankings
 */

// ============================================================================
// Core Report Types
// ============================================================================

/**
 * Box score row representing a player's performance
 */
export interface BoxRow {
  playerId: string;
  name: string;
  position: string | null;
  points: number;
}
