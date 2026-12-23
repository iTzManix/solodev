import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const eslintConfig = [
  {
    ignores: ['.next/**', '.amplify/**', 'node_modules/**', 'public/sw.js', 'scripts/**'],
  },
  ...nextVitals,
  ...nextTs,
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-restricted-globals': [
        'error',
        {
          name: 'Bun',
          message:
            'Prohibido usar Bun.* dentro de apps/web/src/** porque Amplify SSR corre sobre Node.js 24.',
        },
      ],
      'no-restricted-properties': [
        'error',
        {
          property: 'innerHTML',
          message: 'Prohibido usar innerHTML (ver docs/03-reglas.md).',
        },
        {
          property: 'outerHTML',
          message: 'Prohibido usar outerHTML (ver docs/03-reglas.md).',
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'JSXAttribute[name.name="dangerouslySetInnerHTML"]',
          message: 'Prohibido usar dangerouslySetInnerHTML (ver docs/03-reglas.md).',
        },
      ],
    },
  },
  {
    files: ['src/**/__tests__/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': 'off',
    },
  },
];

export default eslintConfig;
