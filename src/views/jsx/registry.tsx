import type { ViewComponents, ViewProps } from '../../adapters/view/jsx/index.js';
import { About } from './about.js';
import { Home } from './home.js';

/**
 * Maps template names to JSX page components. Props arrive as a plain record
 * from the view port, so the wrappers narrow them at this boundary.
 */

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function year(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : new Date().getUTCFullYear();
}

function strings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === 'string');
}

export const viewComponents: ViewComponents = {
  home: (props: ViewProps) => (
    <Home
      title={text(props['title'])}
      brand={text(props['brand'])}
      year={year(props['year'])}
      engine={text(props['engine'])}
      intro={text(props['intro'])}
      features={strings(props['features'])}
    />
  ),
  about: (props: ViewProps) => (
    <About
      title={text(props['title'])}
      brand={text(props['brand'])}
      year={year(props['year'])}
      engine={text(props['engine'])}
      intro={text(props['intro'])}
    />
  ),
};
