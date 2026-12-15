import { z } from "zod"

import { BACKGROUND_AUDIO_IDS } from "@workspace/shared/constants/background-audio"
import { modelConfigSchema } from "@workspace/shared/models/parameters"

const E164_PATTERN = /^\+[1-9]\d{1,14}$/
const VARIABLE_PLACEHOLDER_PATTERN = /\{\{\s*([a-z0-9_]+)\s*\}\}/g
const HAS_VARIABLE_PLACEHOLDER_PATTERN = /\{\{\s*[a-z0-9_]+\s*\}\}/

const reservedVariableKeys = new Set([
  "date",
  "time",
  "timezone",
  "direction",
  "phone_number",
  "agent_number",
])

function requiredString(message: string) {
  return z.string().trim().min(1, message)
}

export const turnHandlingConfigSchema = z
  .object({
    turnDetection: z.enum(["stt", "vad"]),
    endpointing: z.discriminatedUnion("mode", [
      z
        .object({
          mode: z.literal("fixed"),
          minDelay: z.number().int().nonnegative(),
          maxDelay: z.number().int().nonnegative(),
        })
        .strict(),
      z
        .object({
          mode: z.literal("dynamic"),
          minDelay: z.number().int().nonnegative(),
          maxDelay: z.number().int().nonnegative(),
          alpha: z.number().min(0).max(1),
        })
        .strict(),
    ]),
    preemptiveGeneration: z.discriminatedUnion("enabled", [
      z.object({ enabled: z.literal(false) }).strict(),
      z
        .object({
          enabled: z.literal(true),
          preemptiveTts: z.boolean(),
          maxSpeechDuration: z.number().int().positive(),
          maxRetries: z.number().int().positive(),
        })
        .strict(),
    ]),
    interruption: z.discriminatedUnion("enabled", [
      z.object({ enabled: z.literal(false) }).strict(),
      z
        .object({
          enabled: z.literal(true),
          discardAudioIfUninterruptible: z.boolean(),
          minDuration: z.number().int().nonnegative(),
          minWords: z.number().int().nonnegative(),
          falseInterruptionTimeout: z.number().int().nonnegative(),
          resumeFalseInterruption: z.boolean(),
        })
        .strict(),
    ]),
  })
  .strict()

export const backgroundAudioSchema = z
  .object({
    sound: z.enum(BACKGROUND_AUDIO_IDS),
    volume: z.number().min(0).max(1),
  })
  .strict()

export const callSettingsSchema = z
  .object({
    maxDurationSec: z.number().int().positive(),
    idleTimeoutSec: z.number().int().positive(),
    maxIdleMessages: z.number().int().positive(),
    endOnSilenceSec: z.number().int().positive(),
  })
  .strict()

const variableKeySchema = requiredString(
  "schemas.agent_config.variable_key.required"
)
  .regex(/^[a-z0-9_]+$/, "schemas.agent_config.variable_key.format")
  .refine(
    (key) => !reservedVariableKeys.has(key),
    "schemas.agent_config.variable_key.reserved"
  )

export const dynamicVariableSchema = z
  .object({
    key: variableKeySchema,
    defaultValue: z.string().exactOptional(),
  })
  .strict()

export const extractVariableSchema = z
  .object({
    key: variableKeySchema,
    type: z.enum(["string", "number", "boolean"]),
    description: z.string().trim(),
  })
  .strict()

export const endCallToolSchema = z
  .object({
    description: requiredString(
      "schemas.agent_config.end_call_tool.description.required"
    ),
  })
  .strict()

export const extractVariablesToolSchema = z
  .object({
    variables: z
      .array(extractVariableSchema)
      .min(1, "schemas.agent_config.extract_variables_tool.variables.min"),
  })
  .strict()
  .superRefine((value, ctx) => {
    const keys = new Set<string>()
    value.variables.forEach((variable, index) => {
      if (keys.has(variable.key)) {
        ctx.addIssue({
          code: "custom",
          path: ["variables", index, "key"],
          message:
            "schemas.agent_config.extract_variables_tool.variables.duplicate_key",
        })
      }
      keys.add(variable.key)
    })
  })

export const ivrNavigationToolSchema = z
  .object({
    description: requiredString(
      "schemas.agent_config.ivr_navigation_tool.description.required"
    ),
  })
  .strict()

export const skipTurnToolSchema = z
  .object({
    description: requiredString(
      "schemas.agent_config.skip_turn_tool.description.required"
    ),
  })
  .strict()

export const transferCallDestinationSchema = z
  .object({
    number: z.e164(),
    condition: requiredString(
      "schemas.agent_config.transfer_call_destination.condition.required"
    ),
  })
  .strict()

export const transferCallToolSchema = z
  .object({
    destinations: z
      .array(transferCallDestinationSchema)
      .min(1, "schemas.agent_config.transfer_call_tool.destinations.min"),
  })
  .strict()
  .superRefine((value, ctx) => {
    const numbers = new Set<string>()
    value.destinations.forEach((destination, index) => {
      if (numbers.has(destination.number)) {
        ctx.addIssue({
          code: "custom",
          path: ["destinations", index, "number"],
          message:
            "schemas.agent_config.transfer_call_tool.destinations.duplicate_number",
        })
      }
      numbers.add(destination.number)
    })
  })

const toolParameterSchema = z
  .object({
    name: requiredString(
      "schemas.agent_config.tool_parameter.name.required"
    ).regex(/^[a-z0-9_]+$/, "schemas.agent_config.tool_parameter.name.format"),
    type: z.enum(["string", "number", "boolean"]),
    description: z.string(),
    required: z.boolean(),
  })
  .strict()

const toolKeyValueSchema = z
  .object({
    key: requiredString("schemas.agent_config.tool_key_value.key.required"),
    value: requiredString("schemas.agent_config.tool_key_value.value.required"),
  })
  .strict()

const responseVariableSchema = z
  .object({
    name: requiredString("schemas.agent_config.response_variable.name.required")
      .regex(
        /^[a-z0-9_]+$/,
        "schemas.agent_config.response_variable.name.format"
      )
      .refine(
        (name) => !reservedVariableKeys.has(name),
        "schemas.agent_config.response_variable.name.reserved"
      ),
    path: requiredString(
      "schemas.agent_config.response_variable.path.required"
    ),
  })
  .strict()

const reservedToolNames = new Set([
  "end_call",
  "extract_variables",
  "send_dtmf",
  "skip_turn",
  "transfer_call",
])

export const webhookToolSchema = z
  .object({
    id: z.string().trim().min(1),
    type: z.literal("webhook"),
    name: requiredString("schemas.agent_config.webhook_tool.name.required")
      .regex(/^[a-z0-9_]+$/, "schemas.agent_config.webhook_tool.name.format")
      .refine(
        (name) =>
          !reservedToolNames.has(name) && !name.startsWith("notify_condition_"),
        "schemas.agent_config.webhook_tool.name.reserved"
      ),
    description: requiredString(
      "schemas.agent_config.webhook_tool.description.required"
    ),
    parameters: z.array(toolParameterSchema),
    method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]),
    url: requiredString("schemas.agent_config.webhook_tool.url.required"),
    timeoutMs: z.number().int().min(1000).max(600_000),
    maxRetries: z.number().int().min(0).max(5),
    headers: z.array(toolKeyValueSchema),
    queryParameters: z.array(toolKeyValueSchema),
    body: z.string().refine((value) => {
      try {
        if (value.trim()) JSON.parse(value)
        return true
      } catch {
        return false
      }
    }, "schemas.agent_config.webhook_tool.body.json"),
    responseVariables: z.array(responseVariableSchema),
  })
  .strict()

export const agentToolSchema = z.discriminatedUnion("type", [webhookToolSchema])

const nodePositionSchema = z.object({ x: z.number(), y: z.number() })

const transferDestinationSchema = requiredString(
  "schemas.agent_config.flow_node_config.transfer_call_destination.required"
).refine(
  (value) =>
    value.length === 0 ||
    E164_PATTERN.test(value) ||
    HAS_VARIABLE_PLACEHOLDER_PATTERN.test(value),
  "schemas.agent_config.flow_node_config.transfer_call_destination.invalid"
)

const pressDigitsSchema = requiredString(
  "schemas.agent_config.flow_node_config.press_digit_digits.required"
).refine((value) => {
  if (value.length === 0) return true
  const stripped = value.replace(VARIABLE_PLACEHOLDER_PATTERN, "")
  return /^[0-9*#]*$/.test(stripped)
}, "schemas.agent_config.flow_node_config.press_digit_digits.invalid")

const nodeNameSchema = requiredString(
  "schemas.agent_config.flow_node_config.name.required"
)

export const flowNodeConfigSchema = z.discriminatedUnion("type", [
  z.object({
    id: z.string().trim().min(1),
    type: z.literal("start"),
    position: nodePositionSchema,
    data: z
      .object({
        name: nodeNameSchema,
        startSpeaker: z.enum(["agent", "user"]),
      })
      .strict(),
  }),
  z.object({
    id: z.string().trim().min(1),
    type: z.literal("conversation"),
    position: nodePositionSchema,
    data: z
      .object({
        name: nodeNameSchema,
        prompt: requiredString(
          "schemas.agent_config.flow_node_config.conversation_prompt.required"
        ),
        endCall: endCallToolSchema.optional(),
        extractVariables: extractVariablesToolSchema.optional(),
        ivrNavigation: ivrNavigationToolSchema.optional(),
        skipTurn: skipTurnToolSchema.optional(),
        transferCall: transferCallToolSchema.optional(),
        toolIds: z.array(z.string().trim().min(1)).optional(),
        documentIds: z.array(z.uuid()).max(50).optional(),
      })
      .strict(),
  }),
  z.object({
    id: z.string().trim().min(1),
    type: z.literal("say"),
    position: nodePositionSchema,
    data: z
      .object({
        name: nodeNameSchema,
        text: requiredString(
          "schemas.agent_config.flow_node_config.say_text.required"
        ),
      })
      .strict(),
  }),
  z.object({
    id: z.string().trim().min(1),
    type: z.literal("tool"),
    position: nodePositionSchema,
    data: z
      .object({
        name: nodeNameSchema,
        toolId: requiredString(
          "schemas.agent_config.flow_node_config.tool_id.required"
        ),
      })
      .strict(),
  }),
  z.object({
    id: z.string().trim().min(1),
    type: z.literal("transfer_call"),
    position: nodePositionSchema,
    data: z
      .object({
        name: nodeNameSchema,
        destination: transferDestinationSchema,
        timeoutSec: z
          .number(
            "schemas.agent_config.flow_node_config.transfer_call_timeout.invalid"
          )
          .int(
            "schemas.agent_config.flow_node_config.transfer_call_timeout.invalid"
          )
          .min(
            1,
            "schemas.agent_config.flow_node_config.transfer_call_timeout.invalid"
          )
          .max(
            120,
            "schemas.agent_config.flow_node_config.transfer_call_timeout.invalid"
          ),
      })
      .strict(),
  }),
  z.object({
    id: z.string().trim().min(1),
    type: z.literal("press_digit"),
    position: nodePositionSchema,
    data: z
      .object({
        name: nodeNameSchema,
        digits: pressDigitsSchema,
        delayMs: z
          .number(
            "schemas.agent_config.flow_node_config.press_digit_delay.invalid"
          )
          .int(
            "schemas.agent_config.flow_node_config.press_digit_delay.invalid"
          )
          .min(
            0,
            "schemas.agent_config.flow_node_config.press_digit_delay.invalid"
          )
          .max(
            10_000,
            "schemas.agent_config.flow_node_config.press_digit_delay.invalid"
          ),
      })
      .strict(),
  }),
  z.object({
    id: z.string().trim().min(1),
    type: z.literal("end"),
    position: nodePositionSchema,
    data: z
      .object({
        name: nodeNameSchema,
      })
      .strict(),
  }),
])

export const expressionOperatorSchema = z.enum([
  "greater_than",
  "greater_or_equal",
  "less_than",
  "less_or_equal",
  "equals",
  "not_equals",
  "contains",
  "not_contains",
  "exists",
  "not_exists",
])

const valuelessOperators = new Set<z.infer<typeof expressionOperatorSchema>>([
  "exists",
  "not_exists",
])

export const expressionConditionSchema = z
  .object({
    variable: requiredString(
      "schemas.agent_config.expression_condition.variable.required"
    ),
    operator: expressionOperatorSchema,
    value: z.string().optional(),
  })
  .strict()
  .refine(
    (condition) =>
      valuelessOperators.has(condition.operator) ||
      (condition.value?.trim().length ?? 0) > 0,
    {
      message: "schemas.agent_config.expression_condition.value.required",
      path: ["value"],
    }
  )

export const flowEdgeConditionSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("prompt"),
      prompt: requiredString(
        "schemas.agent_config.flow_edge_condition.prompt.required"
      ),
    })
    .strict(),
  z
    .object({
      type: z.literal("expression"),
      match: z.enum(["all", "any"]),
      conditions: z
        .array(expressionConditionSchema)
        .min(1, "schemas.agent_config.flow_edge_condition.conditions.min"),
    })
    .strict(),
  z.object({ type: z.literal("always") }).strict(),
])

export const flowEdgeConfigSchema = z.object({
  id: z.string().trim().min(1),
  source: z.string().trim().min(1),
  target: z.string().trim().min(1),
  data: z.object({
    condition: flowEdgeConditionSchema,
  }),
})

type FlowNodeLike = z.infer<typeof flowNodeConfigSchema>
type FlowEdgeConditionLike = z.infer<typeof flowEdgeConditionSchema>

function isDeterministicNode(node: FlowNodeLike) {
  return (
    node.type === "start" ||
    node.type === "say" ||
    node.type === "tool" ||
    node.type === "press_digit"
  )
}

export function allowedEdgeConditionsForNode(
  node: FlowNodeLike
): FlowEdgeConditionLike["type"][] {
  if (isDeterministicNode(node)) {
    return ["always", "expression"]
  }
  if (node.type === "conversation") {
    return ["prompt", "expression", "always"]
  }
  if (node.type === "transfer_call") {
    return ["always"]
  }
  return []
}

export function defaultEdgeConditionForNode(
  node: FlowNodeLike,
  existingOutgoingCount = 0
): FlowEdgeConditionLike {
  if (node.type === "transfer_call") {
    return { type: "always" }
  }
  if (isDeterministicNode(node)) {
    if (existingOutgoingCount === 0) {
      return { type: "always" }
    }
    return {
      type: "expression",
      match: "all",
      conditions: [{ variable: "", operator: "equals", value: "" }],
    }
  }
  return { type: "prompt", prompt: "Transition condition" }
}

export const agentConfigSchema = z
  .object({
    stt: modelConfigSchema("stt"),
    llm: modelConfigSchema("llm"),
    tts: modelConfigSchema("tts"),
    turnHandling: turnHandlingConfigSchema,
    backgroundAudio: backgroundAudioSchema.exactOptional(),
    call: callSettingsSchema,
    globalPrompt: z.string(),
    timezone: z.string(),
    dynamicVariables: z.array(dynamicVariableSchema),
    tools: z.array(agentToolSchema),
    nodes: z
      .array(flowNodeConfigSchema)
      .min(1, "schemas.agent_config.agent_config.nodes.min"),
    edges: z.array(flowEdgeConfigSchema),
  })
  .superRefine((config, ctx) => {
    const toolIds = new Set<string>()
    const toolNames = new Set<string>()

    config.tools.forEach((tool, index) => {
      if (toolIds.has(tool.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["tools", index, "id"],
          message: "schemas.agent_config.agent_config.tools.duplicate",
        })
      }
      toolIds.add(tool.id)

      if (toolNames.has(tool.name)) {
        ctx.addIssue({
          code: "custom",
          path: ["tools", index, "name"],
          message: "schemas.agent_config.agent_config.tools.duplicate_name",
        })
      }
      toolNames.add(tool.name)

      if (tool.type !== "webhook") {
        return
      }

      const parameterNames = new Set<string>()
      tool.parameters.forEach((parameter, parameterIndex) => {
        if (parameterNames.has(parameter.name)) {
          ctx.addIssue({
            code: "custom",
            path: ["tools", index, "parameters", parameterIndex, "name"],
            message:
              "schemas.agent_config.agent_config.tools.duplicate_parameter_name",
          })
        }
        parameterNames.add(parameter.name)
      })

      const responseNames = new Set<string>()
      tool.responseVariables.forEach((variable, variableIndex) => {
        if (responseNames.has(variable.name)) {
          ctx.addIssue({
            code: "custom",
            path: ["tools", index, "responseVariables", variableIndex, "name"],
            message:
              "schemas.agent_config.agent_config.tools.duplicate_response_variable",
          })
        }
        responseNames.add(variable.name)
      })
    })

    const nodesById = new Map<string, FlowNodeLike>()
    let startCount = 0

    config.nodes.forEach((node, index) => {
      if (nodesById.has(node.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["nodes", index],
          message: "schemas.agent_config.agent_config.nodes.duplicate",
        })
      }
      nodesById.set(node.id, node)

      if (node.type === "start") {
        startCount += 1
      }

      if (node.type === "conversation" && node.data.toolIds) {
        const seenToolIds = new Set<string>()
        node.data.toolIds.forEach((toolId, toolIndex) => {
          if (!toolIds.has(toolId)) {
            ctx.addIssue({
              code: "custom",
              path: ["nodes", index, "data", "toolIds", toolIndex],
              message: "schemas.agent_config.agent_config.nodes.unknown_tool",
            })
          }
          if (seenToolIds.has(toolId)) {
            ctx.addIssue({
              code: "custom",
              path: ["nodes", index, "data", "toolIds", toolIndex],
              message: "schemas.agent_config.agent_config.nodes.duplicate_tool",
            })
          }
          seenToolIds.add(toolId)
        })
      }

      if (node.type === "tool" && !toolIds.has(node.data.toolId)) {
        ctx.addIssue({
          code: "custom",
          path: ["nodes", index, "data", "toolId"],
          message: "schemas.agent_config.agent_config.nodes.unknown_tool",
        })
      }
    })

    if (startCount === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["nodes"],
        message: "schemas.agent_config.agent_config.nodes.start_required",
      })
    } else if (startCount > 1) {
      config.nodes.forEach((node, index) => {
        if (node.type === "start") {
          ctx.addIssue({
            code: "custom",
            path: ["nodes", index],
            message: "schemas.agent_config.agent_config.nodes.start_only_one",
          })
        }
      })
    }

    const edgeIds = new Set<string>()
    const sourceTargetKeys = new Set<string>()
    const edgesBySource = new Map<string, number>()

    config.edges.forEach((edge, index) => {
      if (edgeIds.has(edge.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["edges", index],
          message: "schemas.agent_config.agent_config.edges.duplicate",
        })
      }
      edgeIds.add(edge.id)

      const sourceNode = nodesById.get(edge.source)
      if (!sourceNode || !nodesById.has(edge.target)) {
        ctx.addIssue({
          code: "custom",
          path: ["edges", index],
          message: "schemas.agent_config.agent_config.edges.disconnected",
        })
      } else if (
        !allowedEdgeConditionsForNode(sourceNode).includes(
          edge.data.condition.type
        )
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["edges", index],
          message:
            "schemas.agent_config.agent_config.edges.condition_not_allowed",
        })
      }

      const key = `${edge.source}-${edge.target}`
      if (sourceTargetKeys.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["edges", index],
          message: "schemas.agent_config.agent_config.edges.duplicate",
        })
      }
      sourceTargetKeys.add(key)
      edgesBySource.set(edge.source, (edgesBySource.get(edge.source) ?? 0) + 1)
    })

    config.edges.forEach((edge, index) => {
      if (
        edge.data.condition.type === "always" &&
        (edgesBySource.get(edge.source) ?? 0) > 1
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["edges", index],
          message:
            nodesById.get(edge.source)?.type === "transfer_call"
              ? "schemas.agent_config.agent_config.edges.transfer_failed_alone"
              : "schemas.agent_config.agent_config.edges.always_alone",
        })
      }
    })

    const knownVariables = new Set<string>(reservedVariableKeys)
    const dynamicKeys = new Set<string>()
    config.dynamicVariables.forEach((variable, index) => {
      if (dynamicKeys.has(variable.key)) {
        ctx.addIssue({
          code: "custom",
          path: ["dynamicVariables", index, "key"],
          message:
            "schemas.agent_config.agent_config.dynamic_variables.duplicate_key",
        })
      }
      dynamicKeys.add(variable.key)
      knownVariables.add(variable.key)
    })

    const texts = [config.globalPrompt]
    const expressionKeys: string[] = []
    const webhookRequests: { parameters: string[]; texts: string[] }[] = []

    for (const node of config.nodes) {
      if (node.type === "conversation") {
        const data = node.data
        texts.push(data.prompt)
        if (data.endCall) {
          texts.push(data.endCall.description)
        }
        for (const variable of data.extractVariables?.variables ?? []) {
          knownVariables.add(variable.key)
          texts.push(variable.description)
        }
        if (data.ivrNavigation) {
          texts.push(data.ivrNavigation.description)
        }
        if (data.skipTurn) {
          texts.push(data.skipTurn.description)
        }
        for (const destination of data.transferCall?.destinations ?? []) {
          texts.push(destination.condition)
        }
      } else if (node.type === "say") {
        texts.push(node.data.text)
      } else if (node.type === "transfer_call") {
        texts.push(node.data.destination)
      } else if (node.type === "press_digit") {
        texts.push(node.data.digits)
      }
    }

    for (const edge of config.edges) {
      const condition = edge.data.condition
      if (condition.type === "prompt") {
        texts.push(condition.prompt)
      }
      if (condition.type === "expression") {
        expressionKeys.push(
          ...condition.conditions.map((entry) => entry.variable)
        )
      }
    }
    for (const tool of config.tools) {
      if (tool.type !== "webhook") {
        continue
      }
      for (const variable of tool.responseVariables) {
        knownVariables.add(variable.name)
      }
      texts.push(
        tool.description,
        ...tool.parameters.map((parameter) => parameter.description)
      )
      webhookRequests.push({
        parameters: tool.parameters.map((parameter) => parameter.name),
        texts: [
          tool.url,
          tool.body,
          ...tool.headers.flatMap((header) => [header.key, header.value]),
          ...tool.queryParameters.flatMap((parameter) => [
            parameter.key,
            parameter.value,
          ]),
        ],
      })
    }

    const reported = new Set<string>()
    const reportUnknown = (text: string, keys: Set<string>) => {
      for (const match of text.matchAll(VARIABLE_PLACEHOLDER_PATTERN)) {
        const key = match[1]
        if (!key || keys.has(key) || reported.has(key)) {
          continue
        }
        reported.add(key)
        ctx.addIssue({
          code: "custom",
          message: "schemas.agent_config.agent_config.variables.unknown",
          params: { variable: `{{${key}}}` },
        })
      }
    }

    for (const text of texts) {
      reportUnknown(text, knownVariables)
    }
    for (const key of expressionKeys) {
      const name = key.trim()
      if (!name || knownVariables.has(name) || reported.has(name)) {
        continue
      }
      reported.add(name)
      if (/^[a-z0-9_]+$/.test(name)) {
        ctx.addIssue({
          code: "custom",
          message: "schemas.agent_config.agent_config.variables.unknown",
          params: { variable: `{{${name}}}` },
        })
      } else {
        ctx.addIssue({
          code: "custom",
          message: "schemas.agent_config.variable_key.format",
        })
      }
    }
    for (const request of webhookRequests) {
      const keys = new Set([...knownVariables, ...request.parameters])
      for (const text of request.texts) {
        reportUnknown(text, keys)
      }
    }
  })
