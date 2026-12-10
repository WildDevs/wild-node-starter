import type { JSX } from 'preact';

import { Page } from './layout.js';

export interface AboutProps {
  readonly title: string;
  readonly brand: string;
  readonly year: number;
  readonly engine: string;
  readonly intro: string;
}

export function About(props: AboutProps): JSX.Element {
  return (
    <Page title={props.title} brand={props.brand} year={props.year} engine={props.engine}>
      <section>
        <h1>{props.title}</h1>
        <p>{props.intro}</p>
        <p>Edit src/views/jsx/ to change this page; header and footer are components.</p>
      </section>
    </Page>
  );
}
