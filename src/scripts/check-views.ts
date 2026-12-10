import { createActiveViewEngine } from '../adapters/view/active.js';
import { loadConfig } from '../core/config/env.js';

/**
 * Renders the demo pages through the mounted engine. Used by CI to verify a
 * view profile after scaffolding (npm run views:check).
 */

const config = loadConfig();
const view = createActiveViewEngine({ viewsDir: config.viewsDir });
if (view === undefined) {
  console.error('views:check: no view engine is mounted in this project');
  process.exit(1);
}

const data = {
  title: 'Views check',
  brand: 'Wild Node Starter',
  year: new Date().getUTCFullYear(),
  engine: view.engine,
  intro: 'smoke',
  features: ['smoke'],
};

const [home, about] = await Promise.all([
  view.port.render('home', data),
  view.port.render('about', data),
]);
for (const [name, html] of [
  ['home', home],
  ['about', about],
] as const) {
  if (!html.includes('<header') || !html.includes('<footer')) {
    console.error(`views:check: ${name} is missing header or footer`);
    process.exit(1);
  }
}
console.log('views:check: home and about render with header and footer');
