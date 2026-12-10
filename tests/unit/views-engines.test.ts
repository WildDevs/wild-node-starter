import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { createDotViewEngine } from '../../src/adapters/view/dot/index.js';
import { createEjsViewEngine } from '../../src/adapters/view/ejs/index.js';
import { createEtaViewEngine } from '../../src/adapters/view/eta/index.js';
import { createJsxViewEngine } from '../../src/adapters/view/jsx/index.js';
import { createTwigViewEngine } from '../../src/adapters/view/twig/index.js';
import type { ViewPort } from '../../src/core/ports/view.js';
import { viewComponents } from '../../src/views/jsx/registry.js';

/**
 * Every engine renders the real demo templates (header, footer, loops) from
 * the repository, so the shipped views cannot silently drift.
 */

const data = {
  title: 'Engine Test',
  brand: 'Wild Node Starter',
  year: 2026,
  engine: 'test',
  intro: 'Intro text',
  features: ['alpha', 'beta'],
};

const engines: ReadonlyArray<{ name: string; engine: ViewPort }> = [
  { name: 'ejs', engine: createEjsViewEngine({ viewsDir: path.resolve('views/ejs') }) },
  { name: 'eta', engine: createEtaViewEngine({ viewsDir: path.resolve('views/eta') }) },
  { name: 'twig', engine: createTwigViewEngine({ viewsDir: path.resolve('views/twig') }) },
  { name: 'dot', engine: createDotViewEngine({ viewsDir: path.resolve('views/dot') }) },
  { name: 'jsx', engine: createJsxViewEngine({ components: viewComponents }) },
];

describe('view engines', () => {
  for (const { name, engine } of engines) {
    it(`${name} renders home with layout and features`, async () => {
      const html = await engine.render('home', data);
      expect(html).toContain('<!doctype html>');
      expect(html).toContain('<header');
      expect(html).toContain('<footer');
      expect(html).toContain('Engine Test');
      expect(html).toContain('alpha');
      expect(html).toContain('beta');
    });

    it(`${name} renders the about page`, async () => {
      const html = await engine.render('about', data);
      expect(html).toContain('Intro text');
      expect(html).toMatch(/Edit (views\/|src\/views\/)/);
    });
  }

  it('jsx rejects unknown templates', async () => {
    const jsx = createJsxViewEngine({ components: viewComponents });
    await expect(jsx.render('missing', data)).rejects.toThrow('view not registered');
  });
});
