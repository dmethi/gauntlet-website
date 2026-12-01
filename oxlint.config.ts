import cloudflare from '@cloudflare/oxlint-config';
import landmines from '@interfere/landmines/configs/recommended.json' with { type: 'json' };
import { defineConfig } from 'oxlint';

const nextRules = [
  'nextjs/google-font-display',
  'nextjs/google-font-preconnect',
  'nextjs/inline-script-id',
  'nextjs/next-script-for-ga',
  'nextjs/no-assign-module-variable',
  'nextjs/no-async-client-component',
  'nextjs/no-before-interactive-script-outside-document',
  'nextjs/no-css-tags',
  'nextjs/no-document-import-in-page',
  'nextjs/no-duplicate-head',
  'nextjs/no-head-element',
  'nextjs/no-head-import-in-document',
  'nextjs/no-html-link-for-pages',
  'nextjs/no-img-element',
  'nextjs/no-page-custom-font',
  'nextjs/no-script-component-in-head',
  'nextjs/no-styled-jsx-in-document',
  'nextjs/no-sync-scripts',
  'nextjs/no-title-in-document-head',
  'nextjs/no-typos',
  'nextjs/no-unwanted-polyfillio',
  'no-array-constructor',
  'no-unused-expressions',
  'no-unused-vars',
  'typescript/ban-ts-comment',
  'typescript/no-duplicate-enum-values',
  'typescript/no-empty-object-type',
  'typescript/no-explicit-any',
  'typescript/no-extra-non-null-assertion',
  'typescript/no-misused-new',
  'typescript/no-namespace',
  'typescript/no-non-null-asserted-optional-chain',
  'typescript/no-require-imports',
  'typescript/no-this-alias',
  'typescript/no-unnecessary-type-constraint',
  'typescript/no-unsafe-declaration-merging',
  'typescript/no-unsafe-function-type',
  'typescript/no-wrapper-object-types',
  'typescript/prefer-as-const',
  'typescript/prefer-namespace-keyword',
  'typescript/triple-slash-reference',
];

// Ratchet: remove a path once its findings are fixed; never add one.
const ratchetPending = [
  'apps/web/src/features/draft-analysis/**',
  'apps/web/src/features/hall-of-fame/**',
  'apps/web/src/features/matchups/**',
  'apps/web/src/features/playoffs/**',
  'apps/web/src/features/start-sit/**',
  'apps/web/src/features/stats/**',
  'apps/web/src/features/transactions/**',
  'apps/web/src/features/waiver-analysis/**',
  'apps/web/src/features/weekly-recap/**',
];

const ratchetRules = [
  'typescript/no-explicit-any',
  'typescript/no-unsafe-assignment',
  'typescript/no-unsafe-member-access',
  'typescript/no-unsafe-call',
  'typescript/no-unsafe-return',
  'typescript/no-unsafe-argument',
  'typescript/no-unsafe-type-assertion',
  'typescript/no-non-null-assertion',
];

const asErrors = (names: string[]) => Object.fromEntries(names.map((name) => [name, 'error' as const]));

export default defineConfig({
  overrides: [
    {
      files: ratchetPending,
      rules: Object.fromEntries(ratchetRules.map((name) => [name, 'off' as const])),
    },
  ],
  extends: [cloudflare],
  plugins: [...(cloudflare.plugins ?? []), 'nextjs'],
  jsPlugins: [...(cloudflare.jsPlugins ?? []), ...landmines.jsPlugins],
  env: cloudflare.env,
  ignorePatterns: [
    ...(cloudflare.ignorePatterns ?? []),
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    '.claude/**',
    '.cursor/**',
    '.agents/**',
    '.codex/**',
    '.posthog/**',
  ],
  rules: {
    ...asErrors(nextRules),
    ...asErrors(Object.keys(landmines.rules)),
    '@typescript-eslint/array-type': 'off',
    curly: 'off',
    'no-console': 'off',
    'unicorn/numeric-separators-style': 'off',
    eqeqeq: ['error', 'always', { null: 'ignore' }],
    'landmines/no-test-doubles': 'off',
  },
});
