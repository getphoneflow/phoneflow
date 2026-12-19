import { DragDropProvider } from "@dnd-kit/react"
import { isSortable, useSortable } from "@dnd-kit/react/sortable"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { GripVerticalIcon } from "lucide-react"

import type {
  AnalyticsDashboardListResponse,
  ReorderAnalyticsDashboardsRequest,
  ReorderAnalyticsDashboardsResponse,
} from "@workspace/shared/api/analytics/types"
import { ScrollArea, ScrollBar } from "@workspace/ui/components/scroll-area"
import { toast } from "@workspace/ui/components/sonner"
import { Tabs, TabsList, TabsTrigger } from "@workspace/ui/components/tabs"
import { api } from "@/lib/api"
import { useCheckPermission } from "@/lib/auth/permissions"

export function DashboardTabs({
  dashboards,
  value,
  onValueChange,
}: {
  dashboards: AnalyticsDashboardListResponse
  value: string
  onValueChange: (dashboardId: string) => void
}) {
  const queryClient = useQueryClient()
  const canUpdate = useCheckPermission({ analytics: ["update"] })

  const reorderDashboardsMutation = useMutation({
    mutationFn: (ids: string[]) =>
      api.put<
        ReorderAnalyticsDashboardsResponse,
        ReorderAnalyticsDashboardsRequest
      >("/analytics/dashboards/order", { body: { ids } }),
    onMutate: (ids) => {
      queryClient.setQueryData<AnalyticsDashboardListResponse>(
        ["analytics-dashboards"],
        (current) =>
          current &&
          ids.flatMap((id) => current.filter((item) => item.id === id))
      )
    },
    onError: (error) => {
      toast.error(error.message)
      queryClient.invalidateQueries({ queryKey: ["analytics-dashboards"] })
    },
  })

  return (
    <Tabs value={value} onValueChange={onValueChange} className="min-w-0">
      <ScrollArea>
        <TabsList variant="line">
          <DragDropProvider
            onDragEnd={({ canceled, operation }) => {
              const { source } = operation
              if (canceled || !isSortable(source)) return
              if (source.initialIndex === source.index) return
              const ids = dashboards.map((item) => item.id)
              const [moved] = ids.splice(source.initialIndex, 1)
              if (!moved) return
              ids.splice(source.index, 0, moved)
              reorderDashboardsMutation.mutate(ids)
            }}
          >
            {dashboards.map((dashboard, index) => (
              <DashboardTab
                key={dashboard.id}
                id={dashboard.id}
                index={index}
                name={dashboard.name}
                sortable={canUpdate}
              />
            ))}
          </DragDropProvider>
        </TabsList>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </Tabs>
  )
}

function DashboardTab({
  id,
  index,
  name,
  sortable,
}: {
  id: string
  index: number
  name: string
  sortable: boolean
}) {
  const { ref, handleRef, isDragging } = useSortable({
    id,
    index,
    disabled: !sortable,
  })

  return (
    <TabsTrigger
      ref={ref}
      value={id}
      className="group/tab flex-none data-dragging:opacity-60"
      data-dragging={isDragging || undefined}
    >
      {sortable && (
        <span
          ref={handleRef}
          className="-ml-1 cursor-grab text-muted-foreground opacity-0 transition-opacity group-hover/tab:opacity-100 group-data-active/tab:opacity-100"
          aria-hidden
        >
          <GripVerticalIcon />
        </span>
      )}
      {name}
    </TabsTrigger>
  )
}
