import { readFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Layout composition shared by the file-based engines (ejs, eta, twig, doT):
 * partials/header.<ext>, <name>.<ext> and partials/footer.<ext> are read and
 * concatenated, then rendered by the engine. Keeping composition here makes
 * every engine behave identically and keeps demos small.
 */

export interface ComposeViewOptions {
  readonly viewsDir: string;
  readonly name: string;
  readonly extension: string;
}

export async function composeView(options: ComposeViewOptions): Promise<string> {
  const read = (relative: string): Promise<string> =>
    readFile(path.join(options.viewsDir, relative), 'utf8');

  const [header, body, footer] = await Promise.all([
    read(path.join('partials', `header.${options.extension}`)),
    read(`${options.name}.${options.extension}`),
    read(path.join('partials', `footer.${options.extension}`)),
  ]);

  return `${header}\n${body}\n${footer}`;
}
