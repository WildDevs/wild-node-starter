/**
 * Stylesheet for the demo pages. Served from a route so the strict CSP can
 * use style-src 'self' without inline style blocks or style attributes.
 */

export const DEMO_STYLES = `:root { color-scheme: dark; --bg:#0f1115; --fg:#e6e6e6; --accent:#7dd3fc; --line:#2a2f3a; }
* { box-sizing: border-box; }
body { margin:0; font-family: system-ui, sans-serif; background:var(--bg); color:var(--fg); line-height:1.6; }
.site-header { display:flex; align-items:center; justify-content:space-between; padding:1rem 2rem; border-bottom:1px solid var(--line); }
.site-header .brand { color:var(--accent); font-weight:700; text-decoration:none; }
.site-header nav a { color:var(--fg); margin-left:1rem; text-decoration:none; }
main { max-width:56rem; margin:0 auto; padding:2rem; }
ul.features { padding-left:1.2rem; }
.site-footer { padding:1rem 2rem; border-top:1px solid var(--line); color:#9aa4b2; font-size:0.9rem; }
`;
