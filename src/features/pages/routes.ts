import type { ViewPort } from '../../core/ports/view.js';
import { defineRoute, type RouteDefinition } from '../../core/ports/http.js';
import { DEMO_STYLES } from './styles.js';

/**
 * Demo site: HTML pages rendered through the ViewPort. The controller builds
 * the view model and picks the template; layout and escaping belong to the
 * engine adapter.
 */

export interface PagesDependencies {
  readonly view: ViewPort;
  readonly brand: string;
  readonly engine: string;
}

const FEATURES: readonly string[] = [
  'TypeScript strict with native ESM',
  'Fastify 5 or Express 5 behind one typed HTTP port',
  'Five database adapters: Sequelize, Kysely, Drizzle, TypeORM, Prisma',
  'Cookie sessions and RBAC (opt-in)',
  'problem+json errors and generated OpenAPI',
  'Ports and adapters with feature slices',
  'CI, Docker and native PM2 deployment',
];

function htmlResponse(html: string): {
  status: number;
  headers: Record<string, string>;
  body: string;
} {
  return {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8' },
    body: html,
  };
}

export function pagesRoutes(dependencies: PagesDependencies): RouteDefinition[] {
  const year = (): number => new Date().getUTCFullYear();

  const base = {
    brand: dependencies.brand,
    engine: dependencies.engine,
    year: year(),
    features: FEATURES,
  };

  return [
    defineRoute({
      method: 'GET',
      path: '/assets/styles.css',
      handler: () => ({
        status: 200,
        headers: {
          'content-type': 'text/css; charset=utf-8',
          'cache-control': 'public, max-age=3600',
        },
        body: DEMO_STYLES,
      }),
    }),
    defineRoute({
      method: 'GET',
      path: '/',
      handler: async () => {
        const html = await dependencies.view.render('home', {
          ...base,
          title: `${dependencies.brand} - Home`,
          intro: 'A production-shaped starting point: strict TypeScript, ports and adapters, RBAC and tests.',
        });
        return htmlResponse(html);
      },
    }),
    defineRoute({
      method: 'GET',
      path: '/about',
      handler: async () => {
        const html = await dependencies.view.render('about', {
          ...base,
          title: `${dependencies.brand} - About`,
          intro: 'This demo page proves that the view engine is wired through the composition point.',
        });
        return htmlResponse(html);
      },
    }),
  ];
}
