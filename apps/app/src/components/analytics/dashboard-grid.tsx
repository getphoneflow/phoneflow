import ReactGridLayout, {
  type Layout,
  useContainerWidth,
} from "react-grid-layout"
import "react-grid-layout/css/styles.css"

import type {
  AnalyticsFilter,
  AnalyticsGranularity,
  AnalyticsWidget,
} from "@workspace/shared/api/analytics/types"
import { WidgetCard } from "@/components/analytics/widget-card"

const COLUMNS = 12
const ROW_HEIGHT = 40
const MOBILE_WIDTH = 768

export function DashboardGrid({
  widgets,
  editable,
  range,
  granularity,
  filters,
  onWidgetsChange,
  onEdit,
}: {
  widgets: AnalyticsWidget[]
  editable: boolean
  range: { from: string; to: string }
  granularity: AnalyticsGranularity
  filters: AnalyticsFilter[]
  onWidgetsChange: (widgets: AnalyticsWidget[]) => void
  onEdit: (widget: AnalyticsWidget) => void
}) {
  const { width, containerRef, mounted } = useContainerWidth()
  const stacked = width < MOBILE_WIDTH

  function startInteraction() {
    window.getSelection()?.removeAllRanges()
    document.body.style.userSelect = "none"
  }

  function saveLayout(layout: Layout) {
    document.body.style.userSelect = ""
    const next = widgets.map((widget) => {
      const item = layout.find((entry) => entry.i === widget.id)
      return item
        ? { ...widget, layout: { x: item.x, y: item.y, w: item.w, h: item.h } }
        : widget
    })
    const changed = next.some(
      (widget, index) =>
        JSON.stringify(widget.layout) !== JSON.stringify(widgets[index]?.layout)
    )
    if (changed) onWidgetsChange(next)
  }

  const cards = widgets.map((widget) => (
    <div key={widget.id} className={stacked ? "h-72" : undefined}>
      <WidgetCard
        widget={widget}
        editable={editable}
        draggable={editable && !stacked}
        range={range}
        granularity={granularity}
        filters={filters}
        onEdit={() => onEdit(widget)}
        onDuplicate={() =>
          onWidgetsChange([
            ...widgets,
            {
              ...widget,
              id: crypto.randomUUID(),
              layout: { ...widget.layout, y: bottom(widgets) },
            },
          ])
        }
        onDelete={() =>
          onWidgetsChange(widgets.filter((item) => item.id !== widget.id))
        }
      />
    </div>
  ))

  return (
    <div ref={containerRef}>
      {mounted &&
        (stacked ? (
          <div className="grid gap-4">{cards}</div>
        ) : (
          <ReactGridLayout
            width={width}
            layout={widgets.map((widget) => ({
              i: widget.id,
              ...widget.layout,
              minW: 2,
              minH: 2,
            }))}
            gridConfig={{
              cols: COLUMNS,
              rowHeight: ROW_HEIGHT,
              margin: [16, 16],
              containerPadding: [0, 0],
            }}
            dragConfig={{ enabled: editable, handle: ".widget-drag-handle" }}
            resizeConfig={{ enabled: editable }}
            onDragStart={startInteraction}
            onResizeStart={startInteraction}
            onDragStop={saveLayout}
            onResizeStop={saveLayout}
            className="[&_.react-grid-placeholder]:rounded-xl [&_.react-grid-placeholder]:bg-muted/50! [&_.react-grid-placeholder]:opacity-100!"
          >
            {cards}
          </ReactGridLayout>
        ))}
    </div>
  )
}

export function bottom(widgets: AnalyticsWidget[]) {
  return Math.max(
    0,
    ...widgets.map((widget) => widget.layout.y + widget.layout.h)
  )
}
