import assert from 'node:assert/strict';
import test from 'node:test';
import { themeKey, normalizeTheme, readTheme } from '../src/ui-theme.ts';

test('adjusts only known color roles and keeps light and dark values separate', () => {
  const theme = normalizeTheme({ mode: 'dark', colors: {
    light: { 'topbar-bg': '#AbC', 'sidebar-bg': 'url(example)' },
    dark: { 'sidebar-bg': '#113355', 'unknown-role': '#ffffff' },
  } });
  assert.deepEqual(theme, {
    mode: 'dark', colors: { light: { 'topbar-bg': '#aabbcc' }, dark: { 'sidebar-bg': '#113355' } },
  });
});

test('keeps per-account preferences separate and falls back if storage is unavailable or invalid', () => {
  assert.notEqual(themeKey('A'), themeKey('a'));
  assert.notEqual(themeKey('A'), themeKey());
  const storage = { getItem(key) {
    return key === themeKey('A') ? '{"mode":"dark","colors":{"dark":{"panel":"#222"}}}' : '{';
  } };
  assert.equal(readTheme(storage,themeKey('A')).colors.dark.panel,'#222222');
  assert.deepEqual(readTheme(storage,themeKey('B')),normalizeTheme());
  assert.deepEqual(readTheme({getItem(){throw Error();}},themeKey('A')),normalizeTheme());
});
