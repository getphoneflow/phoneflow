import { Handle, type Node, type NodeProps, Position } from "@xyflow/react"
import { PhoneOff } from "lucide-react"

import type { FlowEndNode } from "@workspace/shared/api/agent-config/types"
import { useTranslation } from "@/lib/i18n"
import { FlowNodeBase } from "./base"

type EndNodeType = Node<FlowEndNode["data"], "end">

export function EndNode({ id, data, selected }: NodeProps<EndNodeType>) {
  const { t } = useTranslation()

  return (
    <FlowNodeBase id={id} selected={selected}>
      <Handle
        type="target"
        position={Position.Top}
        className="size-2! rounded-full! border-2! border-muted-foreground! bg-popover!"
      />
      <div className="mx-3 my-3 flex items-center space-x-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border">
          <PhoneOff className="size-3.5 text-red-600" />
        </span>
        <span className="truncate text-sm font-medium text-foreground">
          {data.name?.trim() || t("components.flow.nodes.end.title")}
        </span>
      </div>
    </FlowNodeBase>
  )
}
