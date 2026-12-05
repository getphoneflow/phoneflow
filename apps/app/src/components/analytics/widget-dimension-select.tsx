import { useQuery } from "@tanstack/react-query"

import type { AnalyticsDimension } from "@workspace/shared/api/analytics/types"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { callExtractionsQueryOptions } from "@/components/call-extractions/call-extractions-data-table"
import { useTranslation } from "@/lib/i18n"

const BASE_DIMENSIONS = [
  "agent",
  "direction",
  "channel",
  "status",
  "end_reason",
] as const satisfies AnalyticsDimension[]

type Dimension = { dimension: AnalyticsDimension; extractionId?: string }

export function WidgetDimensionSelect({
  value,
  onValueChange,
  allowNone = false,
  size,
  className,
}: {
  value: Dimension | undefined
  onValueChange: (value: Dimension | undefined) => void
  allowNone?: boolean
  size?: "sm" | "default"
  className?: string
}) {
  const { t } = useTranslation()
  const extractions = useQuery(callExtractionsQueryOptions())
  const groupable = (extractions.data ?? []).filter(
    (extraction) => extraction.schema.type !== "number"
  )
  const label = !value
    ? t("components.analytics.editor.no_breakdown")
    : value.extractionId
      ? groupable.find((item) => item.id === value.extractionId)?.name
      : t(`components.analytics.dimensions.${value.dimension}`)

  return (
    <Select
      value={value ? (value.extractionId ?? value.dimension) : "none"}
      onValueChange={(next) => {
        const dimension = BASE_DIMENSIONS.find((item) => item === next)
        onValueChange(
          next === "none"
            ? undefined
            : dimension
              ? { dimension }
              : { dimension: "extraction", extractionId: String(next) }
        )
      }}
    >
      <SelectTrigger size={size} className={className}>
        <SelectValue>{() => label}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {allowNone && (
          <SelectItem value="none">
            {t("components.analytics.editor.no_breakdown")}
          </SelectItem>
        )}
        <SelectGroup>
          {BASE_DIMENSIONS.map((dimension) => (
            <SelectItem key={dimension} value={dimension}>
              {t(`components.analytics.dimensions.${dimension}`)}
            </SelectItem>
          ))}
        </SelectGroup>
        {groupable.length > 0 && (
          <SelectGroup>
            <SelectLabel>
              {t("components.analytics.editor.call_extractions")}
            </SelectLabel>
            {groupable.map((extraction) => (
              <SelectItem key={extraction.id} value={extraction.id}>
                {extraction.name}
              </SelectItem>
            ))}
          </SelectGroup>
        )}
      </SelectContent>
    </Select>
  )
}
