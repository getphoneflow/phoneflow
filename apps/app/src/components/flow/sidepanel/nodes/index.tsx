import type { FlowNodeConfig } from "@workspace/shared/api/agent-config/types"
import { ConversationNodePanel } from "./conversation"
import { EndNodePanel } from "./end"
import { PressDigitNodePanel } from "./press-digit"
import { SayNodePanel } from "./say"
import { StartNodePanel } from "./start"
import { ToolNodePanel } from "./tool"
import { TransferCallNodePanel } from "./transfer-call"

type NodePanelProps = {
  node: FlowNodeConfig
}

export function NodePanel({ node }: NodePanelProps) {
  switch (node.type) {
    case "start":
      return <StartNodePanel node={node} />
    case "conversation":
      return <ConversationNodePanel node={node} />
    case "say":
      return <SayNodePanel node={node} />
    case "tool":
      return <ToolNodePanel node={node} />
    case "transfer_call":
      return <TransferCallNodePanel node={node} />
    case "press_digit":
      return <PressDigitNodePanel node={node} />
    case "end":
      return <EndNodePanel node={node} />
  }
}
