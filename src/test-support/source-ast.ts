import ts from 'typescript'

import { memo, readSource } from './source-tree'

// A module of its own so that importing the walk never loads `typescript`: most specs that
// inventory `src/` read raw text and have no parse to pay for. Count them rather than quoting a
// figure — this comment carried a stale one for as long as it named two.

/**
 * Where a node sits, for a failure message a reader can click.
 *
 * ⚠ Two corrections every caller would otherwise restate: the line index is zero-based, and
 * `getStart` needs the source file because `parseSource` builds with `setParentNodes`.
 */
export const at = (source: ts.SourceFile, node: ts.Node, label?: string): string => {
  const { line } = source.getLineAndCharacterOfPosition(node.getStart(source))

  return `${source.fileName}:${line + 1}${label ? ` ${label}` : ''}`
}

/** One module's AST. `path` is relative to `src/`. */
export const parseSource = memo((path) =>
  ts.createSourceFile(
    path,
    readSource(path),
    ts.ScriptTarget.Latest,
    true,
    path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  ),
)
