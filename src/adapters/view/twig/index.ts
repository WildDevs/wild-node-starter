import Twig from 'twig';

import type { ViewData, ViewPort } from '../../../core/ports/view.js';
import { composeView } from '../files.js';

/**
 * Twig adapter (twig 3) rendering synchronously. Templates use {{ value }}
 * and {% for %}; layout composition happens in files.ts.
 */

export class TwigViewEngine implements ViewPort {
  constructor(private readonly viewsDir: string) {}

  async render(template: string, data: ViewData): Promise<string> {
    const source = await composeView({ viewsDir: this.viewsDir, name: template, extension: 'twig' });
    return Twig.twig({ data: source }).render(data);
  }
}

export function createTwigViewEngine(options: { viewsDir: string }): ViewPort {
  return new TwigViewEngine(options.viewsDir);
}
