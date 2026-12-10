import dot from 'dot';

import type { ViewData, ViewPort } from '../../../core/ports/view.js';
import { composeView } from '../files.js';

/**
 * doT adapter. Templates use {{=it.title}} and {{~it.items :item}}; layout
 * composition happens in files.ts before the template is compiled.
 */

export class DotViewEngine implements ViewPort {
  constructor(private readonly viewsDir: string) {}

  async render(template: string, data: ViewData): Promise<string> {
    const source = await composeView({ viewsDir: this.viewsDir, name: template, extension: 'dot' });
    return dot.template(source)(data);
  }
}

export function createDotViewEngine(options: { viewsDir: string }): ViewPort {
  return new DotViewEngine(options.viewsDir);
}
