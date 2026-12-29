import type { ReactNode } from 'react'

type Named = string | { name: string }

const nameOf = (item: Named) => (typeof item === 'string' ? item : item.name)

/**
 * ⚠ The looser padding on a touch screen is the 44px tap floor, not spacing taste (#432): a
 * matrix packs demo controls tightly enough that their own tap areas overlap, and each cell
 * but the last then answers across less than 44px. These pages are read on a phone like any
 * other, so the grid takes the floor rather than an exemption from the gate.
 */
const padding = 'px-2 sm:px-3 py-1.5 sm:py-2 pointer-coarse:px-3 pointer-coarse:py-3'
const headingCell = `${padding} text-center text-sm sm:text-base font-semibold text-gray-11`
const labelCell = `block sm:table-cell ${padding} text-xs sm:text-sm font-semibold sm:font-medium text-gray-11`
const valueCell = `block sm:table-cell ${padding} text-start sm:text-center`

export interface VariantGridProps<Row extends Named, Column extends Named> {
  /** One row per value of the first setting, labelled by its name. */
  rows: readonly Row[]
  /** One column per value of the second setting, headed by its name. */
  columns: readonly Column[]
  /** A row's label, where its name alone does not say enough. */
  label?: (row: Row) => ReactNode
  /** A column's heading, where its name is not what to show. */
  heading?: (column: Column) => ReactNode
  /** The component, drawn where a row and a column cross. */
  children: (row: Row, column: Column) => ReactNode
}

/**
 * The table a `Matrix` story lays two crossed settings out in (STORYBOOK.md). It stacks below
 * `sm`, where the column headings give way to one labelled block per row.
 */
export function VariantGrid<Row extends Named, Column extends Named>({
  rows,
  columns,
  label,
  heading,
  children,
}: VariantGridProps<Row, Column>) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full sm:table">
        <thead className="hidden sm:table-header-group">
          <tr>
            {/* The corner names nothing, and a header cell with no text is announced as empty. */}
            <td className={headingCell} />
            {columns.map((column) => (
              <th key={nameOf(column)} className={headingCell} scope="col">
                {heading ? heading(column) : nameOf(column)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="block sm:table-row-group">
          {rows.map((row) => (
            <tr
              key={nameOf(row)}
              className="mb-4 block border-b pb-4 sm:mb-0 sm:table-row sm:border-b-0 sm:pb-0"
            >
              <td className={labelCell}>
                <div className="sm:flex sm:justify-center">{label ? label(row) : nameOf(row)}</div>
              </td>
              {columns.map((column) => (
                <td key={nameOf(column)} className={valueCell}>
                  <div className="sm:flex sm:justify-center">{children(row, column)}</div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
