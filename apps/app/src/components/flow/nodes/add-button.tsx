import { useReactFlow } from "@xyflow/react"
import { cn } from "cn"
import { Plus } from "lucide-react"
import { useState } from "react"

import { Button } from "@workspace/ui/components/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import {
  FOCUS_ZOOM,
  getConnectedNodePosition,
  getNextNodePosition,
  SIDE_PANEL_OFFSET_PX,
} from "@/components/flow/node-position"
import {
  type CreatableNodeType,
  createFlowNode,
  NodePicker,
} from "@/components/flow/nodes/picker"
import { useTranslation } from "@/lib/i18n"
import { useAgentStore } from "@/stores/agent"

type FlowNodeAddButtonProps = {
  nodeId: string
}

export function FlowNodeAddButton({ nodeId }: FlowNodeAddButtonProps) {
  const { t } = useTranslation()
  const flow = useReactFlow()
  const readOnly = useAgentStore((state) => state.readOnly)
  const hasOutgoingEdge = useAgentStore((state) =>
    state.config.edges.some((edge) => edge.source === nodeId)
  )
  const addConnectedNode = useAgentStore((state) => state.addConnectedNode)

  const [open, setOpen] = useState(false)
  const [tooltipOpen, setTooltipOpen] = useState(false)

  if (readOnly) {
    return null
  }

  function handleAdd(type: CreatableNodeType) {
    const { nodes, tools } = useAgentStore.getState().config
    const sourceNode = nodes.find((node) => node.id === nodeId)
    const position = sourceNode
      ? getConnectedNodePosition(sourceNode, nodes)
      : getNextNodePosition(nodes)

    setOpen(false)
    addConnectedNode(nodeId, createFlowNode(type, position, tools))

    flow.setCenter(position.x + SIDE_PANEL_OFFSET_PX, position.y, {
      zoom: FOCUS_ZOOM,
      duration: 800,
    })
  }

  return (
    <div
      className={cn(
        "nopan nodrag absolute top-[calc(100%+4px)] left-1/2 z-10 flex -translate-x-1/2 flex-col items-center px-2 transition-opacity",
        hasOutgoingEdge &&
          !open &&
          "pointer-events-none opacity-0 group-hover/node:pointer-events-auto group-hover/node:opacity-100"
      )}
    >
      <div className="h-2 w-px bg-muted-foreground/40" />
      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen)
          if (nextOpen) {
            setTooltipOpen(false)
          }
        }}
      >
        <Tooltip open={!open && tooltipOpen} onOpenChange={setTooltipOpen}>
          <TooltipTrigger
            render={
              <PopoverTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon-xs"
                    aria-label={t("components.agents.add_node_button.trigger")}
                    onClick={(event) => event.stopPropagation()}
                    onMouseDown={(event) => event.stopPropagation()}
                    className="rounded-full"
                  />
                }
              />
            }
          >
            <Plus strokeWidth={2.5} />
          </TooltipTrigger>
          <TooltipContent side="bottom">
            {t("components.agents.add_node_button.trigger")}
          </TooltipContent>
        </Tooltip>
        <PopoverContent
          align="center"
          side="bottom"
          sideOffset={8}
          onClick={(event) => event.stopPropagation()}
          onMouseDown={(event) => event.stopPropagation()}
          className="w-52"
        >
          <NodePicker onSelect={handleAdd} />
        </PopoverContent>
      </Popover>
    </div>
  )
}
