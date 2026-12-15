import {
  Agent,
  ChatContext,
  type JobContext,
  log,
  type ModelSettings,
  type ToolContext,
  tool,
} from "@livekit/agents"
import { z } from "zod"

import type { ExtractVariablesTool } from "@workspace/shared/api/agent-config/types"
import type { CallSipConnection } from "@workspace/shared/api/calls/types"
import { evaluateExpression } from "@/flow/expression"
import {
  EXTRACT_INSTRUCTIONS,
  KNOWLEDGE_INSTRUCTIONS,
  PLATFORM_INSTRUCTIONS,
  TRANSITION_INSTRUCTIONS,
} from "@/flow/prompts"
import { createSendDtmfTool } from "@/flow/tools/dtmf"
import { createKnowledgeBaseTool } from "@/flow/tools/knowledge-base"
import { createSkipTurnTool } from "@/flow/tools/skip-turn"
import { createTransferCallTool } from "@/flow/tools/transfer-call"
import { createWebhookTool, runWebhookTool } from "@/flow/tools/webhook"
import type {
  FlowConversationNode,
  FlowEdge,
  FlowGraph,
  FlowNode,
} from "@/flow/types"
import type { Variables } from "@/flow/variables"
import { sendDtmf } from "@/lib/dtmf"
import type { Transcript } from "@/lib/transcript"
import { transferCall } from "@/lib/transfer"

const E164_PATTERN = /^\+[1-9]\d{1,14}$/

function buildNodeInstructions(
  graph: FlowGraph,
  node: FlowConversationNode,
  variables: Variables
) {
  const parts = [PLATFORM_INSTRUCTIONS]

  if (graph.globalPrompt) {
    parts.push(variables.replace(graph.globalPrompt))
  }

  parts.push(variables.replace(node.prompt))

  if (node.documentIds?.length) {
    parts.push(KNOWLEDGE_INSTRUCTIONS)
  }

  if (node.extractVariables) {
    parts.push(EXTRACT_INSTRUCTIONS)
  }

  if (node.outgoingEdges.some((edge) => edge.condition.type === "prompt")) {
    parts.push(TRANSITION_INSTRUCTIONS)
  }

  return parts.join("\n\n")
}

export class FlowAgent extends Agent {
  private readonly graph: FlowGraph
  private readonly variables: Variables
  private readonly sip: CallSipConnection | null
  private readonly room: JobContext["room"]
  private readonly organizationId: string
  private readonly transcript: Transcript

  constructor(
    graph: FlowGraph,
    variables: Variables,
    sip: CallSipConnection | null,
    room: JobContext["room"],
    organizationId: string,
    transcript: Transcript
  ) {
    super({ instructions: PLATFORM_INSTRUCTIONS })

    this.graph = graph
    this.variables = variables
    this.sip = sip
    this.room = room
    this.organizationId = organizationId
    this.transcript = transcript
  }

  private async publishActiveNode(node: FlowNode) {
    await this.room.localParticipant?.setAttributes({
      active_node_id: node.id,
    })
  }

  private buildNodeTools(node: FlowConversationNode) {
    const tools = []
    let conditionIndex = 0

    for (const edge of node.outgoingEdges) {
      if (edge.condition.type !== "prompt") {
        continue
      }

      conditionIndex++

      tools.push(
        tool({
          name: `notify_condition_${conditionIndex}_met`,
          description: `Call this tool when the following condition is met: ${this.variables.replace(edge.condition.prompt)}`,
          execute: async () => {
            await this.transitionTo(edge.targetNode)
          },
        })
      )
    }

    if (node.endCall) {
      const description = this.variables.replace(node.endCall.description)
      tools.push(
        tool({
          name: "end_call",
          description,
          execute: async (_args, { ctx }) => {
            await ctx.waitForPlayout()
            ctx.session.shutdown({ reason: "agent_hangup" })
          },
        })
      )
    }

    if (node.extractVariables) {
      tools.push(this.buildExtractTool(node, node.extractVariables))
    }

    if (node.ivrNavigation) {
      tools.push(createSendDtmfTool(node.ivrNavigation, this.variables))
    }

    if (node.skipTurn) {
      tools.push(createSkipTurnTool(node.skipTurn, this.variables))
    }

    if (node.transferCall && this.sip) {
      tools.push(
        createTransferCallTool(node.transferCall, this.variables, this.sip)
      )
    }

    if (node.documentIds?.length) {
      tools.push(
        createKnowledgeBaseTool({
          organizationId: this.organizationId,
          documentIds: node.documentIds,
        })
      )
    }

    for (const toolId of node.toolIds ?? []) {
      const definition = this.graph.tools.find((entry) => entry.id === toolId)
      if (definition?.type === "webhook") {
        tools.push(createWebhookTool(definition, this.variables))
      }
    }

    return tools
  }

  private buildExtractTool(
    node: FlowConversationNode,
    extractVariables: ExtractVariablesTool
  ) {
    const shape: Record<string, z.ZodType> = {}

    for (const variable of extractVariables.variables) {
      let field: z.ZodType =
        variable.type === "number"
          ? z.number()
          : variable.type === "boolean"
            ? z.boolean()
            : z.string()

      if (variable.description) {
        field = field.describe(this.variables.replace(variable.description))
      }

      shape[variable.key] = field.optional()
    }

    return tool({
      name: "extract_variables",
      description:
        "Call this tool when the user provides some of the requested values",
      parameters: z.object(shape),
      execute: async (args) => {
        for (const [key, value] of Object.entries(args)) {
          this.variables.set(key, String(value))
        }

        const target = this.matchedTarget(node)
        if (target) {
          await this.transitionTo(target)
        }
      },
    })
  }

  private matchedTarget(node: {
    outgoingEdges: FlowEdge[]
  }): FlowNode | undefined {
    const edge = node.outgoingEdges.find(
      (candidate) =>
        candidate.condition.type === "always" ||
        (candidate.condition.type === "expression" &&
          evaluateExpression(candidate.condition, this.variables))
    )
    return edge?.targetNode
  }

  private async transitionTo(node: FlowNode, speak = true) {
    this.transcript.transition(node)
    await this.publishActiveNode(node)

    if (node.type === "end") {
      this.session.shutdown({ reason: "agent_hangup" })
      return
    }

    if (node.type === "conversation") {
      await this.updateInstructions(
        buildNodeInstructions(this.graph, node, this.variables)
      )
      await this.updateTools(this.buildNodeTools(node))
      if (speak) {
        await this.enterNode(node)
      }
      return
    }

    if (node.type === "say") {
      await this.session.say(this.variables.replace(node.text)).waitForPlayout()
    } else if (node.type === "tool") {
      const definition = this.graph.tools.find(
        (entry) => entry.id === node.toolId
      )
      if (definition?.type === "webhook") {
        await runWebhookTool(
          definition,
          this.variables,
          this.session.llm,
          this.chatCtx
        )
      }
    } else if (node.type === "transfer_call") {
      const destination = this.variables.replace(node.destination).trim()
      if (this.sip && E164_PATTERN.test(destination)) {
        try {
          await transferCall(
            this.sip,
            this.room.name!,
            destination,
            node.timeoutSec
          )
          this.session.shutdown({ reason: "transferred" })
          return
        } catch (error) {
          log().warn({ error, destination }, "Transfer call node failed")
        }
      }
    } else if (node.type === "press_digit") {
      if (node.delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, node.delayMs))
      }
      const digits = this.variables.replace(node.digits).trim()
      if (/^[0-9*#]+$/.test(digits)) {
        await sendDtmf(this.room, digits)
      }
    }

    const target = this.matchedTarget(node)
    if (target) {
      await this.transitionTo(
        target,
        node.type === "say" && target.type === "conversation" ? false : speak
      )
    } else {
      this.session.shutdown({ reason: "error" })
    }
  }

  private async enterNode(node: FlowConversationNode) {
    const speech = this.session.generateReply()

    const target = this.matchedTarget(node)
    if (target) {
      await speech.waitForPlayout()
      await this.transitionTo(target)
    }
  }

  override async onEnter() {
    const startNode = this.graph.startNode
    await this.publishActiveNode(startNode)

    const target = this.matchedTarget(startNode)
    if (target) {
      await this.transitionTo(target, startNode.startSpeaker !== "user")
    }
  }

  override llmNode(
    chatCtx: ChatContext,
    toolCtx: ToolContext,
    modelSettings: ModelSettings
  ) {
    const cleaned = new ChatContext(
      chatCtx.items.filter(
        (item) => !("name" in item && item.name.startsWith("notify_condition_"))
      )
    )

    return super.llmNode(cleaned, toolCtx, modelSettings)
  }
}
