import type { JSX } from 'preact';

import { Page } from './layout.js';

export interface HomeProps {
  readonly title: string;
  readonly brand: string;
  readonly year: number;
  readonly engine: string;
  readonly intro: string;
  readonly features: readonly string[];
}

export function Home(props: HomeProps): JSX.Element {
  return (
    <Page title={props.title} brand={props.brand} year={props.year} engine={props.engine}>
      <section class="hero">
        <h1>{props.title}</h1>
        <p>{props.intro}</p>
      </section>
      <section>
        <h2>What is included</h2>
        <ul class="features">
          {props.features.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>
      </section>
    </Page>
  );
}
