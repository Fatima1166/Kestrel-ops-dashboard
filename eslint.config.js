import js from '@eslint/js'
import globals from 'globals'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'

export default [
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**', '.vite/**'] },

  js.configs.recommended,

  // applies to every linted file, so eslint-plugin-react never falls back to its
  // "version not specified" warning
  { files: ['**/*.{js,jsx}'], settings: { react: { version: 'detect' } } },

  react.configs.flat.recommended,

  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser },
      parserOptions: {
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    settings: { react: { version: 'detect' } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      // React 18 uses the automatic JSX runtime, so `import React` is not required.
      'react/react-in-jsx-scope': 'off',
      'react/jsx-uses-react': 'off',
      // Prop-types would be noise in a typed-by-convention demo app.
      'react/prop-types': 'off',
      'react/jsx-key': 'error',
      'react/no-array-index-key': 'warn',
      'react/self-closing-comp': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'no-unused-vars': ['error', { args: 'after-used', argsIgnorePattern: '^_' }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      eqeqeq: ['error', 'smart'],
      'prefer-const': 'error',
    },
  },

  // Config files and tests run in Node, not the browser.
  {
    files: ['**/*.{test,spec}.{js,jsx}', 'eslint.config.js', 'vite.config.js', 'tailwind.config.js', 'postcss.config.js'],
    languageOptions: { globals: { ...globals.node } },
  },
]
