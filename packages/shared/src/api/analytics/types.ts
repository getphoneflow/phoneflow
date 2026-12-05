import type { z } from "zod"

import type {
  analyticsAggregationSchema,
  analyticsChartSchema,
  analyticsDimensionSchema,
  analyticsFilterSchema,
  analyticsGranularitySchema,
  analyticsMetricSchema,
  analyticsQuerySchema,
  analyticsWidgetSchema,
  createAnalyticsDashboardRequestSchema,
  reorderAnalyticsDashboardsRequestSchema,
  runAnalyticsQueryRequestSchema,
  updateAnalyticsDashboardRequestSchema,
} from "./schemas"

export type AnalyticsMetric = z.infer<typeof analyticsMetricSchema>
export type AnalyticsAggregation = z.infer<typeof analyticsAggregationSchema>
export type AnalyticsDimension = z.infer<typeof analyticsDimensionSchema>
export type AnalyticsChart = z.infer<typeof analyticsChartSchema>
export type AnalyticsGranularity = z.infer<typeof analyticsGranularitySchema>
export type AnalyticsFilter = z.infer<typeof analyticsFilterSchema>
export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>
export type AnalyticsWidget = z.infer<typeof analyticsWidgetSchema>

export type CreateAnalyticsDashboardRequest = z.infer<
  typeof createAnalyticsDashboardRequestSchema
>
export type UpdateAnalyticsDashboardRequest = z.infer<
  typeof updateAnalyticsDashboardRequestSchema
>
export type ReorderAnalyticsDashboardsRequest = z.infer<
  typeof reorderAnalyticsDashboardsRequestSchema
>
export type RunAnalyticsQueryRequest = z.infer<
  typeof runAnalyticsQueryRequestSchema
>

export type AnalyticsDashboardResponse = {
  id: string
  name: string
  widgets: AnalyticsWidget[]
  createdAt: Date
  updatedAt: Date
}

export type AnalyticsDashboardListResponse = AnalyticsDashboardResponse[]

export type ReorderAnalyticsDashboardsResponse = {
  ids: string[]
}

export type DeleteAnalyticsDashboardResponse = {
  id: string
}

export type AnalyticsQueryResponse = {
  series: { key: string; label: string | null }[]
  rows: { bucket: string | null; values: Record<string, number | null> }[]
}
