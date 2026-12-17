/// <reference types="node" />

import { describe, expect, it } from "vitest"

import { createDefaultAgentConfig } from "@workspace/shared/agents/templates/defaults"
import { agentConfigSchema } from "@workspace/shared/api/agent-config/schemas"
import type { AgentConfig } from "@workspace/shared/api/agent-config/types"
import { withLlmModel } from "@workspace/shared/models/parameters"

type Node = AgentConfig["nodes"][number]
type Edge = AgentConfig["edges"][number]

function config(change: (config: AgentConfig) => void = () => {}) {
  const base = createDefaultAgentConfig()
  change(base)
  return base
}

function errors(value: AgentConfig) {
  const result = agentConfigSchema.safeParse(value)
  return result.success ? [] : result.error.issues.map((issue) => issue.message)
}

function startNode(id = "start-2"): Node {
  return {
    id,
    type: "start",
    position: { x: 0, y: 0 },
    data: { name: "Start", startSpeaker: "agent" },
  }
}

function conversation(
  id: string,
  data: Partial<Extract<Node, { type: "conversation" }>["data"]> = {}
): Node {
  return {
    id,
    type: "conversation",
    position: { x: 0, y: 0 },
    data: { name: id, prompt: "Talk", ...data },
  }
}

function sayNode(id: string, text = "Hello there"): Node {
  return {
    id,
    type: "say",
    position: { x: 0, y: 0 },
    data: { name: id, text },
  }
}

function toolNode(
  id: string,
  data: Partial<Extract<Node, { type: "tool" }>["data"]> = {}
): Node {
  return {
    id,
    type: "tool",
    position: { x: 0, y: 0 },
    data: {
      name: id,
      toolId: "tool-1",
      ...data,
    },
  }
}

function transferCall(
  id: string,
  data: Partial<Extract<Node, { type: "transfer_call" }>["data"]> = {}
): Node {
  return {
    id,
    type: "transfer_call",
    position: { x: 0, y: 0 },
    data: {
      name: id,
      destination: "+14155551234",
      timeoutSec: 30,
      ...data,
    },
  }
}

function pressDigit(
  id: string,
  data: Partial<Extract<Node, { type: "press_digit" }>["data"]> = {}
): Node {
  return {
    id,
    type: "press_digit",
    position: { x: 0, y: 0 },
    data: {
      name: id,
      digits: "123#",
      delayMs: 0,
      ...data,
    },
  }
}

function edge(
  id: string,
  source: string,
  target: string,
  condition: Edge["data"]["condition"] = { type: "prompt", prompt: "Go" }
): Edge {
  return {
    id,
    source,
    target,
    data: { condition },
  }
}

function webhook(overrides: Record<string, unknown> = {}) {
  return {
    id: "tool-1",
    type: "webhook",
    name: "lookup_order",
    description: "Look up an order",
    parameters: [],
    method: "POST",
    url: "https://example.com/orders",
    timeoutMs: 5000,
    maxRetries: 0,
    headers: [],
    queryParameters: [],
    body: "",
    responseVariables: [],
    ...overrides,
  } as AgentConfig["tools"][number]
}

describe("agentConfigSchema", () => {
  it("accepts the default agent template", () => {
    expect(errors(config())).toEqual([])
  })

  it("validates the custom OpenAI-compatible LLM fields", () => {
    const custom = withLlmModel(config(), "custom/openai")

    expect(errors(custom)).toEqual([
      "schemas.agent_config.llm_config.base_url.invalid",
      "schemas.agent_config.llm_config.model_id.required",
    ])
    expect(
      errors({
        ...custom,
        llm: {
          ...custom.llm,
          baseUrl: "https://llm.example.com/v1",
          modelId: "my-model",
        },
      })
    ).toEqual([])
  })

  describe("flow graph", () => {
    it("requires exactly one start node", () => {
      expect(
        errors(
          config((c) => {
            c.nodes = c.nodes.filter((node) => node.type !== "start")
            c.edges = c.edges.filter((entry) => entry.source !== "start")
          })
        )
      ).toContain("schemas.agent_config.agent_config.nodes.start_required")

      expect(
        errors(
          config((c) => {
            c.nodes.push(startNode("start-2"))
            c.edges.push(edge("e2", "start-2", "end", { type: "always" }))
          })
        )
      ).toContain("schemas.agent_config.agent_config.nodes.start_only_one")
    })

    it("allows branching directly from start with expression edges", () => {
      const valid = config((c) => {
        c.nodes.push(conversation("outbound"))
        c.edges = [
          edge("e-out", "start", "outbound", {
            type: "expression",
            match: "all",
            conditions: [
              {
                variable: "direction",
                operator: "equals",
                value: "outbound",
              },
            ],
          }),
          edge("e-in", "start", "conversation", {
            type: "expression",
            match: "all",
            conditions: [
              {
                variable: "direction",
                operator: "not_equals",
                value: "outbound",
              },
            ],
          }),
          edge("edge", "conversation", "end"),
        ]
      })
      expect(errors(valid)).toEqual([])

      const withPrompt = config((c) => {
        c.edges = [
          edge("start-edge", "start", "conversation", {
            type: "prompt",
            prompt: "Never allowed on start",
          }),
        ]
      })
      expect(errors(withPrompt)).toContain(
        "schemas.agent_config.agent_config.edges.condition_not_allowed"
      )
    })

    it("rejects outgoing edges from end", () => {
      expect(
        errors(
          config((c) => {
            c.edges.push(edge("from-end", "end", "conversation"))
          })
        )
      ).toContain(
        "schemas.agent_config.agent_config.edges.condition_not_allowed"
      )
    })

    it("rejects duplicate node ids", () => {
      expect(
        errors(
          config((c) => {
            c.nodes.push(conversation("conversation"))
          })
        )
      ).toContain("schemas.agent_config.agent_config.nodes.duplicate")
    })

    it("rejects edges pointing at missing nodes", () => {
      expect(
        errors(
          config((c) => {
            c.edges.push(edge("e2", "conversation", "ghost"))
          })
        )
      ).toContain("schemas.agent_config.agent_config.edges.disconnected")
    })

    it("rejects duplicate edges between the same nodes", () => {
      expect(
        errors(
          config((c) => {
            c.edges.push(edge("e2", "conversation", "end"))
          })
        )
      ).toContain("schemas.agent_config.agent_config.edges.duplicate")
    })

    it("only allows an 'always' transition as the single exit of a node", () => {
      const withAlways = config((c) => {
        c.nodes.push(conversation("other"))
        c.edges = [
          c.edges[0],
          edge("e1", "conversation", "end", { type: "always" }),
          edge("e2", "conversation", "other"),
        ]
      })
      expect(errors(withAlways)).toContain(
        "schemas.agent_config.agent_config.edges.always_alone"
      )

      const alone = config((c) => {
        c.edges = [
          c.edges[0],
          edge("e1", "conversation", "end", { type: "always" }),
        ]
      })
      expect(errors(alone)).toEqual([])

      const multipleTransferFailed = config((c) => {
        c.nodes.push(transferCall("tx"))
        c.edges.push(
          edge("tx-1", "tx", "end", { type: "always" }),
          edge("tx-2", "tx", "conversation", { type: "always" })
        )
      })
      expect(errors(multipleTransferFailed)).toContain(
        "schemas.agent_config.agent_config.edges.transfer_failed_alone"
      )

      const startWithAlwaysAndInvalidModel = config((c) => {
        c.stt = { model: "invalid/model" } as AgentConfig["stt"]
        c.nodes.push(conversation("other"))
        c.edges.push(
          edge("e-other", "start", "other", {
            type: "expression",
            match: "all",
            conditions: [{ variable: "", operator: "equals", value: "" }],
          })
        )
      })
      expect(errors(startWithAlwaysAndInvalidModel)).toContain(
        "schemas.agent_config.agent_config.edges.always_alone"
      )
    })

    it("requires a value for comparison operators but not for exists", () => {
      function withCondition(operator: string, value?: string) {
        return config((c) => {
          c.dynamicVariables = [{ key: "age" }]
          c.edges = [
            c.edges[0],
            edge("e1", "conversation", "end", {
              type: "expression",
              match: "all",
              conditions: [{ variable: "age", operator, value } as never],
            }),
          ]
        })
      }

      expect(errors(withCondition("greater_than"))).toContain(
        "schemas.agent_config.expression_condition.value.required"
      )
      expect(errors(withCondition("greater_than", "18"))).toEqual([])
      expect(errors(withCondition("exists"))).toEqual([])
    })
  })

  describe("action nodes", () => {
    it("validates say nodes with always or expression branching", () => {
      const linear = config((c) => {
        c.dynamicVariables = [{ key: "customer_name" }]
        c.nodes.push(sayNode("greet", "Hi {{customer_name}}"))
        c.edges = [
          edge("start-edge", "start", "greet", { type: "always" }),
          edge("e1", "greet", "conversation", { type: "always" }),
          edge("edge", "conversation", "end"),
        ]
      })
      expect(errors(linear)).toEqual([])

      const branching = config((c) => {
        c.dynamicVariables = [{ key: "tier" }]
        c.nodes.push(sayNode("intro", "Welcome"))
        c.edges = [
          edge("start-edge", "start", "intro", { type: "always" }),
          edge("e1", "intro", "conversation", {
            type: "expression",
            match: "all",
            conditions: [
              { variable: "tier", operator: "equals", value: "vip" },
            ],
          }),
          edge("e2", "intro", "end", {
            type: "expression",
            match: "all",
            conditions: [
              { variable: "tier", operator: "not_equals", value: "vip" },
            ],
          }),
        ]
      })
      expect(errors(branching)).toEqual([])
    })

    it("validates tool nodes with deterministic-only branching", () => {
      const valid = config((c) => {
        c.tools = [
          webhook({
            responseVariables: [{ name: "order_status", path: "status" }],
          }),
        ]
        c.nodes.push(toolNode("fn", { toolId: "tool-1" }))
        c.edges = [
          edge("start-edge", "start", "fn", { type: "always" }),
          edge("e-ok", "fn", "conversation", {
            type: "expression",
            match: "all",
            conditions: [
              {
                variable: "order_status",
                operator: "equals",
                value: "found",
              },
            ],
          }),
          edge("e-fail", "fn", "end", {
            type: "expression",
            match: "all",
            conditions: [
              {
                variable: "order_status",
                operator: "not_equals",
                value: "found",
              },
            ],
          }),
        ]
      })
      expect(errors(valid)).toEqual([])

      const withPrompt = config((c) => {
        c.tools = [webhook()]
        c.nodes.push(toolNode("fn"))
        c.edges = [
          edge("start-edge", "start", "fn", { type: "always" }),
          edge("e1", "fn", "conversation", {
            type: "prompt",
            prompt: "Order found",
          }),
        ]
      })
      expect(errors(withPrompt)).toContain(
        "schemas.agent_config.agent_config.edges.condition_not_allowed"
      )

      const unknownTool = config((c) => {
        c.nodes.push(toolNode("fn", { toolId: "missing" }))
        c.edges = [
          edge("start-edge", "start", "fn", { type: "always" }),
          edge("e1", "fn", "conversation", { type: "always" }),
        ]
      })
      expect(errors(unknownTool)).toContain(
        "schemas.agent_config.agent_config.nodes.unknown_tool"
      )
    })

    it("validates transfer_call destination, variable interpolation, and fallback edge", () => {
      const withE164 = config((c) => {
        c.nodes.push(transferCall("tx"))
        c.edges = [
          edge("start-edge", "start", "conversation", { type: "always" }),
          edge("e1", "conversation", "tx"),
          edge("e2", "tx", "end", { type: "always" }),
        ]
      })
      expect(errors(withE164)).toEqual([])

      const withVariable = config((c) => {
        c.dynamicVariables = [{ key: "support_number" }]
        c.nodes.push(transferCall("tx", { destination: "{{support_number}}" }))
        c.edges = [edge("start-edge", "start", "tx", { type: "always" })]
      })
      expect(errors(withVariable)).toEqual([])

      const invalidNumber = config((c) => {
        c.nodes.push(transferCall("tx", { destination: "555-1234" }))
        c.edges = [edge("start-edge", "start", "tx", { type: "always" })]
      })
      expect(errors(invalidNumber)).toContain(
        "schemas.agent_config.flow_node_config.transfer_call_destination.invalid"
      )
    })

    it("validates press_digit digits, variable interpolation, and deterministic edges", () => {
      const valid = config((c) => {
        c.dynamicVariables = [{ key: "ext" }]
        c.nodes.push(
          pressDigit("dtmf", {
            digits: "{{ext}}#",
            delayMs: 500,
          })
        )
        c.edges = [
          edge("start-edge", "start", "dtmf", { type: "always" }),
          edge("e1", "dtmf", "conversation", { type: "always" }),
        ]
      })
      expect(errors(valid)).toEqual([])

      const invalidDigits = config((c) => {
        c.nodes.push(
          pressDigit("dtmf", {
            digits: "abc",
            delayMs: 0,
          })
        )
        c.edges = [
          edge("start-edge", "start", "dtmf", { type: "always" }),
          edge("e1", "dtmf", "conversation", { type: "always" }),
        ]
      })
      expect(errors(invalidDigits)).toContain(
        "schemas.agent_config.flow_node_config.press_digit_digits.invalid"
      )

      const withPrompt = config((c) => {
        c.nodes.push(pressDigit("dtmf"))
        c.edges = [
          edge("start-edge", "start", "dtmf", { type: "always" }),
          edge("e1", "dtmf", "conversation", {
            type: "prompt",
            prompt: "Never allowed on press_digit",
          }),
        ]
      })
      expect(errors(withPrompt)).toContain(
        "schemas.agent_config.agent_config.edges.condition_not_allowed"
      )
    })
  })

  describe("variables", () => {
    it("rejects {{variables}} that are never defined", () => {
      const result = config((c) => {
        c.globalPrompt = "Hello {{customer_name}}"
      })
      expect(errors(result)).toContain(
        "schemas.agent_config.agent_config.variables.unknown"
      )
    })

    it("accepts dynamic, extracted, reserved and webhook response variables", () => {
      const result = config((c) => {
        c.dynamicVariables = [{ key: "customer_name" }]
        c.tools = [
          webhook({
            responseVariables: [{ name: "order_status", path: "status" }],
          }),
        ]
        c.nodes[1] = conversation("conversation", {
          toolIds: ["tool-1"],
          extractVariables: {
            variables: [
              {
                key: "email",
                type: "string",
                description: "Email of {{customer_name}}",
              },
            ],
          },
        })
        c.globalPrompt =
          "Hi {{customer_name}} ({{email}}), today is {{date}}. Order: {{order_status}}"
      })
      expect(errors(result)).toEqual([])
    })

    it("rejects reserved names for user-defined variables", () => {
      expect(
        errors(
          config((c) => {
            c.dynamicVariables = [{ key: "date" }]
          })
        )
      ).toContain("schemas.agent_config.variable_key.reserved")
    })

    it("rejects duplicate dynamic variables", () => {
      expect(
        errors(
          config((c) => {
            c.dynamicVariables = [{ key: "a" }, { key: "a" }]
          })
        )
      ).toContain(
        "schemas.agent_config.agent_config.dynamic_variables.duplicate_key"
      )
    })

    it("lets webhook requests use their own parameters", () => {
      const result = config((c) => {
        c.tools = [
          webhook({
            url: "https://example.com/orders/{{order_id}}",
            parameters: [
              {
                name: "order_id",
                type: "string",
                description: "Order id",
                required: true,
              },
            ],
          }),
        ]
      })
      expect(errors(result)).toEqual([])
    })
  })

  describe("tools", () => {
    it("rejects duplicate tools and unknown tool references", () => {
      expect(
        errors(
          config((c) => {
            c.tools = [webhook(), webhook({ name: "other" })]
          })
        )
      ).toContain("schemas.agent_config.agent_config.tools.duplicate")

      expect(
        errors(
          config((c) => {
            c.nodes[1] = conversation("conversation", {
              toolIds: ["missing"],
            })
          })
        )
      ).toContain("schemas.agent_config.agent_config.nodes.unknown_tool")
    })

    it("rejects tool names that clash with built-in tools", () => {
      for (const name of ["end_call", "skip_turn"]) {
        expect(
          errors(
            config((c) => {
              c.tools = [webhook({ name })]
            })
          )
        ).toContain("schemas.agent_config.webhook_tool.name.reserved")
      }
    })

    it("requires a description when skip turn is enabled", () => {
      expect(
        errors(
          config((c) => {
            const node = c.nodes[1]
            if (node?.type === "conversation") {
              node.data.skipTurn = { description: "   " }
            }
          })
        )
      ).toContain("schemas.agent_config.skip_turn_tool.description.required")

      expect(
        errors(
          config((c) => {
            const node = c.nodes[1]
            if (node?.type === "conversation") {
              node.data.skipTurn = {
                description: "When {{customer_name}} needs a moment",
              }
            }
            c.dynamicVariables = [{ key: "customer_name" }]
          })
        )
      ).toEqual([])
    })

    it("requires the webhook body to be JSON", () => {
      expect(
        errors(
          config((c) => {
            c.tools = [webhook({ body: "{not json" })]
          })
        )
      ).toContain("schemas.agent_config.webhook_tool.body.json")
    })
  })
})
