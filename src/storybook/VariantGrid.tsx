import type { ReactNode } from 'react'

/**
 * The table an all-variants sheet lays a component's matrix out in (STORYBOOK.md).
 * Mobile-first: stacks vertically below `sm`, normal table at `sm`+.
 */
export interface VariantGridProps {
  children: ReactNode
}

export const VariantGrid = ({ children }: VariantGridProps) => (
  <div className="overflow-x-auto">
    <table className="min-w-full sm:table">{children}</table>
  </div>
)

/**
 * ⚠ The looser padding on a touch screen is the 44px tap floor, not spacing taste (#432): a
 * matrix packs demo controls tightly enough that their own tap areas overlap, and each cell
 * but the last then answers across less than 44px. These pages are read on a phone like any
 * other, so the grid takes the floor rather than an exemption from the gate.
 */
const cellPadding = 'px-2 sm:px-3 py-1.5 sm:py-2 pointer-coarse:px-3 pointer-coarse:py-3'

export interface VariantGridHeaderProps {
  children: ReactNode
}

export const VariantGridHeader = ({ children }: VariantGridHeaderProps) => (
  <thead className="hidden sm:table-header-group">{children}</thead>
)

export interface VariantGridHeaderRowProps {
  children: ReactNode
}

export const VariantGridHeaderRow = ({ children }: VariantGridHeaderRowProps) => <tr>{children}</tr>

export interface VariantGridHeaderCellProps {
  children?: ReactNode
  colSpan?: number
  /** Size variant for header cells */
  size?: 'primary' | 'secondary'
}

export const VariantGridHeaderCell = ({
  children,
  colSpan,
  size = 'primary',
}: VariantGridHeaderCellProps) => {
  const className =
    size === 'primary'
      ? `${cellPadding} text-center text-sm sm:text-base font-semibold text-gray-11`
      : `${cellPadding} text-center text-xs sm:text-sm font-medium text-gray-11`

  // The corner cell above a column of row labels names nothing, and a header cell with no text
  // is a header a screen reader announces as empty. Plain `<td>` is what a corner is.
  if (children == null) return <td className={className} colSpan={colSpan} />

  return (
    <th className={className} colSpan={colSpan} scope="col">
      {children}
    </th>
  )
}

export interface VariantGridBodyProps {
  children: ReactNode
}

export const VariantGridBody = ({ children }: VariantGridBodyProps) => (
  <tbody className="block sm:table-row-group">{children}</tbody>
)

export interface VariantGridRowProps {
  children: ReactNode
}

export const VariantGridRow = ({ children }: VariantGridRowProps) => (
  <tr className="mb-4 block border-b pb-4 sm:mb-0 sm:table-row sm:border-b-0 sm:pb-0">
    {children}
  </tr>
)

export interface VariantGridCellProps {
  children?: ReactNode
  /** Whether this is a row label cell */
  isLabel?: boolean
}

export const VariantGridCell = ({ children, isLabel = false }: VariantGridCellProps) => {
  const className = isLabel
    ? `block sm:table-cell ${cellPadding} text-xs sm:text-sm font-semibold sm:font-medium text-gray-11`
    : `block sm:table-cell ${cellPadding} text-start sm:text-center`

  return (
    <td className={className}>
      <div className="sm:flex sm:justify-center">{children}</div>
    </td>
  )
}
