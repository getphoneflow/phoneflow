import { useQuery } from "@tanstack/react-query"
import type { ReactNode } from "react"

import type { AnalyticsGranularity } from "@workspace/shared/api/analytics/types"
import { Field, FieldLabel } from "@workspace/ui/components/field"
import { Tabs, TabsList, TabsTrigger } from "@workspace/ui/components/tabs"
import { DateRangeFilter } from "@/components/filters/date-range-filter"
import { FilterMultiSelect } from "@/components/filters/filter-multi-select"
import { agentsListQueryOptions } from "@/lib/agents"
import { ANALYTICS_GRANULARITIES, isGranularityAllowed } from "@/lib/dashboards"
import { useTranslation } from "@/lib/i18n"

export function DashboardToolbar({
  from,
  to,
  granularity,
  days,
  agentIds,
  onChange,
  children,
}: {
  from: string
  to: string
  granularity: AnalyticsGranularity
  days: number
  agentIds: string[]
  onChange: (changes: {
    from?: string
    to?: string
    granularity?: AnalyticsGranularity
    agentIds?: string[]
  }) => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  const agents = useQuery(agentsListQueryOptions())

  return (
    <div className="flex flex-wrap items-end gap-3">
      <DateRangeFilter
        id="analytics-date-range"
        label={t("components.analytics.toolbar.range")}
        from={from}
        to={to}
        onChange={(range) => onChange({ ...range, granularity: undefined })}
      />
      <Field className="w-auto gap-1.5">
        <FieldLabel>{t("components.analytics.toolbar.granularity")}</FieldLabel>
        <Tabs
          value={granularity}
          onValueChange={(value) =>
            onChange({ granularity: value as AnalyticsGranularity })
          }
        >
          <TabsList>
            {ANALYTICS_GRANULARITIES.map((value) => (
              <TabsTrigger
                key={value}
                value={value}
                disabled={!isGranularityAllowed(value, days)}
              >
                {t(`components.analytics.granularities.${value}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </Field>
      <FilterMultiSelect
        label={t("components.analytics.toolbar.agents")}
        placeholder={t("components.analytics.toolbar.all_agents")}
        items={(agents.data ?? []).map((agent) => ({
          value: agent.id,
          label: agent.name,
        }))}
        selectedValues={agentIds}
        onSelectedValuesChange={(next) =>
          onChange({ agentIds: next.length ? next : undefined })
        }
      />
      <div className="ml-auto flex gap-2">{children}</div>
    </div>
  )
}
