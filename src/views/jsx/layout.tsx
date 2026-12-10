import type { ComponentChildren, JSX } from 'preact';

import { Footer } from './footer.js';
import { Header } from './header.js';

/**
 * Page shell for the JSX demo: head, shared stylesheet, header and footer
 * components. Pages compose this layout with their own <section> content.
 */


export interface PageProps {
  readonly title: string;
  readonly brand: string;
  readonly year: number;
  readonly engine: string;
  readonly children: ComponentChildren;
}

export function Page(props: PageProps): JSX.Element {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{props.title}</title>
        <link rel="stylesheet" href="/assets/styles.css" />
      </head>
      <body>
        <Header brand={props.brand} />
        <main>{props.children}</main>
        <Footer brand={props.brand} year={props.year} engine={props.engine} />
      </body>
    </html>
  );
}
