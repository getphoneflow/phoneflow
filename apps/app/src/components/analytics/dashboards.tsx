import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { PlusIcon } from "lucide-react"
import { useState } from "react"

import type {
  AnalyticsDashboardListResponse,
  AnalyticsDashboardResponse,
  AnalyticsGranularity,
  AnalyticsWidget,
  UpdateAnalyticsDashboardRequest,
} from "@workspace/shared/api/analytics/types"
import { Button } from "@workspace/ui/components/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { toast } from "@workspace/ui/components/sonner"
import { CreateDashboardDialog } from "@/components/analytics/create-dashboard-dialog"
import { DashboardActions } from "@/components/analytics/dashboard-actions"
import { bottom, DashboardGrid } from "@/components/analytics/dashboard-grid"
import { DashboardTabs } from "@/components/analytics/dashboard-tabs"
import { DashboardToolbar } from "@/components/analytics/dashboard-toolbar"
import { WidgetEditor } from "@/components/analytics/widget-editor"
import { useUserTimeZone } from "@/components/user-timezone-provider"
import { api } from "@/lib/api"
import { useCheckPermission } from "@/lib/auth/permissions"
import {
  defaultGranularity,
  isGranularityAllowed,
  resolveAnalyticsRange,
} from "@/lib/dashboards"
import { useTranslation } from "@/lib/i18n"

export type DashboardsSearch = {
  dashboardId?: string
  from?: string
  to?: string
  granularity?: AnalyticsGranularity
  agentIds?: string[]
}

export function Dashboards({
  search,
  onSearchChange,
}: {
  search: DashboardsSearch
  onSearchChange: (changes: Partial<DashboardsSearch>) => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const timeZone = useUserTimeZone()
  const canUpdate = useCheckPermission({ analytics: ["update"] })
  const { data: dashboards } = useSuspenseQuery({
    queryKey: ["analytics-dashboards"],
    queryFn: () =>
      api.get<AnalyticsDashboardListResponse>("/analytics/dashboards"),
  })
  const [editing, setEditing] = useState<AnalyticsWidget | null>(null)

  const dashboard =
    dashboards.find((item) => item.id === search.dashboardId) ?? dashboards[0]
  const { days, ...range } = resolveAnalyticsRange(
    search.from,
    search.to,
    timeZone
  )
  const granularity =
    search.granularity && isGranularityAllowed(search.granularity, days)
      ? search.granularity
      : defaultGranularity(days)
  const filters = search.agentIds?.length
    ? [{ dimension: "agent" as const, values: search.agentIds }]
    : []

  const updateWidgetsMutation = useMutation({
    mutationFn: ({ id, widgets }: { id: string; widgets: AnalyticsWidget[] }) =>
      api.patch<AnalyticsDashboardResponse, UpdateAnalyticsDashboardRequest>(
        `/analytics/dashboards/${id}`,
        { body: { widgets } }
      ),
    onMutate: ({ id, widgets }) => {
      queryClient.setQueryData<AnalyticsDashboardListResponse>(
        ["analytics-dashboards"],
        (current) =>
          current?.map((item) => (item.id === id ? { ...item, widgets } : item))
      )
    },
    onError: (error) => {
      toast.error(error.message)
      queryClient.invalidateQueries({ queryKey: ["analytics-dashboards"] })
    },
  })

  if (!dashboard) {
    return (
      <Empty className="mx-auto max-w-md mt-50">
        <EmptyHeader>
          <EmptyTitle className="text-xl">
            {t("components.analytics.dashboards.empty.title")}
          </EmptyTitle>
          <EmptyDescription>
            {t("components.analytics.dashboards.empty.description")}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <CreateDashboardDialog
            trigger={
              <Button variant="secondary">
                <PlusIcon />
                {t("components.analytics.create_dashboard_dialog.trigger")}
              </Button>
            }
          />
        </EmptyContent>
      </Empty>
    )
  }

  const widgets = dashboard.widgets

  function saveWidgets(next: AnalyticsWidget[]) {
    updateWidgetsMutation.mutate({ id: dashboard.id, widgets: next })
  }

  function addWidget() {
    setEditing({
      id: crypto.randomUUID(),
      title: "",
      chart: "line",
      query: { metric: "calls", aggregation: "count", filters: [] },
      layout: { x: 0, y: bottom(widgets), w: 6, h: 6 },
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2 border-b">
        <DashboardTabs
          dashboards={dashboards}
          value={dashboard.id}
          onValueChange={(dashboardId) => onSearchChange({ dashboardId })}
        />
        <CreateDashboardDialog
          trigger={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t(
                "components.analytics.create_dashboard_dialog.trigger"
              )}
            >
              <PlusIcon />
            </Button>
          }
        />
      </div>
      <DashboardToolbar
        from={range.from}
        to={range.to}
        granularity={granularity}
        days={days}
        agentIds={search.agentIds ?? []}
        onChange={onSearchChange}
      >
        <Button disabled={!canUpdate} onClick={addWidget}>
          <PlusIcon />
          {t("components.analytics.widget.add")}
        </Button>
        <DashboardActions dashboard={dashboard} />
      </DashboardToolbar>
      {widgets.length === 0 ? (
        <Empty className="mx-auto max-w-md mt-50">
          <EmptyHeader>
            <EmptyTitle className="text-xl">
              {t("components.analytics.dashboards.no_widgets.title")}
            </EmptyTitle>
            <EmptyDescription>
              {t("components.analytics.dashboards.no_widgets.description")}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              variant="secondary"
              disabled={!canUpdate}
              onClick={addWidget}
            >
              <PlusIcon />
              {t("components.analytics.widget.add")}
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <DashboardGrid
          widgets={widgets}
          editable={canUpdate}
          range={range}
          granularity={granularity}
          filters={filters}
          onWidgetsChange={saveWidgets}
          onEdit={setEditing}
        />
      )}
      {editing && (
        <WidgetEditor
          widget={editing}
          creating={!widgets.some((item) => item.id === editing.id)}
          range={range}
          granularity={granularity}
          onCancel={() => setEditing(null)}
          onSave={(widget) => {
            saveWidgets(
              widgets.some((item) => item.id === widget.id)
                ? widgets.map((item) => (item.id === widget.id ? widget : item))
                : [...widgets, widget]
            )
            setEditing(null)
          }}
        />
      )}
    </div>
  )
}
