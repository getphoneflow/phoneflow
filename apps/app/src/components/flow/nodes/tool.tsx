import { Handle, type Node, type NodeProps, Position } from "@xyflow/react"
import { Webhook } from "lucide-react"

import type { FlowToolNode } from "@workspace/shared/api/agent-config/types"
import { useTranslation } from "@/lib/i18n"
import { useAgentStore } from "@/stores/agent"
import { FlowNodeAddButton } from "./add-button"
import { FlowNodeBase } from "./base"

type ToolNodeType = Node<FlowToolNode["data"], "tool">

export function ToolNode({ id, data, selected }: NodeProps<ToolNodeType>) {
  const { t } = useTranslation()
  const tool = useAgentStore((state) =>
    state.config.tools.find((entry) => entry.id === data.toolId)
  )

  return (
    <FlowNodeBase id={id} selected={selected}>
      <Handle
        type="target"
        position={Position.Top}
        className="size-2! rounded-full! border-2! border-muted-foreground! bg-popover!"
      />
      <div className="mx-3 my-3 flex items-center space-x-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border">
          <Webhook className="size-3.5 text-violet-600" />
        </span>
        <span className="truncate text-sm font-medium text-foreground">
          {data.name?.trim() || t("components.flow.nodes.tool.title")}
        </span>
      </div>
      <div className="border-t border-border" />
      <div className="p-3 text-xs">
        <div className="truncate text-muted-foreground">
          {tool?.name ?? t("components.flow.nodes.tool.no_tool")}
        </div>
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
