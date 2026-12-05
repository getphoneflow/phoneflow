import type {
  AnalyticsDimension,
  AnalyticsGranularity,
  AnalyticsQuery,
} from "@workspace/shared/api/analytics/types"
import i18n from "@/lib/i18n"
import { formatDurationMs, zonedDayBounds } from "@/lib/time"

export const ANALYTICS_GRANULARITIES = [
  "hour",
  "day",
  "week",
  "month",
] as const satisfies AnalyticsGranularity[]

export const CHART_COLORS = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
  "#06b6d4",
  "#f97316",
  "#84cc16",
  "#ef4444",
  "#6366f1",
]

export function resolveAnalyticsRange(
  from: string | undefined,
  to: string | undefined,
  timeZone: string
) {
  const range = from
    ? { from, to: to ?? zonedDayBounds(new Date(from), timeZone).end }
    : {
        from: zonedDayBounds(new Date(Date.now() - 6 * 86_400_000), timeZone)
          .start,
        to: zonedDayBounds(new Date(), timeZone).end,
      }
  const days = Math.ceil(
    (Date.parse(range.to) - Date.parse(range.from)) / 86_400_000
  )

  return { ...range, days }
}

export function defaultGranularity(days: number): AnalyticsGranularity {
  if (days <= 1) return "hour"
  if (days <= 31) return "day"
  if (days <= 120) return "week"
  return "month"
}

export function isGranularityAllowed(
  granularity: AnalyticsGranularity,
  days: number
) {
  return granularity !== "hour" || days <= 31
}

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
})

export function formatAnalyticsValue(
  query: Pick<AnalyticsQuery, "metric" | "aggregation">,
  value: number | null
) {
  if (value === null) return "–"

  const number = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 1,
  })

  if (query.aggregation === "count") return number.format(value)
  if (query.aggregation === "rate") return `${number.format(value)}%`

  switch (query.metric) {
    case "duration":
      return formatDurationMs(value)
    case "cost":
      return usd.format(value)
    default:
      return number.format(value)
  }
}

export function formatAnalyticsBucket(
  bucket: string,
  granularity: AnalyticsGranularity
) {
  const options: Intl.DateTimeFormatOptions =
    granularity === "hour"
      ? { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }
      : granularity === "month"
        ? { month: "short", year: "numeric" }
        : { month: "short", day: "numeric" }

  return new Intl.DateTimeFormat(i18n.language, {
    ...options,
    timeZone: "UTC",
  }).format(new Date(`${bucket}Z`))
}

export const DIMENSION_VALUES = {
  direction: ["inbound", "outbound"],
  channel: ["phone_call", "web_call"],
  status: ["in_progress", "completed", "no_answer"],
  end_reason: [
    "user_hangup",
    "agent_hangup",
    "transferred",
    "silence_timeout",
    "max_duration",
    "error",
    "no_answer",
  ],
} as const satisfies Partial<Record<AnalyticsDimension, readonly string[]>>
