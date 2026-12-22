import { Handle, type Node, type NodeProps, Position } from "@xyflow/react"
import { Play } from "lucide-react"

import type { FlowStartNode } from "@workspace/shared/api/agent-config/types"
import { useTranslation } from "@/lib/i18n"
import { FlowNodeAddButton } from "./add-button"
import { FlowNodeBase } from "./base"

type StartNodeType = Node<FlowStartNode["data"], "start">

export function StartNode({ id, data, selected }: NodeProps<StartNodeType>) {
  const { t } = useTranslation()

  return (
    <FlowNodeBase id={id} selected={selected}>
      <div className="mx-3 my-3 flex items-center space-x-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border">
          <Play className="size-3.5 text-green-600" />
        </span>
        <span className="truncate text-sm font-medium text-foreground">
          {data.name?.trim() || t("components.flow.nodes.start.title")}
        </span>
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        className="size-2! rounded-full! border-2! border-muted-foreground! bg-popover!"
      />
      <FlowNodeAddButton nodeId={id} />
    </FlowNodeBase>
  )
}
