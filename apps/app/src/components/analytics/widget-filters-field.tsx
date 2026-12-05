import { useQuery } from "@tanstack/react-query"
import { PlusIcon, XIcon } from "lucide-react"
import { type UseFormReturn, useFieldArray } from "react-hook-form"

import type {
  AnalyticsFilter,
  AnalyticsWidget,
} from "@workspace/shared/api/analytics/types"
import { Button } from "@workspace/ui/components/button"
import { Field, FieldError, FieldLabel } from "@workspace/ui/components/field"
import { WidgetDimensionSelect } from "@/components/analytics/widget-dimension-select"
import { callExtractionsQueryOptions } from "@/components/call-extractions/call-extractions-data-table"
import { FilterMultiSelect } from "@/components/filters/filter-multi-select"
import { agentsListQueryOptions } from "@/lib/agents"
import { DIMENSION_VALUES } from "@/lib/dashboards"
import { useTranslation } from "@/lib/i18n"

export function WidgetFiltersField({
  form,
}: {
  form: UseFormReturn<AnalyticsWidget>
}) {
  const { t } = useTranslation()
  const agents = useQuery(agentsListQueryOptions())
  const extractions = useQuery(callExtractionsQueryOptions())
  const filters = useFieldArray({
    control: form.control,
    name: "query.filters",
  })
  const values = form.watch("query.filters")

  function options(filter: AnalyticsFilter) {
    if (filter.dimension === "agent") {
      return (agents.data ?? []).map((agent) => ({
        value: agent.id,
        label: agent.name,
      }))
    }
    if (filter.dimension === "extraction") {
      const schema = extractions.data?.find(
        (extraction) => extraction.id === filter.extractionId
      )?.schema
      if (schema?.type === "string") {
        return schema.choices.map((choice) => ({
          value: choice,
          label: choice,
        }))
      }
      return ["true", "false"].map((value) => ({
        value,
        label: t(`components.analytics.boolean.${value}`),
      }))
    }
    return DIMENSION_VALUES[filter.dimension].map((value) => ({
      value,
      label: t(`components.analytics.values.${filter.dimension}.${value}`),
    }))
  }

  return (
    <Field>
      <FieldLabel>{t("components.analytics.editor.filters")}</FieldLabel>
      {filters.fields.map((field, index) => {
        const filter = values[index]
        if (!filter) return null

        return (
          <div
            key={field.id}
            className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-2"
          >
            <div className="flex items-center gap-1">
              <WidgetDimensionSelect
                size="sm"
                className="min-w-0 flex-1 bg-background"
                value={filter}
                onValueChange={(dimension) =>
                  dimension &&
                  filters.update(index, { ...dimension, values: [] })
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground"
                aria-label={t("components.analytics.editor.remove_filter")}
                onClick={() => filters.remove(index)}
              >
                <XIcon />
              </Button>
            </div>
            <FilterMultiSelect
              label={t("components.analytics.editor.values")}
              placeholder={t("components.analytics.editor.filter_values")}
              items={options(filter)}
              selectedValues={filter.values}
              onSelectedValuesChange={(selected) =>
                form.setValue(`query.filters.${index}.values`, selected, {
                  shouldValidate: form.formState.isSubmitted,
                })
              }
            />
            {form.formState.errors.query?.filters?.[index] && (
              <FieldError>
                {t("components.analytics.editor.filter_values_required")}
              </FieldError>
            )}
          </div>
        )
      })}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => filters.append({ dimension: "direction", values: [] })}
      >
        <PlusIcon />
        {t("components.analytics.editor.add_filter")}
      </Button>
    </Field>
  )
}
