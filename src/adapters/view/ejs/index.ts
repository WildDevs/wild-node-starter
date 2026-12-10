import ejs from 'ejs';

import type { ViewData, ViewPort } from '../../../core/ports/view.js';
import { composeView } from '../files.js';

/**
 * EJS adapter (ejs 7). Templates live in <viewsDir>/*.ejs with
 * partials/header.ejs and partials/footer.ejs.
 */

export class EjsViewEngine implements ViewPort {
  constructor(private readonly viewsDir: string) {}

  async render(template: string, data: ViewData): Promise<string> {
    const source = await composeView({ viewsDir: this.viewsDir, name: template, extension: 'ejs' });
    return ejs.render(source, data);
  }
}

export function createEjsViewEngine(options: { viewsDir: string }): ViewPort {
  return new EjsViewEngine(options.viewsDir);
}
