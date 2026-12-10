import type { JSX } from 'preact';

export interface HeaderProps {
  readonly brand: string;
}

export function Header(props: HeaderProps): JSX.Element {
  return (
    <header class="site-header">
      <a class="brand" href="/">
        {props.brand}
      </a>
      <nav>
        <a href="/">Home</a>
        <a href="/about">About</a>
      </nav>
    </header>
  );
}
