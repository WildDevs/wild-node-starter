import { Eta } from 'eta';

import type { ViewData, ViewPort } from '../../../core/ports/view.js';
import { composeView } from '../files.js';

/**
 * Eta adapter (eta 4, escaping on). Templates use the `it` context:
 * <%= it.title %>. Same layout composition as the other file engines.
 */

export class EtaViewEngine implements ViewPort {
  private readonly eta = new Eta({ autoEscape: true });

  constructor(private readonly viewsDir: string) {}

  async render(template: string, data: ViewData): Promise<string> {
    const source = await composeView({ viewsDir: this.viewsDir, name: template, extension: 'eta' });
    return this.eta.renderString(source, data);
  }
}

export function createEtaViewEngine(options: { viewsDir: string }): ViewPort {
  return new EtaViewEngine(options.viewsDir);
}
