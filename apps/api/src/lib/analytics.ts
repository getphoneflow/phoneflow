import { db } from "@workspace/db/client"
import { analyticsDashboardsTable } from "@workspace/db/schema/analytics"
import type {
  AnalyticsQuery,
  AnalyticsWidget,
} from "@workspace/shared/api/analytics/types"
import { env } from "@/lib/env"

function widget(
  title: string,
  chart: AnalyticsWidget["chart"],
  query: Omit<AnalyticsQuery, "filters">,
  layout: AnalyticsWidget["layout"]
): AnalyticsWidget {
  return {
    id: crypto.randomUUID(),
    title,
    chart,
    query: { ...query, filters: [] },
    layout,
  }
}

export function defaultDashboardWidgets(): AnalyticsWidget[] {
  const kpiWidth = env.IS_CLOUD ? 4 : 6

  return [
    widget(
      "Calls",
      "number",
      { metric: "calls", aggregation: "count" },
      { x: 0, y: 0, w: kpiWidth, h: 3 }
    ),
    widget(
      "Average duration",
      "number",
      { metric: "duration", aggregation: "avg" },
      { x: kpiWidth, y: 0, w: kpiWidth, h: 3 }
    ),
    ...(env.IS_CLOUD
      ? [
          widget(
            "Total cost",
            "number",
            { metric: "cost", aggregation: "sum" },
            { x: 8, y: 0, w: 4, h: 3 }
          ),
        ]
      : []),
    widget(
      "Calls by direction",
      "column",
      {
        metric: "calls",
        aggregation: "count",
        breakdown: { dimension: "direction" },
      },
      { x: 0, y: 3, w: 8, h: 6 }
    ),
    widget(
      "Calls by status",
      "donut",
      {
        metric: "calls",
        aggregation: "count",
        breakdown: { dimension: "status" },
      },
      { x: 8, y: 3, w: 4, h: 6 }
    ),
    widget(
      "Average duration over time",
      "line",
      { metric: "duration", aggregation: "avg" },
      { x: 0, y: 9, w: 6, h: 6 }
    ),
    widget(
      "Calls by end reason",
      "bar",
      {
        metric: "calls",
        aggregation: "count",
        breakdown: { dimension: "end_reason" },
      },
      { x: 6, y: 9, w: 6, h: 6 }
    ),
    widget(
      "Calls by agent",
      "bar",
      {
        metric: "calls",
        aggregation: "count",
        breakdown: { dimension: "agent" },
      },
      { x: 0, y: 15, w: 6, h: 6 }
    ),
    widget(
      "Answer rate",
      "line",
      { metric: "answer_rate", aggregation: "rate" },
      { x: 6, y: 15, w: 6, h: 6 }
    ),
  ]
}

export async function seedOrganizationDashboard(organizationId: string) {
  await db.insert(analyticsDashboardsTable).values({
    id: crypto.randomUUID(),
    organizationId,
    name: "Overview",
    widgets: defaultDashboardWidgets(),
    position: 0,
  })
}
