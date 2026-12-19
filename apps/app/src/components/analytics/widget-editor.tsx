import { useQuery } from "@tanstack/react-query"
import {
  ChartBarIcon,
  ChartColumnIcon,
  ChartLineIcon,
  ChartPieIcon,
  HashIcon,
} from "lucide-react"
import { Controller, useForm } from "react-hook-form"

import {
  ANALYTICS_METRIC_AGGREGATIONS,
  analyticsMetricSchema,
  analyticsQuerySchema,
  analyticsWidgetSchema,
} from "@workspace/shared/api/analytics/schemas"
import type {
  AnalyticsAggregation,
  AnalyticsChart,
  AnalyticsGranularity,
  AnalyticsWidget,
} from "@workspace/shared/api/analytics/types"
import type { CallExtractionListResponse } from "@workspace/shared/api/call-extractions/types"
import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { WidgetChart } from "@/components/analytics/widget-chart"
import { WidgetDimensionSelect } from "@/components/analytics/widget-dimension-select"
import { WidgetFiltersField } from "@/components/analytics/widget-filters-field"
import { callExtractionsQueryOptions } from "@/components/call-extractions/call-extractions-data-table"
import { env } from "@/lib/env"
import { useTranslation } from "@/lib/i18n"
import { zodResolverI18n } from "@/lib/zod-resolver"

const CHART_ICONS = {
  number: HashIcon,
  line: ChartLineIcon,
  column: ChartColumnIcon,
  bar: ChartBarIcon,
  donut: ChartPieIcon,
} satisfies Record<AnalyticsChart, unknown>

type Extraction = CallExtractionListResponse[number]

function aggregationsFor(
  metric: AnalyticsWidget["query"]["metric"],
  extraction?: Extraction
): readonly AnalyticsAggregation[] {
  if (metric !== "extraction") return ANALYTICS_METRIC_AGGREGATIONS[metric]
  if (extraction?.schema.type === "boolean") return ["count", "rate"]
  if (extraction?.schema.type === "number") {
    return ["avg", "sum", "min", "max", "p50", "p90", "count"]
  }
  return ["count"]
}

export function WidgetEditor({
  widget,
  creating,
  range,
  granularity,
  onCancel,
  onSave,
}: {
  widget: AnalyticsWidget
  creating: boolean
  range: { from: string; to: string }
  granularity: AnalyticsGranularity
  onCancel: () => void
  onSave: (widget: AnalyticsWidget) => void
}) {
  const { t } = useTranslation()
  const extractions = useQuery(callExtractionsQueryOptions())
  const form = useForm<AnalyticsWidget>({
    resolver: zodResolverI18n(analyticsWidgetSchema),
    defaultValues: widget,
  })
  const chart = form.watch("chart")
  const query = form.watch("query")
  const preview = analyticsQuerySchema.safeParse({
    ...query,
    filters: query.filters.filter((filter) => filter.values.length > 0),
  })

  const extractionList = extractions.data ?? []
  const findExtraction = (id?: string) =>
    extractionList.find((extraction) => extraction.id === id)
  const needsBreakdown = chart === "bar" || chart === "donut"

  const aggregations = aggregationsFor(
    query.metric,
    findExtraction(query.extractionId)
  )

  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>
            {t(
              creating
                ? "components.analytics.editor.create_title"
                : "components.analytics.editor.edit_title"
            )}
          </DialogTitle>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-6 md:grid-cols-[21.5rem_1fr] md:gap-x-0"
          onSubmit={form.handleSubmit(onSave)}
        >
          <ScrollArea className="-m-1 flex max-h-[65vh] flex-col">
            <FieldGroup className="p-1 md:pr-6">
              <Controller
                name="title"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel>
                      {t("components.analytics.editor.title")}
                    </FieldLabel>
                    <Input {...field} aria-invalid={fieldState.invalid} />
                    {fieldState.invalid && (
                      <FieldError errors={[fieldState.error]} />
                    )}
                  </Field>
                )}
              />
              <Controller
                name="chart"
                control={form.control}
                render={({ field }) => (
                  <Field>
                    <FieldLabel>
                      {t("components.analytics.editor.chart")}
                    </FieldLabel>
                    <Select
                      value={field.value}
                      onValueChange={(value) => {
                        const next = value as AnalyticsChart
                        field.onChange(next)
                        if (next === "number") {
                          form.setValue("query.breakdown", undefined)
                        } else if (
                          (next === "bar" || next === "donut") &&
                          !form.getValues("query.breakdown")
                        ) {
                          form.setValue("query.breakdown", {
                            dimension: "status",
                          })
                        }
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue>
                          {(value: AnalyticsChart) => {
                            const Icon = CHART_ICONS[value]
                            return (
                              <>
                                <Icon />
                                {t(`components.analytics.charts.${value}`)}
                              </>
                            )
                          }}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(CHART_ICONS).map(([value, Icon]) => (
                          <SelectItem key={value} value={value}>
                            <Icon />
                            {t(`components.analytics.charts.${value}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              />
              <Field>
                <FieldLabel>
                  {t("components.analytics.editor.metric")}
                </FieldLabel>
                <Select
                  value={query.extractionId ?? query.metric}
                  onValueChange={(value) => {
                    const parsed = analyticsMetricSchema.safeParse(value)
                    const metric = parsed.success ? parsed.data : "extraction"
                    const extractionId = parsed.success
                      ? undefined
                      : String(value)
                    form.setValue("query.metric", metric)
                    form.setValue("query.extractionId", extractionId)
                    form.setValue(
                      "query.aggregation",
                      aggregationsFor(metric, findExtraction(extractionId))[0]
                    )
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue>
                      {() =>
                        query.metric === "extraction"
                          ? findExtraction(query.extractionId)?.name
                          : t(`components.analytics.metrics.${query.metric}`)
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {analyticsMetricSchema.options
                        .filter(
                          (metric) =>
                            metric !== "extraction" &&
                            (metric !== "cost" || env.IS_CLOUD)
                        )
                        .map((metric) => (
                          <SelectItem key={metric} value={metric}>
                            {t(`components.analytics.metrics.${metric}`)}
                          </SelectItem>
                        ))}
                    </SelectGroup>
                    {extractionList.length > 0 && (
                      <SelectGroup>
                        <SelectLabel>
                          {t("components.analytics.editor.call_extractions")}
                        </SelectLabel>
                        {extractionList.map((extraction) => (
                          <SelectItem key={extraction.id} value={extraction.id}>
                            {extraction.name}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    )}
                  </SelectContent>
                </Select>
              </Field>
              {aggregations.length > 1 && (
                <Controller
                  name="query.aggregation"
                  control={form.control}
                  render={({ field }) => (
                    <Field>
                      <FieldLabel>
                        {t("components.analytics.editor.aggregation")}
                      </FieldLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue>
                            {(value: AnalyticsAggregation) =>
                              t(`components.analytics.aggregations.${value}`)
                            }
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {aggregations.map((aggregation) => (
                            <SelectItem key={aggregation} value={aggregation}>
                              {t(
                                `components.analytics.aggregations.${aggregation}`
                              )}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  )}
                />
              )}
              {chart !== "number" && (
                <Field>
                  <FieldLabel>
                    {t("components.analytics.editor.breakdown")}
                  </FieldLabel>
                  <WidgetDimensionSelect
                    className="w-full"
                    value={query.breakdown}
                    allowNone={!needsBreakdown}
                    onValueChange={(breakdown) =>
                      form.setValue("query.breakdown", breakdown)
                    }
                  />
                </Field>
              )}
              <WidgetFiltersField form={form} />
            </FieldGroup>
          </ScrollArea>
          <div className="flex min-h-80 flex-col gap-3 rounded-lg bg-muted/50 p-4">
            <div className="font-medium text-sm">{form.watch("title")}</div>
            <div className="min-h-0 flex-1">
              {preview.success && (
                <WidgetChart
                  widget={{ chart, query: preview.data }}
                  range={range}
                  granularity={granularity}
                />
              )}
            </div>
          </div>
          <DialogFooter className="md:col-span-2">
            <Button type="button" variant="outline" onClick={onCancel}>
              {t("common.actions.cancel")}
            </Button>
            <Button type="submit">{t("common.actions.save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
