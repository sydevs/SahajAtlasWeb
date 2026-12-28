declare module 'virtual:sy-prop-controls' {
  /** Per component file beside a story file, keyed by its path without `.tsx` (`vite.config.ts`). */
  const table: Record<string, import('./prop-table').DeclaredProps>

  export default table
}
