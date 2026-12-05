import { z } from "zod"

export const analyticsMetricSchema = z.enum([
  "calls",
  "duration",
  "cost",
  "answer_rate",
  "transfer_rate",
  "extraction",
])

export const analyticsAggregationSchema = z.enum([
  "count",
  "sum",
  "avg",
  "min",
  "max",
  "p50",
  "p90",
  "rate",
])

export const analyticsDimensionSchema = z.enum([
  "agent",
  "direction",
  "channel",
  "status",
  "end_reason",
  "extraction",
])

export const analyticsChartSchema = z.enum([
  "number",
  "line",
  "column",
  "bar",
  "donut",
])

export const analyticsGranularitySchema = z.enum([
  "hour",
  "day",
  "week",
  "month",
])

export const ANALYTICS_METRIC_AGGREGATIONS = {
  calls: ["count"],
  duration: ["avg", "sum", "min", "max", "p50", "p90"],
  cost: ["sum", "avg", "min", "max", "p50", "p90"],
  answer_rate: ["rate"],
  transfer_rate: ["rate"],
  extraction: ["count", "rate", "avg", "sum", "min", "max", "p50", "p90"],
} as const satisfies Record<
  z.infer<typeof analyticsMetricSchema>,
  readonly z.infer<typeof analyticsAggregationSchema>[]
>

export const analyticsFilterSchema = z
  .object({
    dimension: analyticsDimensionSchema,
    extractionId: z.uuid().optional(),
    values: z.array(z.string().min(1).max(255)).min(1).max(50),
  })
  .strict()
  .refine(
    (filter) =>
      filter.dimension !== "extraction" || filter.extractionId !== undefined,
    { message: "schemas.analytics.extraction.required", path: ["extractionId"] }
  )

export const analyticsQuerySchema = z
  .object({
    metric: analyticsMetricSchema,
    aggregation: analyticsAggregationSchema,
    extractionId: z.uuid().optional(),
    breakdown: z
      .object({
        dimension: analyticsDimensionSchema,
        extractionId: z.uuid().optional(),
      })
      .strict()
      .refine(
        (breakdown) =>
          breakdown.dimension !== "extraction" ||
          breakdown.extractionId !== undefined,
        {
          message: "schemas.analytics.extraction.required",
          path: ["extractionId"],
        }
      )
      .optional(),
    filters: z.array(analyticsFilterSchema).max(20),
  })
  .strict()
  .superRefine((query, ctx) => {
    const aggregations: readonly string[] =
      ANALYTICS_METRIC_AGGREGATIONS[query.metric]
    if (!aggregations.includes(query.aggregation)) {
      ctx.addIssue({
        code: "custom",
        message: "schemas.analytics.aggregation.invalid",
        path: ["aggregation"],
      })
    }
    if (query.metric === "extraction" && !query.extractionId) {
      ctx.addIssue({
        code: "custom",
        message: "schemas.analytics.extraction.required",
        path: ["extractionId"],
      })
    }
  })

export const analyticsWidgetSchema = z
  .object({
    id: z.uuid(),
    title: z
      .string()
      .trim()
      .min(1, "schemas.analytics.title.required")
      .max(255, "schemas.analytics.title.max"),
    chart: analyticsChartSchema,
    query: analyticsQuerySchema,
    layout: z
      .object({
        x: z.number().int().min(0).max(11),
        y: z.number().int().min(0).max(1000),
        w: z.number().int().min(1).max(12),
        h: z.number().int().min(1).max(24),
      })
      .strict(),
  })
  .strict()

export const createAnalyticsDashboardRequestSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "schemas.analytics.name.required")
      .max(255, "schemas.analytics.name.max"),
  })
  .strict()

export const updateAnalyticsDashboardRequestSchema = z
  .object({
    name: createAnalyticsDashboardRequestSchema.shape.name.optional(),
    widgets: z.array(analyticsWidgetSchema).max(50).optional(),
  })
  .strict()

export const reorderAnalyticsDashboardsRequestSchema = z
  .object({ ids: z.array(z.uuid()).min(1).max(100) })
  .strict()

export const analyticsDashboardParamsSchema = z.object({ id: z.uuid() })

export const runAnalyticsQueryRequestSchema = z
  .object({
    query: analyticsQuerySchema,
    from: z.iso.datetime(),
    to: z.iso.datetime(),
    timeZone: z.string().refine((timeZone) => {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone })
        return true
      } catch {
        return false
      }
    }, "schemas.analytics.time_zone.invalid"),
    granularity: analyticsGranularitySchema.optional(),
  })
  .strict()
  .refine((request) => request.from < request.to, {
    message: "schemas.analytics.range.invalid",
    path: ["to"],
  })
