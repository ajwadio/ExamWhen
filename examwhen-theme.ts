import {defineTheme} from '@astryxdesign/core/theme';
import {neutralTheme} from '@astryxdesign/theme-neutral/built';

export const examWhenTheme = defineTheme({
  name: 'examwhen',
  extends: neutralTheme,
  tokens: {
    '--color-background-body': ['#faf7f5', '#171616'],
    '--color-background-surface': ['#ffffff', '#201e1e'],
    '--color-text-primary': ['#281e1c', '#f4efea'],
    '--color-text-secondary': ['#6c5650', '#b6aaa5'],
    '--color-border': ['#d6c8c1', '#3b3432'],
    '--color-accent': '#541212',
    '--color-accent-muted': ['#f3e1dd', '#302021'],
    '--color-on-accent': '#f4efea',
    '--color-text-accent': ['#541212', '#e7b8a8'],
    '--color-icon-accent': ['#541212', '#e7b8a8'],
    '--radius-element': '0.75rem',
  },
  localTokens: {
    '--ew-hover': 'light-dark(#f7ece7, #292322)',
    '--ew-edge': 'light-dark(#af8375, #6b4b44)',
    '--ew-shadow': 'rgba(0, 0, 0, 0.2)',
    '--ew-selected': '#3c2423',
    '--ew-selected-gradient': 'linear-gradient(135deg, #3c2423, #541212)',
    '--ew-ease': 'cubic-bezier(0.16, 1, 0.3, 1)',
  },
});
