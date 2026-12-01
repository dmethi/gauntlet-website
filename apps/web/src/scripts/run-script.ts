/**
 * Entry-point runner for CLI scripts.
 *
 * The web package is CommonJS, so scripts cannot use top-level await. Each script
 * hands its async `main` to this runner, which owns error handling and exit codes.
 */

export interface RunScriptOptions {
  /** Runs after `main` resolves. Defaults to doing nothing. */
  onSuccess?: () => void | Promise<void>;
  /** Handles a failure from `main` or `onSuccess`. Defaults to logging and exiting with code 1. */
  onError?: (error: unknown) => void;
}

const logAndExit = (error: unknown): void => {
  console.error(error);
  process.exit(1);
};

export const runScript = (main: () => Promise<void>, options: RunScriptOptions = {}): void => {
  const { onSuccess, onError = logAndExit } = options;
  main()
    .then(async () => {
      await onSuccess?.();
    })
    .catch((error: unknown) => {
      onError(error);
    });
};
