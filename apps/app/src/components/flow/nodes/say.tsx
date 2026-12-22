import { Handle, type Node, type NodeProps, Position } from "@xyflow/react"
import { MessageSquare } from "lucide-react"

import type { FlowSayNode } from "@workspace/shared/api/agent-config/types"
import { useTranslation } from "@/lib/i18n"
import { FlowNodeAddButton } from "./add-button"
import { FlowNodeBase } from "./base"

type SayNodeType = Node<FlowSayNode["data"], "say">

export function SayNode({ id, data, selected }: NodeProps<SayNodeType>) {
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
          <MessageSquare className="size-3.5 text-orange-500" />
        </span>
        <span className="truncate text-sm font-medium text-foreground">
          {data.name?.trim() || t("components.flow.nodes.say.title")}
        </span>
      </div>
      <div className="border-t border-border" />
      <div className="p-3">
        <div className="line-clamp-6 whitespace-pre-wrap wrap-break-word text-xs text-muted-foreground">
          {data.text?.trim() || t("components.flow.nodes.say.no_message")}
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
