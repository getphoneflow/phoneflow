import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { createDefaultAgentConfig } from "@workspace/shared/agents/templates/defaults"
import type {
  AgentConfig,
  AgentTool,
  FlowEdgeConfig,
  FlowNodeConfig,
} from "@workspace/shared/api/agent-config/types"
import { areAgentConfigsEqual } from "@/components/flow/agent-config"
import { useAgentStore } from "@/stores/agent"

function store() {
  return useAgentStore.getState()
}

function load(
  config: AgentConfig = createDefaultAgentConfig(),
  readOnly = false
) {
  store().loadAgentConfig(config, readOnly)
}

// Mirrors the check the auto-save runs before sending a PATCH
function hasUnsavedChanges() {
  const { validation, savedConfig } = store()
  return (
    validation.success && !areAgentConfigsEqual(validation.data, savedConfig)
  )
}

// Edits closer than 400ms are merged into one undo step
function nextStep() {
  vi.advanceTimersByTime(500)
}

function conversationNode(
  id: string,
  overrides: Partial<
    Extract<FlowNodeConfig, { type: "conversation" }>["data"]
  > = {}
): FlowNodeConfig {
  return {
    id,
    type: "conversation",
    position: { x: 0, y: 500 },
    data: {
      name: "Order lookup",
      prompt: "Ask for the order number",
      ...overrides,
    },
  }
}

function toolNode(
  id: string,
  overrides: Partial<Extract<FlowNodeConfig, { type: "tool" }>["data"]> = {}
): FlowNodeConfig {
  return {
    id,
    type: "tool",
    position: { x: 0, y: 300 },
    data: {
      name: "Lookup tool",
      toolId: "",
      ...overrides,
    },
  }
}

function webhookTool(id: string, name = `tool_${id}`): AgentTool {
  return {
    id,
    type: "webhook",
    name,
    description: "Look up an order",
    parameters: [],
    method: "GET",
    url: "https://example.com/orders",
    timeoutMs: 5000,
    maxRetries: 0,
    headers: [],
    queryParameters: [],
    body: "",
    responseVariables: [],
  }
}

function nodeIds() {
  return store().config.nodes.map((node) => node.id)
}

function edgeIds() {
  return store().config.edges.map((edge) => edge.id)
}

beforeEach(() => {
  vi.useFakeTimers()
  load()
})

afterEach(() => {
  vi.useRealTimers()
})

describe("loading", () => {
  it("loads a published version as read-only", () => {
    store().loadAgentVersionConfig(createDefaultAgentConfig(), {
      id: "v-1",
      number: 3,
    })

    expect(store()).toMatchObject({
      readOnly: true,
      activeVersionId: "v-1",
      activeVersionNumber: 3,
    })
  })

  it("reports flow errors of an invalid saved config without crashing", () => {
    const config = createDefaultAgentConfig()
    config.edges[1].target = "missing-node"
    load(config)

    expect(store().validation.success).toBe(false)
    expect(store().flowErrors.byEdgeId.edge).toHaveLength(1)
  })
})

describe("editing the flow", () => {
  it("adds a node, selects it and opens it in the side panel", () => {
    store().addNode(conversationNode("n2"))

    expect(nodeIds()).toEqual(["start", "conversation", "end", "n2"])
    expect(store().config.nodes.find((n) => n.id === "n2")?.selected).toBe(true)
    expect(store().sidePanel).toMatchObject({
      kind: "node",
      node: { id: "n2" },
    })
    expect(hasUnsavedChanges()).toBe(true)
  })

  it("adds a connected node and its outgoing edge in one step", () => {
    store().addConnectedNode("conversation", conversationNode("n2"))

    expect(nodeIds()).toEqual(["start", "conversation", "end", "n2"])
    const edge = store().config.edges.find((e) => e.target === "n2")
    expect(edge).toMatchObject({
      source: "conversation",
      target: "n2",
      data: { condition: { type: "prompt", prompt: "Transition condition" } },
    })
    expect(store().config.nodes.find((n) => n.id === "n2")?.selected).toBe(true)
    expect(store().sidePanel).toMatchObject({
      kind: "node",
      node: { id: "n2" },
    })
    expect(store().validation.success).toBe(true)

    store().undo()
    expect(nodeIds()).toEqual(["start", "conversation", "end"])
    expect(edgeIds()).toEqual(["start-edge", "edge"])

    store().redo()
    expect(nodeIds()).toEqual(["start", "conversation", "end", "n2"])
    expect(store().config.edges.some((e) => e.target === "n2")).toBe(true)
  })

  it("uses smart edge defaults when adding a connected node from a deterministic node", () => {
    store().addNode({
      id: "say-1",
      type: "say",
      position: { x: 0, y: 200 },
      data: { name: "Say", text: "Hello" },
    })
    nextStep()
    store().addConnectedNode("say-1", conversationNode("n2"))
    nextStep()
    store().addConnectedNode("say-1", conversationNode("n3"))

    const sayEdges = store().config.edges.filter((e) => e.source === "say-1")
    expect(sayEdges.map((e) => e.data.condition.type)).toEqual([
      "always",
      "expression",
    ])
    expect(store().validation.success).toBe(false)
    expect(store().flowErrors.byEdgeId[sayEdges[0].id]).toHaveLength(1)
  })

  it("ignores addConnectedNode when the source node does not exist", () => {
    store().addConnectedNode("missing", conversationNode("n2"))

    expect(nodeIds()).toEqual(["start", "conversation", "end"])
    expect(edgeIds()).toEqual(["start-edge", "edge"])
  })

  it("connects two conversation nodes with a default prompt condition", () => {
    store().addNode(conversationNode("n2"))
    nextStep()
    store().onConnect({
      source: "conversation",
      target: "n2",
      sourceHandle: null,
      targetHandle: null,
    })

    const edge = store().config.edges.find((e) => e.target === "n2")
    expect(edge).toMatchObject({
      source: "conversation",
      data: { condition: { type: "prompt", prompt: "Transition condition" } },
      selected: true,
    })
    expect(store().sidePanel).toMatchObject({
      kind: "edge",
      edge: { id: edge?.id },
    })
    expect(store().validation.success).toBe(true)
  })

  it("allows connecting multiple branching edges out of start", () => {
    store().addNode(conversationNode("n2"))
    nextStep()
    store().onConnect({
      source: "start",
      target: "n2",
      sourceHandle: null,
      targetHandle: null,
    })

    const startEdges = store().config.edges.filter((e) => e.source === "start")
    expect(startEdges).toHaveLength(2)
    expect(startEdges.map((e) => e.data.condition.type)).toEqual([
      "always",
      "expression",
    ])
    expect(store().sidePanel).toMatchObject({
      kind: "edge",
      edge: { id: startEdges[1].id },
    })
  })

  it("creates smart defaults when connecting say node edges", () => {
    store().addNode({
      id: "say-1",
      type: "say",
      position: { x: 0, y: 200 },
      data: { name: "Say", text: "Hello" },
    })
    nextStep()
    store().onConnect({
      source: "say-1",
      target: "conversation",
      sourceHandle: null,
      targetHandle: null,
    })
    nextStep()
    store().onConnect({
      source: "say-1",
      target: "end",
      sourceHandle: null,
      targetHandle: null,
    })

    const sayEdges = store().config.edges.filter((e) => e.source === "say-1")
    expect(sayEdges.map((e) => e.data.condition.type)).toEqual([
      "always",
      "expression",
    ])
    expect(store().validation.success).toBe(false)
    expect(store().flowErrors.byEdgeId[sayEdges[0].id]).toHaveLength(1)
  })

  it("does not create duplicate connections", () => {
    const connection = {
      source: "conversation",
      target: "end",
      sourceHandle: null,
      targetHandle: null,
    }
    store().onConnect(connection)
    expect(edgeIds()).toEqual(["start-edge", "edge"])
  })

  it("updates an edge condition and surfaces validation errors on that edge", () => {
    const edge = store().config.edges.find((entry) => entry.id === "edge")!
    store().setEdge({
      ...edge,
      data: { condition: { type: "prompt", prompt: "  " } },
    } as FlowEdgeConfig)

    expect(store().validation.success).toBe(false)
    expect(store().flowErrors.byEdgeId.edge?.[0]).toBeTypeOf("string")
    expect(hasUnsavedChanges()).toBe(false) // invalid configs are never auto-saved
  })

  it("protects the start node from deletion", () => {
    store().onNodesChange([{ type: "remove", id: "start" }])

    expect(nodeIds()).toEqual(["start", "conversation", "end"])
  })

  it("flags every start node when there is more than one", () => {
    store().addNode({
      id: "start-2",
      type: "start",
      position: { x: 100, y: 0 },
      data: { name: "Start 2", startSpeaker: "agent" },
    })

    expect(Object.keys(store().flowErrors.byNodeId).sort()).toEqual([
      "start",
      "start-2",
    ])
  })

  it("removing the selected node closes its side panel", () => {
    store().addNode(conversationNode("n2"))
    store().onNodesChange([{ type: "remove", id: "n2" }])

    expect(nodeIds()).toEqual(["start", "conversation", "end"])
    expect(store().sidePanel).toEqual({ kind: "closed" })
  })

  it("flags edges left pointing to a removed node", () => {
    // React Flow sends the edge removals separately; until then the flow is invalid
    store().onNodesChange([{ type: "remove", id: "end" }])

    expect(store().validation.success).toBe(false)
    expect(store().flowErrors.byEdgeId.edge).toBeDefined()

    store().onEdgesChange([{ type: "remove", id: "edge" }])
    expect(edgeIds()).toEqual(["start-edge"])
  })

  it("does not record history for layout-only changes", () => {
    store().onNodesChange([
      { type: "dimensions", id: "end", dimensions: { width: 100, height: 40 } },
    ])
    expect(store().past).toEqual([])
    expect(hasUnsavedChanges()).toBe(false)
  })

  it("persists node moves", () => {
    store().onNodesChange([
      { type: "position", id: "end", position: { x: 10, y: 999 } },
    ])
    expect(
      store().validation.data?.nodes.find((n) => n.id === "end")?.position
    ).toEqual({
      x: 10,
      y: 999,
    })
    expect(hasUnsavedChanges()).toBe(true)
  })

  it("strips editor-only fields from what gets saved", () => {
    store().selectNode(store().config.nodes[1])
    store().onNodesChange([
      { type: "dimensions", id: "end", dimensions: { width: 100, height: 40 } },
    ])

    expect(store().config.nodes[1].selected).toBe(true)
    const saved = store().validation.data?.nodes ?? []
    for (const node of saved) {
      expect(node).not.toHaveProperty("selected")
      expect(node).not.toHaveProperty("measured")
    }
  })
})

describe("read-only mode", () => {
  beforeEach(() => {
    store().loadAgentVersionConfig(createDefaultAgentConfig(), {
      id: "v-1",
      number: 1,
    })
  })

  it("ignores moves, removals, connected node additions and edge changes", () => {
    const before = store().validation.data
    store().onNodesChange([
      { type: "position", id: "end", position: { x: 1, y: 1 } },
    ])
    store().onNodesChange([{ type: "remove", id: "end" }])
    store().onEdgesChange([{ type: "remove", id: "edge" }])
    store().addConnectedNode("conversation", conversationNode("n2"))

    expect(nodeIds()).toEqual(["start", "conversation", "end"])
    expect(edgeIds()).toEqual(["start-edge", "edge"])
    expect(store().validation.data).toEqual(before)
  })

  it("still applies measured dimensions so the canvas can lay out", () => {
    store().onNodesChange([
      { type: "dimensions", id: "end", dimensions: { width: 120, height: 50 } },
    ])
    expect(store().config.nodes.find((n) => n.id === "end")?.measured).toEqual({
      width: 120,
      height: 50,
    })
  })

  it("cannot undo", () => {
    store().undo()
    expect(nodeIds()).toEqual(["start", "conversation", "end"])
  })
})

describe("undo / redo", () => {
  it("undoes and redoes an edit", () => {
    store().addNode(conversationNode("n2"))

    store().undo()
    expect(nodeIds()).toEqual(["start", "conversation", "end"])
    expect(store().sidePanel).toEqual({ kind: "closed" })

    store().redo()
    expect(nodeIds()).toEqual(["start", "conversation", "end", "n2"])
  })

  it("steps back one edit at a time", () => {
    store().addNode(conversationNode("n2"))
    nextStep()
    store().addNode(conversationNode("n3"))

    store().undo()
    expect(nodeIds()).toEqual(["start", "conversation", "end", "n2"])
    store().undo()
    expect(nodeIds()).toEqual(["start", "conversation", "end"])
  })

  it("coalesces rapid edits (e.g. typing) into a single step", () => {
    const greeting = store().config.nodes.find(
      (node) => node.type === "conversation"
    )!
    for (const prompt of ["W", "We", "Wel", "Welcome"]) {
      store().setNode({
        ...greeting,
        data: { ...greeting.data, prompt },
      } as FlowNodeConfig)
      vi.advanceTimersByTime(100)
    }

    store().undo()
    const restored = store().config.nodes.find(
      (node) => node.type === "conversation"
    )
    expect(restored?.type === "conversation" && restored.data.prompt).toBe(
      "Greet the user and ask how you can help"
    )
  })

  it("drops the redo stack after a new edit", () => {
    store().addNode(conversationNode("n2"))
    store().undo()
    store().addNode(conversationNode("n3"))

    expect(store().future).toEqual([])
    store().redo()
    expect(nodeIds()).toEqual(["start", "conversation", "end", "n3"])
  })

  it("starts a fresh history when another config is loaded", () => {
    store().addNode(conversationNode("n2"))
    load()
    expect(store().past).toEqual([])
    store().undo()
    expect(nodeIds()).toEqual(["start", "conversation", "end"])
  })
})

describe("tools", () => {
  it("creates a tool and attaches it to a conversation node", () => {
    const greeting = store().config.nodes.find(
      (node) => node.id === "conversation"
    )!
    store().selectNode(greeting)
    store().createTool(webhookTool("t1"), "conversation")

    expect(store().config.tools.map((t) => t.id)).toEqual(["t1"])
    const node = store().config.nodes.find((n) => n.id === "conversation")
    expect(node?.type === "conversation" && node.data.toolIds).toEqual(["t1"])
    expect(store().sidePanel).toMatchObject({
      kind: "node",
      node: { id: "conversation" },
    })
    expect(store().validation.success).toBe(true)
  })

  it("creates a tool and attaches it to a tool node", () => {
    store().addNode(toolNode("tool-node"))
    nextStep()
    store().createTool(webhookTool("t1"), "tool-node")

    const node = store().config.nodes.find((n) => n.id === "tool-node")
    expect(node?.type === "tool" && node.data.toolId).toBe("t1")
  })

  it("edits a tool in place", () => {
    store().createTool(webhookTool("t1"), "conversation")
    store().editTool({ ...webhookTool("t1"), description: "Updated" })

    expect(store().config.tools).toHaveLength(1)
    expect(store().config.tools[0].description).toBe("Updated")
  })

  it("prunes a tool when the last node referencing it detaches it", () => {
    store().createTool(webhookTool("t1"), "conversation")
    store().removeTool("conversation", "t1")

    expect(store().config.tools).toEqual([])
    const node = store().config.nodes.find((n) => n.id === "conversation")
    expect(node?.type === "conversation" && node.data.toolIds).toBeUndefined()
    expect(store().validation.success).toBe(true)
  })

  it("keeps a tool when another tool node still references it", () => {
    store().addNode(toolNode("tool-node"))
    nextStep()
    store().createTool(webhookTool("t1"), "conversation")
    store().setNode(toolNode("tool-node", { toolId: "t1" }))
    nextStep()
    store().removeTool("conversation", "t1")

    expect(store().config.tools.map((t) => t.id)).toEqual(["t1"])
    const conv = store().config.nodes.find((n) => n.id === "conversation")
    const node = store().config.nodes.find((n) => n.id === "tool-node")
    expect(conv?.type === "conversation" && conv.data.toolIds).toBeUndefined()
    expect(node?.type === "tool" && node.data.toolId).toBe("t1")
  })
})
