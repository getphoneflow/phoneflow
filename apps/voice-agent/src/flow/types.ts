import type {
  AgentTool,
  EndCallTool,
  ExtractVariablesTool,
  FlowEdgeCondition,
  IvrNavigationTool,
  SkipTurnTool,
  TransferCallTool,
} from "@workspace/shared/api/agent-config/types"

export interface FlowStartNode {
  id: string
  type: "start"
  name: string
  startSpeaker: "agent" | "user"
  outgoingEdges: FlowEdge[]
}

export interface FlowConversationNode {
  id: string
  type: "conversation"
  name: string
  prompt: string
  endCall?: EndCallTool
  extractVariables?: ExtractVariablesTool
  ivrNavigation?: IvrNavigationTool
  skipTurn?: SkipTurnTool
  transferCall?: TransferCallTool
  toolIds?: string[]
  documentIds?: string[]
  outgoingEdges: FlowEdge[]
}

export interface FlowSayNode {
  id: string
  type: "say"
  name: string
  text: string
  outgoingEdges: FlowEdge[]
}

export interface FlowToolNode {
  id: string
  type: "tool"
  name: string
  toolId: string
  outgoingEdges: FlowEdge[]
}

export interface FlowTransferCallNode {
  id: string
  type: "transfer_call"
  name: string
  destination: string
  timeoutSec: number
  outgoingEdges: FlowEdge[]
}

export interface FlowPressDigitNode {
  id: string
  type: "press_digit"
  name: string
  digits: string
  delayMs: number
  outgoingEdges: FlowEdge[]
}

export interface FlowEndNode {
  id: string
  type: "end"
  name: string
}

export type FlowNode =
  | FlowStartNode
  | FlowConversationNode
  | FlowSayNode
  | FlowToolNode
  | FlowTransferCallNode
  | FlowPressDigitNode
  | FlowEndNode

export interface FlowEdge {
  condition: FlowEdgeCondition
  targetNode: FlowNode
}

export interface FlowGraph {
  globalPrompt: string
  startNode: FlowStartNode
  tools: AgentTool[]
}
