import {
  CopyIcon,
  GripVerticalIcon,
  MoreHorizontalIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react"

import type {
  AnalyticsFilter,
  AnalyticsGranularity,
  AnalyticsWidget,
} from "@workspace/shared/api/analytics/types"
import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import { WidgetChart } from "@/components/analytics/widget-chart"
import { useTranslation } from "@/lib/i18n"

export function WidgetCard({
  widget,
  editable,
  draggable,
  range,
  granularity,
  filters,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  widget: AnalyticsWidget
  editable: boolean
  draggable: boolean
  range: { from: string; to: string }
  granularity: AnalyticsGranularity
  filters: AnalyticsFilter[]
  onEdit: () => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()

  return (
    <div className="group/widget flex h-full flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground">
      <div className="flex min-h-7 items-center gap-1">
        {draggable && (
          <GripVerticalIcon
            className="widget-drag-handle -ml-1 size-4 shrink-0 cursor-grab text-muted-foreground opacity-0 transition-opacity group-hover/widget:opacity-100"
            aria-hidden
          />
        )}
        <h3 className="truncate font-medium text-sm">{widget.title}</h3>
        {editable && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="ml-auto opacity-0 transition-opacity focus-visible:opacity-100 group-hover/widget:opacity-100 data-popup-open:opacity-100"
                  aria-label={t("components.analytics.widget.actions", {
                    title: widget.title,
                  })}
                />
              }
            >
              <MoreHorizontalIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuItem onClick={onEdit}>
                <PencilIcon />
                {t("common.actions.edit")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onDuplicate}>
                <CopyIcon />
                {t("common.actions.duplicate")}
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={onDelete}>
                <Trash2Icon />
                {t("common.actions.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div className="min-h-0 flex-1">
        <WidgetChart
          widget={widget}
          range={range}
          granularity={granularity}
          filters={filters}
        />
      </div>
    </div>
  )
}
