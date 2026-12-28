import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
describe('Tailwind incremental migration', () => {
 const css = readFileSync(process.cwd() + '/src/styles/main.css', 'utf8').replace(/\r\n/g, '\n');
 it('loads theme and utilities without changing the existing reset', () => {
  expect(css).toContain('tailwindcss/theme.css');
  expect(css).toContain('tailwindcss/utilities.css');
  expect(css).not.toContain('tailwindcss/preflight.css');
  expect(css).not.toMatch(/@import ["']tailwindcss["']/);
 });
 it('preserves all existing declarations, selectors, tokens and breakpoints', () => {
  const mappings: Record<string, string> = {
   'tw:flex': 'display: flex;', 'tw:grid': 'display: grid;',
   'tw:flex-col': 'flex-direction: column;', 'tw:flex-wrap': 'flex-wrap: wrap;',
   'tw:justify-between': 'justify-content: space-between;',
   'tw:justify-center': 'justify-content: center;',
   'tw:items-center': 'align-items: center;', 'tw:items-start': 'align-items: flex-start;',
  };
  const body = css.slice(css.indexOf(':root {'));
  const expanded = body.replace(/@apply ([\w:-]+);/g, (_, utility: string) => {
   expect(mappings[utility]).toBeDefined(); return mappings[utility];
  });
  expect((body.match(/@apply /g) || []).length).toBe(98);
  expect(createHash('sha256').update(expanded).digest('hex')).toBe('b69ab3371eb0540d03c276c23dc6551b4ca1ab3fc3148bdd9e0aa7fcdb0039b5');
 });
});
