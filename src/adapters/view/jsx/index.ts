import { h, type ComponentType } from 'preact';
import { renderToString } from 'preact-render-to-string';

import type { ViewData, ViewPort } from '../../../core/ports/view.js';

/**
 * JSX adapter: pages are preact components compiled by tsc (src/views/jsx).
 * The registry maps template names to components; partials are ordinary
 * components imported by the pages.
 */

export type ViewProps = Readonly<Record<string, unknown>>;
export type ViewComponent = ComponentType<ViewProps>;
export type ViewComponents = Readonly<Record<string, ViewComponent>>;

export class JsxViewEngine implements ViewPort {
  constructor(private readonly components: ViewComponents) {}

  render(template: string, data: ViewData): Promise<string> {
    const component = this.components[template];
    if (component === undefined) {
      return Promise.reject(new Error(`view not registered: ${template}`));
    }
    return Promise.resolve(`<!doctype html>\n${renderToString(h(component, data))}`);
  }
}

export function createJsxViewEngine(options: { components: ViewComponents }): ViewPort {
  return new JsxViewEngine(options.components);
}
