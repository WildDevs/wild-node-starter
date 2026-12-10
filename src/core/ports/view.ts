/**
 * View port. Routes ask for rendered HTML by template name; engines live in
 * src/adapters/view. The port carries no engine specifics (no layout syntax,
 * no file conventions beyond the adapter's own).
 */

export type ViewData = Readonly<Record<string, unknown>>;

export interface ViewPort {
  render(template: string, data: ViewData): Promise<string>;
}
