import {
  type ColumnDef,
  type RowData,
  type SortingState,
  columnFilteringFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_basic,
  sortFn_text,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Pencil, Search, Trash2 } from 'lucide-react'
import { type ReactNode, useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button, IconButton } from './Button'

export const features = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  filteredRowModel: createFilteredRowModel(),
  filterFns: { includesString: filterFn_includesString },
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { text: sortFn_text, basic: sortFn_basic },
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
})

export type Features = typeof features
export type Column<T extends RowData> = ColumnDef<Features, T, unknown>

export const PAGE_SIZE = 50

/** `name` or `-name` (descending), comma-separated, as kept in the address. */
export function parseSort(text: string | null, fallback: SortingState): SortingState {
  if (!text) return fallback
  return text
    .split(',')
    .filter(Boolean)
    .map((part) => ({ id: part.replace(/^-/, ''), desc: part.startsWith('-') }))
}

export function sortToText(sorting: SortingState): string {
  return sorting.map((s) => (s.desc ? `-${s.id}` : s.id)).join(',')
}

type DataTableProps<T extends RowData & { id: number }> = {
  data: T[]
  columns: Column<T>[]
  /** The columns the search box looks in. */
  searchColumns: string[]
  searchLabel: string
  defaultSort: SortingState
  /** The record's page, for row clicks. */
  rowHref: (row: T) => string
  rowName: (row: T) => string
  onEdit: (row: T) => void
  onDelete: (row: T) => void
  /** "No contacts yet. Add the first one." */
  emptyMessage: string
  /** `No contacts match "acme".` */
  noMatchMessage: (query: string) => string
  /** Shown above the table beside the search box, such as a filter. */
  toolbar?: ReactNode
  loading?: boolean
}

/** A table with search, sortable headings, pages of 50 and Edit and Delete on each row (spec 3.7). */
export function DataTable<T extends RowData & { id: number }>({
  data,
  columns,
  searchColumns,
  searchLabel,
  defaultSort,
  rowHref,
  rowName,
  onEdit,
  onDelete,
  emptyMessage,
  noMatchMessage,
  toolbar,
  loading = false,
}: DataTableProps<T>) {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()

  const query = params.get('q') ?? ''
  const sorting = useMemo(() => parseSort(params.get('sort'), defaultSort), [params, defaultSort])
  const pageIndex = Math.max(0, Number(params.get('page') ?? '1') - 1) || 0

  const update = (changes: Record<string, string | null>) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const [key, value] of Object.entries(changes)) {
          if (value === null || value === '') next.delete(key)
          else next.set(key, value)
        }
        return next
      },
      { replace: true },
    )
  }

  const searchable = useMemo(() => new Set(searchColumns), [searchColumns])

  const table = useTable({
    features,
    columns,
    data,
    getRowId: (row) => String(row.id),
    state: { sorting, globalFilter: query, pagination: { pageIndex, pageSize: PAGE_SIZE } },
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater
      update({ sort: sortToText(next), page: null })
    },
    onGlobalFilterChange: () => {},
    onPaginationChange: (updater) => {
      const next = typeof updater === 'function' ? updater({ pageIndex, pageSize: PAGE_SIZE }) : updater
      update({ page: next.pageIndex > 0 ? String(next.pageIndex + 1) : null })
    },
    globalFilterFn: 'includesString',
    getColumnCanGlobalFilter: (column) => searchable.has(column.id),
    enableSortingRemoval: false,
    enableMultiSort: false,
    isMultiSortEvent: () => false,
    autoResetPageIndex: false,
  })

  const filteredCount = table.getFilteredRowModel().rows.length
  const rows = table.getRowModel().rows
  const pageCount = table.getPageCount()

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <label className="relative block w-[320px]">
          <span className="sr-only">{searchLabel}</span>
          <Search
            size={16}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => update({ q: event.target.value, page: null })}
            placeholder={searchLabel}
            className="h-10 w-full rounded-control bg-panel pr-3 pl-9 text-[14px] ring-1 ring-field ring-inset placeholder:text-ink-muted focus:ring-2 focus:ring-focus focus:outline-none"
          />
        </label>
        {toolbar}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[14px]">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id} className="border-b border-hair">
                {group.headers.map((header) => {
                  const sorted = header.column.getIsSorted()
                  const align = (header.column.columnDef.meta as { align?: 'right' } | undefined)?.align
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined}
                      className={`px-3 py-2.5 text-[12px] font-medium whitespace-nowrap text-ink-muted ${align === 'right' ? 'text-right' : ''}`}
                    >
                      {header.column.getCanSort() ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className={`inline-flex items-center gap-1 rounded hover:text-ink ${sorted ? 'text-ink' : ''}`}
                        >
                          <table.FlexRender header={header} />
                          {sorted === 'asc' && <ArrowUp size={13} aria-hidden="true" />}
                          {sorted === 'desc' && <ArrowDown size={13} aria-hidden="true" />}
                        </button>
                      ) : (
                        <table.FlexRender header={header} />
                      )}
                    </th>
                  )
                })}
                <th scope="col" className="w-[84px] px-3 py-2.5">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            ))}
          </thead>
          <tbody>
            {rows.map((row) => {
              const record = row.original
              const href = rowHref(record)
              return (
                <tr
                  key={row.id}
                  onClick={(event) => {
                    if ((event.target as HTMLElement).closest('a,button')) return
                    navigate(href)
                  }}
                  className="cursor-pointer border-b border-hair last:border-b-0 hover:bg-soft"
                >
                  {row.getAllCells().map((cell, index) => {
                    const align = (cell.column.columnDef.meta as { align?: 'right' } | undefined)?.align
                    return (
                      <td key={cell.id} className={`px-3 py-2.5 align-middle ${align === 'right' ? 'text-right' : ''}`}>
                        {index === 0 ? (
                          <Link to={href} className="font-semibold text-ink hover:underline">
                            <table.FlexRender cell={cell} />
                          </Link>
                        ) : (
                          <table.FlexRender cell={cell} />
                        )}
                      </td>
                    )
                  })}
                  <td className="px-3 py-1.5 text-right whitespace-nowrap">
                    <IconButton label={`Edit ${rowName(record)}`} onClick={() => onEdit(record)}>
                      <Pencil size={15} aria-hidden="true" />
                    </IconButton>
                    <IconButton label={`Delete ${rowName(record)}`} tone="danger" onClick={() => onDelete(record)}>
                      <Trash2 size={15} aria-hidden="true" />
                    </IconButton>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {!loading && data.length === 0 && <p className="m-0 py-10 text-center text-ink-muted">{emptyMessage}</p>}
      {!loading && data.length > 0 && filteredCount === 0 && (
        <p className="m-0 py-10 text-center text-ink-muted">{noMatchMessage(query)}</p>
      )}

      {pageCount > 1 && (
        <div className="mt-4 flex items-center justify-end gap-3 text-[13px] text-ink-muted">
          <span className="mono">
            {pageIndex * PAGE_SIZE + 1}–{Math.min((pageIndex + 1) * PAGE_SIZE, filteredCount)} of {filteredCount}
          </span>
          <Button
            size="sm"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
            icon={<ChevronLeft size={15} aria-hidden="true" />}
          >
            Previous
          </Button>
          <Button size="sm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>
            Next
            <ChevronRight size={15} aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  )
}
