/**
 * Checks for the hand-written and generated recap data. Each one fails loudly
 * when the data is not what a recap page was written against.
 */

export const findOrThrow = <T>(items: readonly T[], predicate: (item: T) => boolean, what: string): T => {
  const item = items.find(predicate);
  if (item === undefined) throw new Error(`Recap data has no ${what}`);
  return item;
};

const LEGIONS = ['Throne', 'Keep', 'Forge'] as const;
type Legion = (typeof LEGIONS)[number];

export const toLegion = (name: string): Legion => {
  const legion = LEGIONS.find((candidate) => candidate === name);
  if (!legion) throw new Error(`Recap data has an unknown legion: ${name}`);
  return legion;
};

export const toPair = <T>(items: readonly T[], what: string): [T, T] => {
  const [first, second] = items;
  if (items.length !== 2 || first === undefined || second === undefined) {
    throw new Error(`Recap data expects two ${what}, got ${items.length}`);
  }
  return [first, second];
};
