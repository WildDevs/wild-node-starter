import type { JSX } from 'preact';

export interface FooterProps {
  readonly brand: string;
  readonly year: number;
  readonly engine: string;
}

export function Footer(props: FooterProps): JSX.Element {
  return (
    <footer class="site-footer">
      <p>
        &copy; {props.year} {props.brand}. Rendered with {props.engine}.
      </p>
    </footer>
  );
}
