import { ChatContext, llm, log, tool } from "@livekit/agents"
import { z } from "zod"

import type { WebhookTool } from "@workspace/shared/api/agent-config/types"
import type { Variables } from "@/flow/variables"
import { parseJsonObject } from "@/lib/json"
import { executeWebhook } from "@/lib/webhook"

export function createWebhookTool(
  definition: WebhookTool,
  variables: Variables
) {
  const shape: Record<string, z.ZodType> = {}

  for (const parameter of definition.parameters) {
    let field: z.ZodType =
      parameter.type === "number"
        ? z.number()
        : parameter.type === "boolean"
          ? z.boolean()
          : z.string()

    const description = variables.replace(parameter.description).trim()
    if (description) {
      field = field.describe(description)
    }
    if (!parameter.required) {
      field = field.optional()
    }

    shape[parameter.name] = field
  }

  return tool({
    name: definition.name,
    description: variables.replace(definition.description),
    parameters: z.object(shape),
    execute: (args) => executeWebhook(definition, variables, args),
  })
}

export async function runWebhookTool(
  definition: WebhookTool,
  variables: Variables,
  model: llm.LLM | llm.RealtimeModel | undefined,
  chatCtx: ChatContext
) {
  let args: Record<string, unknown> = {}

  if (definition.parameters.length > 0 && model instanceof llm.LLM) {
    const items = chatCtx.items.filter(
      (item) =>
        !(item.type === "message" && item.role === "system") &&
        !("name" in item && item.name.startsWith("notify_condition_"))
    )

    try {
      const response = await model
        .chat({
          chatCtx: new ChatContext(items),
          toolCtx: [createWebhookTool(definition, variables)],
          toolChoice: {
            type: "function",
            function: { name: definition.name },
          },
        })
        .collect()

      const match = response.toolCalls.find(
        (call) => call.name === definition.name
      )
      if (match) {
        args = parseJsonObject(match.args)
      }
    } catch (error) {
      log().warn(
        { error },
        `Failed to extract arguments for tool ${definition.name}`
      )
    }
  }

  return executeWebhook(definition, variables, args)
}
