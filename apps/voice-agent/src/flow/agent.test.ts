import {
  initializeLogger,
  type JobContext,
  type llm,
  voice,
} from "@livekit/agents"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { createDefaultAgentConfig } from "@workspace/shared/agents/templates/defaults"
import { FlowAgent } from "@/flow/agent"
import { buildFlowGraph } from "@/flow/builder"
import { createVariables } from "@/flow/variables"
import type { Transcript } from "@/lib/transcript"

beforeAll(() => {
  initializeLogger({ pretty: false, level: "silent" })
})

function createMockRoom(): JobContext["room"] {
  return {
    name: "test-room",
    localParticipant: {
      setAttributes: vi.fn(async () => {}),
    },
  } as unknown as JobContext["room"]
}

function createMockTranscript(): Transcript {
  return {
    transition: vi.fn(),
    onToolsExecuted: vi.fn(),
  } as unknown as Transcript
}

describe("FlowAgent", () => {
  it("speaks the Say node message and ends the call on Start -> Say -> End", async () => {
    const config = createDefaultAgentConfig()
    config.nodes = [
      {
        id: "start",
        type: "start",
        position: { x: 0, y: 0 },
        data: { name: "Start", startSpeaker: "agent" },
      },
      {
        id: "say",
        type: "say",
        position: { x: 0, y: 150 },
        data: { name: "Greeting", text: "Hello from say node" },
      },
      {
        id: "end",
        type: "end",
        position: { x: 0, y: 300 },
        data: { name: "End" },
      },
    ]
    config.edges = [
      {
        id: "e1",
        source: "start",
        target: "say",
        data: { condition: { type: "always" } },
      },
      {
        id: "e2",
        source: "say",
        target: "end",
        data: { condition: { type: "always" } },
      },
    ]

    const model = new voice.testing.FakeLLM([]) as unknown as llm.LLM
    const session = new voice.AgentSession({ llm: model })
    const agent = new FlowAgent(
      buildFlowGraph(config),
      createVariables({ timezone: "UTC", defaults: [] }),
      null,
      createMockRoom(),
      "org-1",
      createMockTranscript()
    )

    const closed = new Promise<string>((resolve) => {
      session.on(voice.AgentSessionEventTypes.Close, (event) => {
        resolve(event.reason)
      })
    })

    await session.start({ agent })
    const reason = await closed

    expect(reason).toBe("agent_hangup")
    const messages = session.history.items.filter(
      (item) => item.type === "message" && item.role === "assistant"
    )
    expect(messages).toHaveLength(1)
    expect(messages[0]?.type === "message" && messages[0].textContent).toBe(
      "Hello from say node"
    )
  })

  it("speaks immediately when entering a Conversation node after Start", async () => {
    const config = createDefaultAgentConfig()
    const model = new voice.testing.FakeLLM([]) as unknown as llm.LLM
    const session = new voice.AgentSession({ llm: model })
    const generateReplySpy = vi.spyOn(session, "generateReply")
    const agent = new FlowAgent(
      buildFlowGraph(config),
      createVariables({ timezone: "UTC", defaults: [] }),
      null,
      createMockRoom(),
      "org-1",
      createMockTranscript()
    )

    await session.start({ agent })
    await new Promise((resolve) => setTimeout(resolve, 20))
    await session.close()

    expect(generateReplySpy).toHaveBeenCalledTimes(1)
  })

  it("waits for user input when Start has startSpeaker set to user", async () => {
    const config = createDefaultAgentConfig()
    const start = config.nodes[0]
    if (start?.type === "start") {
      start.data.startSpeaker = "user"
    }

    const model = new voice.testing.FakeLLM([]) as unknown as llm.LLM
    const session = new voice.AgentSession({ llm: model })
    const generateReplySpy = vi.spyOn(session, "generateReply")
    const agent = new FlowAgent(
      buildFlowGraph(config),
      createVariables({ timezone: "UTC", defaults: [] }),
      null,
      createMockRoom(),
      "org-1",
      createMockTranscript()
    )

    await session.start({ agent })
    await new Promise((resolve) => setTimeout(resolve, 20))
    await session.close()

    expect(generateReplySpy).not.toHaveBeenCalled()
  })

  it("speaks the Say node and waits for user input in the following Conversation node", async () => {
    const config = createDefaultAgentConfig()
    config.nodes = [
      {
        id: "start",
        type: "start",
        position: { x: 0, y: 0 },
        data: { name: "Start", startSpeaker: "agent" },
      },
      {
        id: "say",
        type: "say",
        position: { x: 0, y: 150 },
        data: { name: "Greeting", text: "Welcome! How can I help?" },
      },
      {
        id: "conversation",
        type: "conversation",
        position: { x: 0, y: 300 },
        data: { name: "Support", prompt: "Help the caller" },
      },
    ]
    config.edges = [
      {
        id: "e1",
        source: "start",
        target: "say",
        data: { condition: { type: "always" } },
      },
      {
        id: "e2",
        source: "say",
        target: "conversation",
        data: { condition: { type: "always" } },
      },
    ]

    const model = new voice.testing.FakeLLM([]) as unknown as llm.LLM
    const session = new voice.AgentSession({ llm: model })
    const generateReplySpy = vi.spyOn(session, "generateReply")
    const agent = new FlowAgent(
      buildFlowGraph(config),
      createVariables({ timezone: "UTC", defaults: [] }),
      null,
      createMockRoom(),
      "org-1",
      createMockTranscript()
    )

    await session.start({ agent })
    await new Promise((resolve) => setTimeout(resolve, 50))
    await session.close()

    expect(generateReplySpy).not.toHaveBeenCalled()
    const messages = session.history.items.filter(
      (item) => item.type === "message" && item.role === "assistant"
    )
    expect(messages).toHaveLength(1)
    expect(messages[0]?.type === "message" && messages[0].textContent).toBe(
      "Welcome! How can I help?"
    )
  })
})
