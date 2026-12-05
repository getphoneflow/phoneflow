import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useId } from "react"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts"

import type {
  AnalyticsFilter,
  AnalyticsGranularity,
  AnalyticsQueryResponse,
  AnalyticsWidget,
  RunAnalyticsQueryRequest,
} from "@workspace/shared/api/analytics/types"
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@workspace/ui/components/chart"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { useUserTimeZone } from "@/components/user-timezone-provider"
import { api } from "@/lib/api"
import {
  CHART_COLORS,
  formatAnalyticsBucket,
  formatAnalyticsValue,
} from "@/lib/dashboards"
import { useTranslation } from "@/lib/i18n"

export function WidgetChart({
  widget,
  range,
  granularity,
  filters = [],
}: {
  widget: Pick<AnalyticsWidget, "chart" | "query">
  range: { from: string; to: string }
  granularity: AnalyticsGranularity
  filters?: AnalyticsFilter[]
}) {
  const { t } = useTranslation()
  const timeZone = useUserTimeZone()
  const gradientId = useId().replace(/[^a-zA-Z0-9]/g, "")
  const { chart, query } = widget
  const overTime = chart === "line" || chart === "column"
  const request: RunAnalyticsQueryRequest = {
    query: { ...query, filters: [...query.filters, ...filters] },
    ...range,
    timeZone,
    granularity: overTime ? granularity : undefined,
  }
  const { data, error } = useQuery({
    queryKey: ["analytics-query", request],
    queryFn: () =>
      api.post<AnalyticsQueryResponse, RunAnalyticsQueryRequest>(
        "/analytics/query",
        { body: request }
      ),
    placeholderData: keepPreviousData,
  })

  const format = (value: unknown) =>
    formatAnalyticsValue(query, typeof value === "number" ? value : null)
  const label = (series: AnalyticsQueryResponse["series"][number]) => {
    if (series.label) return series.label
    if (!query.breakdown)
      return t(`components.analytics.metrics.${query.metric}`)
    if (query.breakdown.dimension === "agent") {
      return t("components.analytics.deleted_agent")
    }
    if (query.breakdown.dimension === "extraction") {
      return series.key === "true" || series.key === "false"
        ? t(`components.analytics.boolean.${series.key}`)
        : series.key
    }
    return t(
      `components.analytics.values.${query.breakdown.dimension}.${series.key}`
    )
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center text-center text-destructive text-sm">
        {error.message}
      </div>
    )
  }

  if (!data) {
    return <Skeleton className="h-full w-full" />
  }

  const config: ChartConfig = Object.fromEntries(
    data.series.map((series, index) => [
      `s${index}`,
      {
        label: label(series),
        color: CHART_COLORS[index % CHART_COLORS.length],
      },
    ])
  )
  const tooltip = (
    <ChartTooltip
      cursor={false}
      content={
        <ChartTooltipContent
          labelFormatter={(_, payload) => {
            const bucket = payload[0]?.payload?.bucket
            return typeof bucket === "string"
              ? formatAnalyticsBucket(bucket, granularity)
              : null
          }}
          formatter={(value, name, item) => {
            const key =
              typeof item.payload?.key === "string"
                ? item.payload.key
                : String(name)
            return (
              <div className="flex w-full items-center gap-2">
                <span
                  className="size-2.5 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: `var(--color-${key})` }}
                />
                <span className="text-muted-foreground">
                  {config[key]?.label}
                </span>
                <span className="ml-auto font-mono font-medium tabular-nums">
                  {format(value)}
                </span>
              </div>
            )
          }}
        />
      }
    />
  )

  if (chart === "number") {
    return (
      <div className="flex h-full items-center justify-center rounded-md bg-muted/50 font-semibold text-4xl tabular-nums tracking-tight">
        {format(data.rows[0]?.values[data.series[0]?.key ?? "value"] ?? null)}
      </div>
    )
  }

  if (data.series.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground text-sm">
        {t("components.analytics.no_data")}
      </div>
    )
  }

  if (chart === "bar" || chart === "donut") {
    const values = data.series.map((series, index) => ({
      key: `s${index}`,
      value: data.rows[0]?.values[series.key] ?? 0,
      fill: `var(--color-s${index})`,
    }))

    if (chart === "donut") {
      return (
        <ChartContainer config={config} className="aspect-auto h-full w-full">
          <PieChart>
            {tooltip}
            <Pie
              data={values}
              dataKey="value"
              nameKey="key"
              innerRadius="55%"
              outerRadius="85%"
            >
              {values.map((value) => (
                <Cell key={value.key} fill={value.fill} />
              ))}
            </Pie>
            <ChartLegend
              content={
                <ChartLegendContent nameKey="key" className="flex-wrap" />
              }
            />
          </PieChart>
        </ChartContainer>
      )
    }

    return (
      <ChartContainer config={config} className="aspect-auto h-full w-full">
        <BarChart data={values} layout="vertical" margin={{ left: 8 }}>
          <CartesianGrid horizontal={false} />
          <XAxis type="number" tickFormatter={format} hide />
          <YAxis
            type="category"
            dataKey="key"
            width={110}
            tickLine={false}
            axisLine={false}
            tickFormatter={(key: string) => String(config[key]?.label ?? key)}
          />
          {tooltip}
          <Bar dataKey="value" radius={4}>
            {values.map((value) => (
              <Cell key={value.key} fill={value.fill} />
            ))}
          </Bar>
        </BarChart>
      </ChartContainer>
    )
  }

  const rows = data.rows.map((row) => ({
    bucket: row.bucket,
    ...Object.fromEntries(
      data.series.map((series, index) => [`s${index}`, row.values[series.key]])
    ),
  }))
  const stacked =
    query.aggregation === "count" || query.aggregation === "sum"
      ? "total"
      : undefined
  const axes = (
    <>
      <CartesianGrid vertical={false} />
      <XAxis
        dataKey="bucket"
        tickLine={false}
        axisLine={false}
        minTickGap={24}
        tickFormatter={(bucket: string) =>
          formatAnalyticsBucket(bucket, granularity)
        }
      />
      <YAxis
        tickLine={false}
        axisLine={false}
        width={56}
        tickFormatter={format}
      />
      {tooltip}
      {data.series.length > 1 && (
        <ChartLegend content={<ChartLegendContent className="flex-wrap" />} />
      )}
    </>
  )

  return (
    <ChartContainer config={config} className="aspect-auto h-full w-full">
      {chart === "line" ? (
        <AreaChart data={rows} margin={{ left: 4, right: 12, top: 8 }}>
          <defs>
            {data.series.map((_, index) => (
              <linearGradient
                key={index}
                id={`${gradientId}-s${index}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="5%"
                  stopColor={`var(--color-s${index})`}
                  stopOpacity={0.8}
                />
                <stop
                  offset="95%"
                  stopColor={`var(--color-s${index})`}
                  stopOpacity={0.1}
                />
              </linearGradient>
            ))}
          </defs>
          {axes}
          {data.series.map((_, index) => (
            <Area
              key={index}
              dataKey={`s${index}`}
              type="monotone"
              stackId={stacked}
              fill={`url(#${gradientId}-s${index})`}
              fillOpacity={0.4}
              stroke={`var(--color-s${index})`}
              strokeWidth={2}
              connectNulls
            />
          ))}
        </AreaChart>
      ) : (
        <BarChart data={rows} margin={{ left: 4, right: 12, top: 8 }}>
          {axes}
          {data.series.map((_, index) => {
            const first = index === 0
            const last = index === data.series.length - 1
            return (
              <Bar
                key={index}
                dataKey={`s${index}`}
                stackId={stacked}
                fill={`var(--color-s${index})`}
                radius={
                  stacked
                    ? [last ? 4 : 0, last ? 4 : 0, first ? 4 : 0, first ? 4 : 0]
                    : 4
                }
              />
            )
          })}
        </BarChart>
      )}
    </ChartContainer>
  )
}
