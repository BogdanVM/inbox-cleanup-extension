import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import vue from 'eslint-plugin-vue';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// ---- Architecture rules (see PLAN.md §4.4) ---------------------------------
//
// src/app/core      wires everything together; may import anything
// src/app/<feature> feature/ (UI) and data-access/ (state, services, adapters)
// src/app/shared    code that two or more features use
//
// The file suffix says what a file is, and the rules below key off it.

/** Plain TypeScript: no framework, no browser extension API, no I/O library. */
const PURE_FILES = 'src/app/**/*.{types,utils,constants,errors,service}.ts';

const featureInternals = {
  regex: '^@/app/(?!shared/)[^/]+/[^/]+/.+',
  message:
    'Import another feature through its public API (@/app/<feature>/data-access), not its internals.',
};
const climbOut = {
  // Kind folders are flat, so no import inside a feature climbs more than two levels.
  regex: '^(\\.\\./){3,}',
  message:
    'Relative imports stay inside the feature. Across features, use @/app/<feature>/data-access.',
};
const core = {
  regex: '^@/app/core(/|$)',
  message: 'Features never import app/core. Core imports them.',
};
const features = {
  regex: '^@/app/(?!shared(/|$))',
  message: 'shared/ must not depend on features.',
};
const adapters = {
  regex: '(^|/)adapters/',
  message: 'Only app/core wires adapters in. Depend on the port (an interface in types/).',
};
const uiAndState = {
  regex: '\\.(vue|store)$',
  message: 'Components and stores sit on top: nothing below them may import them.',
};
const services = {
  regex: '\\.service$',
  message: 'Adapters implement ports. They never call services.',
};
const frameworks = {
  regex: '^(vue|wxt|@wxt-dev|dexie|@anthropic-ai)(/|$)',
  message: `Files matching ${PURE_FILES} stay framework-free. Use an adapter, a store or a component.`,
};

// Flat config: when several blocks set the same rule for a file, the last one wins.
// So each block lists every pattern that applies, ordered from general to specific.
const boundaries = [featureInternals, climbOut, core];
const restrictImports = (files, patterns, extra = {}) => ({
  files,
  ...extra,
  rules: { 'no-restricted-imports': ['error', { patterns }] },
});

const noExtensionGlobals = {
  'no-restricted-globals': [
    'error',
    { name: 'chrome', message: 'Extension APIs belong in adapters/.' },
    { name: 'browser', message: 'Extension APIs belong in adapters/.' },
  ],
};

// ----------------------------------------------------------------------------

export default tseslint.config(
  { ignores: ['.output/**', '.wxt/**', 'node_modules/**', 'public/**'] },

  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...vue.configs['flat/recommended'],
  {
    files: ['**/*.vue'],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
  },
  {
    files: ['src/**'],
    languageOptions: { globals: globals.browser },
  },

  restrictImports(['src/app/**'], boundaries, { ignores: ['src/app/core/**'] }),
  restrictImports(['src/app/*/feature/**', 'src/app/**/*.store.ts'], [...boundaries, adapters]),
  restrictImports(['src/app/**/adapters/**'], [...boundaries, uiAndState, services]),
  restrictImports(['src/app/shared/**'], [...boundaries, features, adapters]),
  restrictImports([PURE_FILES], [...boundaries, frameworks, adapters, uiAndState]),
  restrictImports(
    ['src/app/shared/**/*.{types,utils,constants,errors,service}.ts'],
    [...boundaries, features, frameworks, adapters, uiAndState],
  ),
  {
    files: ['src/app/**'],
    ignores: ['src/app/core/**', 'src/app/**/adapters/**'],
    rules: noExtensionGlobals,
  },

  prettier,
);
