import type { ViewPort } from '../../core/ports/view.js';

/**
 * Composition seam for the view layer. This file is rewritten by
 * scripts/mount.mjs when a profile selects a view engine. Without views it
 * returns undefined and the page routes stay unmounted.
 */

export interface ActiveView {
  readonly engine: string;
  readonly port: ViewPort;
}

export interface ActiveViewOptions {
  readonly viewsDir: string;
}

export function createActiveViewEngine(_options: ActiveViewOptions): ActiveView | undefined {
  return undefined;
}
