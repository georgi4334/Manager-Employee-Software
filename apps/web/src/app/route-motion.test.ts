import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// jsdom does no layout, so this guards the stylesheet itself: every page sits inside `.motion-route` (AppShell).
const css = readFileSync(resolve(__dirname, '../styles/globals.css'), 'utf8');
const rule = /\.motion-route\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';

describe('the page entrance', () => {
  it('leaves no transform behind, so position: fixed in a page stays on the screen', () => {
    // A kept transform (fill `both`/`forwards`) makes the page the containing block of fixed children: the inbox bulk
    // bar and the dashboard undo toast would sit at the bottom of the page instead of the viewport.
    expect(rule).toMatch(/animation:\s*motion-route\b[^;]*\bbackwards\b/);
    expect(rule).not.toMatch(/\b(both|forwards)\b/);
    expect(rule).not.toMatch(/\btransform\s*:/);
  });
});
