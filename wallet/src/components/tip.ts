/**
 * Props for any element that should explain itself. `aria-description` gives screen readers
 * the same text the tooltip shows, without touching the accessible name. Plain module, so a
 * server component can call it too.
 */
export function tip(text: string): Record<string, string> {
  return { 'data-tip': text, 'aria-description': text };
}
