/**
 * Small collection helpers.
 */

/**
 * Append a value to the array stored under `key`, creating the array on first use.
 */
export const appendToGroup = <K, V>(groups: Map<K, V[]>, key: K, value: V): void => {
  const existing = groups.get(key);
  if (existing) {
    existing.push(value);
  } else {
    groups.set(key, [value]);
  }
};
