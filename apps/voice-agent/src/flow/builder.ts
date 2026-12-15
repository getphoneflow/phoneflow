import type { AgentConfig } from "@workspace/shared/api/agent-config/types"
import type { FlowEdge, FlowGraph, FlowNode, FlowStartNode } from "@/flow/types"

export function buildFlowGraph(config: AgentConfig) {
  const nodesById = new Map<string, FlowNode>()
  let startNode: FlowStartNode | undefined

  for (const node of config.nodes) {
    let flowNode: FlowNode

    if (node.type === "start") {
      flowNode = {
        id: node.id,
        type: node.type,
        name: node.data.name,
        startSpeaker: node.data.startSpeaker,
        outgoingEdges: [],
      }
      startNode = flowNode
    } else if (node.type === "conversation") {
      flowNode = {
        id: node.id,
        type: node.type,
        name: node.data.name,
        prompt: node.data.prompt,
        outgoingEdges: [],
      }

      if (node.data.endCall) {
        flowNode.endCall = node.data.endCall
      }

      if (node.data.extractVariables) {
        flowNode.extractVariables = node.data.extractVariables
      }

      if (node.data.ivrNavigation) {
        flowNode.ivrNavigation = node.data.ivrNavigation
      }

      if (node.data.skipTurn) {
        flowNode.skipTurn = node.data.skipTurn
      }

      if (node.data.transferCall) {
        flowNode.transferCall = node.data.transferCall
      }

      if (node.data.toolIds) {
        flowNode.toolIds = node.data.toolIds
      }

      if (node.data.documentIds?.length) {
        flowNode.documentIds = node.data.documentIds
      }
    } else if (node.type === "say") {
      flowNode = {
        id: node.id,
        type: node.type,
        name: node.data.name,
        text: node.data.text,
        outgoingEdges: [],
      }
    } else if (node.type === "tool") {
      flowNode = {
        id: node.id,
        type: node.type,
        name: node.data.name,
        toolId: node.data.toolId,
        outgoingEdges: [],
      }
    } else if (node.type === "transfer_call") {
      flowNode = {
        id: node.id,
        type: node.type,
        name: node.data.name,
        destination: node.data.destination,
        timeoutSec: node.data.timeoutSec,
        outgoingEdges: [],
      }
    } else if (node.type === "press_digit") {
      flowNode = {
        id: node.id,
        type: node.type,
        name: node.data.name,
        digits: node.data.digits,
        delayMs: node.data.delayMs,
        outgoingEdges: [],
      }
    } else if (node.type === "end") {
      flowNode = {
        id: node.id,
        type: node.type,
        name: node.data.name,
      }
    } else {
      throw new Error("Unsupported node type")
    }

    nodesById.set(node.id, flowNode)
  }

  for (const edge of config.edges) {
    const targetNode = nodesById.get(edge.target)!

    const flowEdge: FlowEdge = {
      targetNode,
      condition: edge.data.condition,
    }

    const sourceNode = nodesById.get(edge.source)!
    if (sourceNode.type !== "end") {
      sourceNode.outgoingEdges.push(flowEdge)
    }
  }

  return {
    globalPrompt: config.globalPrompt,
    startNode,
    tools: config.tools,
  } as FlowGraph
}
