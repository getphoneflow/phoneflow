import {
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  filterFn_includesString,
  rowPaginationFeature,
  tableFeatures,
  useTable,
} from "@tanstack/react-table"
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  PlusIcon,
  SearchIcon,
} from "lucide-react"
import { useState } from "react"

import type {
  UpdateWebhookRequest,
  WebhookListResponse,
  WebhookResponse,
} from "@workspace/shared/api/webhooks/types"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@workspace/ui/components/input-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { toast } from "@workspace/ui/components/sonner"
import { Switch } from "@workspace/ui/components/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"
import { WebhookDialog } from "@/components/settings/webhooks/webhook-dialog"
import { WebhookRowActions } from "@/components/settings/webhooks/webhook-row-actions"
import { agentsListQueryOptions } from "@/lib/agents"
import { api } from "@/lib/api"
import { useCheckPermission } from "@/lib/auth/permissions"
import { useTranslation } from "@/lib/i18n"

const features = tableFeatures({
  columnFilteringFeature,
  rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns: { includesString: filterFn_includesString },
})

function columnClass(columnId: string) {
  if (columnId === "name") {
    return "max-w-80 align-middle"
  }
  if (columnId === "agents") {
    return "align-middle whitespace-normal text-muted-foreground"
  }
  if (columnId === "actions") {
    return "w-0 align-middle"
  }
  return "align-middle"
}

function EnabledSwitch({ webhook }: { webhook: WebhookResponse }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const canUpdate = useCheckPermission({ webhook: ["update"] })

  const toggle = useMutation({
    mutationFn: (enabled: boolean) =>
      api.patch<WebhookResponse, UpdateWebhookRequest>(
        `/webhooks/${webhook.id}`,
        { body: { enabled } }
      ),
    onSuccess: (updated) => {
      toast.success(
        t(
          updated.enabled
            ? "components.settings.webhooks.webhooks_table.toasts.enabled"
            : "components.settings.webhooks.webhooks_table.toasts.disabled",
          { name: updated.name }
        )
      )
      queryClient.invalidateQueries({ queryKey: ["webhooks"] })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  return (
    <Switch
      checked={toggle.isPending ? toggle.variables : webhook.enabled}
      disabled={!canUpdate || toggle.isPending}
      onCheckedChange={(enabled) => toggle.mutate(enabled)}
      aria-label={t("components.settings.webhooks.webhooks_table.toggle", {
        name: webhook.name,
      })}
    />
  )
}

export function WebhooksTable() {
  const { t } = useTranslation()
  const { data } = useSuspenseQuery({
    queryKey: ["webhooks"],
    queryFn: () => api.get<WebhookListResponse>("/webhooks"),
  })
  const agents = useQuery(agentsListQueryOptions())
  const canCreate = useCheckPermission({ webhook: ["create"] })
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<WebhookResponse>()

  const agentNames = new Map(
    (agents.data ?? []).map((agent) => [agent.id, agent.name])
  )

  const columnHelper = createColumnHelper<typeof features, WebhookResponse>()
  const columns = columnHelper.columns([
    columnHelper.accessor("name", {
      header: () =>
        t("components.settings.webhooks.webhooks_table.columns.name"),
      filterFn: "includesString",
      cell: ({ row }) => (
        <>
          <div className="font-medium">{row.original.name}</div>
          <div className="truncate font-mono text-xs text-muted-foreground">
            {row.original.url}
          </div>
        </>
      ),
    }),
    columnHelper.accessor("events", {
      header: () =>
        t("components.settings.webhooks.webhooks_table.columns.events"),
      cell: ({ getValue }) => (
        <div className="flex flex-wrap gap-1">
          {getValue().map((event) => (
            <Badge key={event} variant="outline" className="font-mono">
              {event}
            </Badge>
          ))}
        </div>
      ),
    }),
    columnHelper.accessor("agentIds", {
      id: "agents",
      header: () =>
        t("components.settings.webhooks.webhooks_table.columns.agents"),
      cell: ({ getValue }) => {
        const agentIds = getValue()
        if (!agentIds) {
          return t("components.settings.webhooks.webhooks_table.all_agents")
        }
        return agentIds.map((id) => agentNames.get(id) ?? "—").join(", ")
      },
    }),
    columnHelper.display({
      id: "enabled",
      header: () =>
        t("components.settings.webhooks.webhooks_table.columns.enabled"),
      cell: ({ row }) => <EnabledSwitch webhook={row.original} />,
    }),
    columnHelper.display({
      id: "actions",
      header: "",
      cell: ({ row }) => (
        <WebhookRowActions
          webhook={row.original}
          onEdit={() => {
            setEditing(row.original)
            setDialogOpen(true)
          }}
        />
      ),
    }),
  ])

  const table = useTable({
    features,
    data,
    columns,
    getRowId: (row) => row.id,
  })

  return (
    <div>
      <div className="mb-5 flex items-center justify-between gap-4">
        <InputGroup className="max-w-xs">
          <InputGroupInput
            value={(table.getColumn("name")?.getFilterValue() as string) ?? ""}
            onChange={(event) =>
              table.getColumn("name")?.setFilterValue(event.target.value)
            }
            placeholder={t(
              "components.settings.webhooks.webhooks_table.search.placeholder"
            )}
          />
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
        </InputGroup>
        <Button
          disabled={!canCreate}
          onClick={() => {
            setEditing(undefined)
            setDialogOpen(true)
          }}
        >
          <PlusIcon />
          {t("components.settings.webhooks.webhooks_table.create")}
        </Button>
      </div>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    className={
                      header.column.id === "actions" ? "w-0" : undefined
                    }
                  >
                    {header.isPlaceholder ? null : (
                      <table.FlexRender header={header} />
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getAllCells().map((cell) => (
                    <TableCell
                      key={cell.id}
                      className={columnClass(cell.column.id)}
                    >
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-24 text-center text-muted-foreground"
                >
                  {data.length
                    ? t("common.table.no_results")
                    : t("components.settings.webhooks.webhooks_table.empty")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <div className="mt-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Select
            value={`${table.state.pagination.pageSize}`}
            onValueChange={(value) => table.setPageSize(Number(value))}
          >
            <SelectTrigger className="w-20">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[10, 20, 30, 40, 50].map((pageSize) => (
                <SelectItem key={pageSize} value={`${pageSize}`}>
                  {pageSize}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-sm font-medium">
            {t("common.table.rows_per_page")}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="pr-2 text-sm font-medium">
            {t("common.table.page", {
              page: table.state.pagination.pageIndex + 1,
              total: table.getPageCount() || 1,
            })}
          </span>
          <Button
            variant="outline"
            size="icon"
            onClick={() => table.setPageIndex(0)}
            disabled={!table.getCanPreviousPage()}
          >
            <ChevronsLeft />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            <ChevronRight />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => table.setPageIndex(table.getPageCount() - 1)}
            disabled={!table.getCanNextPage()}
          >
            <ChevronsRight />
          </Button>
        </div>
      </div>
      <WebhookDialog
        key={editing ? `${editing.id}-${editing.updatedAt}` : "new"}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        webhook={editing}
      />
    </div>
  )
}
