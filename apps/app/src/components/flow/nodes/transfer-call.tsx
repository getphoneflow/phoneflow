import { Handle, type Node, type NodeProps, Position } from "@xyflow/react"
import { PhoneForwarded } from "lucide-react"

import type { FlowTransferCallNode } from "@workspace/shared/api/agent-config/types"
import { useTranslation } from "@/lib/i18n"
import { FlowNodeAddButton } from "./add-button"
import { FlowNodeBase } from "./base"

type TransferCallNodeType = Node<FlowTransferCallNode["data"], "transfer_call">

export function TransferCallNode({
  id,
  data,
  selected,
}: NodeProps<TransferCallNodeType>) {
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
          <PhoneForwarded className="size-3.5 text-pink-500" />
        </span>
        <span className="truncate text-sm font-medium text-foreground">
          {data.name?.trim() || t("components.flow.nodes.transfer_call.title")}
        </span>
      </div>
      <div className="border-t border-border" />
      <div className="p-3 text-xs">
        <div className="truncate text-muted-foreground">
          {data.destination?.trim() ||
            t("components.flow.nodes.transfer_call.no_destination")}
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
