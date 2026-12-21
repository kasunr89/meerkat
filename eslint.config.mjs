import tseslint from 'typescript-eslint';
import stylistic from '@stylistic/eslint-plugin';

const blocks = ['if', 'for', 'while', 'do', 'try', 'switch'];

export default tseslint.config(
	{ ignores: ['dist/', 'node_modules/'] },
	{
		files: ['**/*.{ts,tsx,mts}'],
		languageOptions: { parser: tseslint.parser },
		plugins: { '@stylistic': stylistic },
		rules: {
			curly: ['error', 'all'],
			'@stylistic/brace-style': ['error', '1tbs'],
			'@stylistic/no-multiple-empty-lines': ['error', { max: 1, maxBOF: 0, maxEOF: 0 }],
			'@stylistic/no-trailing-spaces': 'error',
			'@stylistic/eol-last': 'error',
			'@stylistic/padded-blocks': ['error', 'never'],
			'@stylistic/padding-line-between-statements': [
				'error',
				{ blankLine: 'always', prev: blocks, next: '*' },
				{ blankLine: 'always', prev: '*', next: blocks },
				{ blankLine: 'always', prev: ['const', 'let', 'var'], next: '*' },
				{ blankLine: 'any', prev: ['const', 'let', 'var'], next: ['const', 'let', 'var'] },
				{ blankLine: 'always', prev: '*', next: 'return' },
			],
		},
	},
);
