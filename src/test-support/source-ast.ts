import ts from 'typescript'

import { memo, readSource } from './source-tree'

// A module of its own so that importing the walk never loads `typescript`: most specs that
// inventory `src/` read raw text and have no parse to pay for. Count them rather than quoting a
// figure.

/**
 * Where a node sits, for a failure message a reader can click.
 *
 * ⚠ `getStart`'s source-file argument is optional only because `parseSource` sets parent nodes.
 * A node parsed without them throws without it, so every caller here passes one.
 */
export const at = (source: ts.SourceFile, node: ts.Node, label: string): string => {
  const { line } = source.getLineAndCharacterOfPosition(node.getStart(source))

  return `${source.fileName}:${line + 1} ${label}`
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
