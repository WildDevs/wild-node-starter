import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { createEjsViewEngine } from '../../src/adapters/view/ejs/index.js';
import { createTestApp } from '../helpers/test-app.js';

/**
 * HTML demo site through the ViewPort: pages render with layout, keep
 * text/html, and unknown routes still answer with problem+json.
 */

const view = {
  engine: 'ejs',
  port: createEjsViewEngine({ viewsDir: path.resolve('views/ejs') }),
};

describe('demo pages', () => {
  it('renders home as HTML with header and footer', async () => {
    const app = await createTestApp({ view });
    try {
      const response = await app.server.inject({ method: 'GET', url: '/' });
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('text/html');
      expect(response.headers['content-security-policy']).toContain("script-src 'none'");
      expect(response.body).toContain('<header');
      expect(response.body).toContain('<footer');
      expect(response.body).toContain('What is included');
      expect(response.body).toContain('<link rel="stylesheet" href="/assets/styles.css">');
      expect(response.body).not.toContain('<style');
      expect(response.body).not.toContain(' style=');
      expect(response.body).not.toContain('<script');
    } finally {
      await app.db.close();
    }
  });

  it('serves the demo stylesheet for the strict CSP', async () => {
    const app = await createTestApp({ view });
    try {
      const response = await app.server.inject({ method: 'GET', url: '/assets/styles.css' });
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('text/css');
      expect(response.body).toContain('.site-header');
    } finally {
      await app.db.close();
    }
  });

  it('renders the about page', async () => {
    const app = await createTestApp({ view });
    try {
      const response = await app.server.inject({ method: 'GET', url: '/about' });
      expect(response.status).toBe(200);
      expect(response.body).toContain('About');
      expect(response.body).toMatch(/Edit (views\/|src\/views\/)/);
    } finally {
      await app.db.close();
    }
  });

  it('keeps problem+json for unknown routes', async () => {
    const app = await createTestApp({ view });
    try {
      const response = await app.server.inject({ method: 'GET', url: '/missing' });
      expect(response.status).toBe(404);
      expect(response.headers['content-type']).toContain('application/problem+json');
    } finally {
      await app.db.close();
    }
  });
});
