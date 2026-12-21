import {
  CLIENT_CAPABILITIES_META_KEY,
  PROTOCOL_VERSION_META_KEY,
} from "@modelcontextprotocol/server"
import { beforeEach, describe, expect, it } from "vitest"

import app from "@/api"
import { createAgent } from "@/tests/factories/agents"
import { createApiKey } from "@/tests/factories/api-keys"
import {
  createOrganization,
  type TestOrganization,
  type TestUser,
} from "@/tests/factories/auth"

async function mcp(
  key: string | undefined,
  method: string,
  params: { name?: string; arguments?: Record<string, unknown> } = {}
) {
  const response = await app.request("/mcp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2026-07-28",
      "Mcp-Method": method,
      ...(params.name && { "Mcp-Name": params.name }),
      ...(key && { "x-api-key": key }),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params: {
        ...params,
        _meta: {
          [PROTOCOL_VERSION_META_KEY]: "2026-07-28",
          [CLIENT_CAPABILITIES_META_KEY]: {},
        },
      },
    }),
  })
  // biome-ignore lint/suspicious/noExplicitAny: tests read whatever the server returns
  return { status: response.status, body: (await response.json()) as any }
}

function callTool(key: string, name: string, args: Record<string, unknown>) {
  return mcp(key, "tools/call", { name, arguments: args })
}

describe("MCP server", () => {
  let org: TestOrganization
  let owner: TestUser

  beforeEach(async () => {
    org = await createOrganization()
    owner = await org.as("owner")
  })

  it("returns the public API's error for a missing API key", async () => {
    const { body } = await mcp(undefined, "tools/call", {
      name: "list_agents",
      arguments: {},
    })

    expect(body.result.isError).toBe(true)
    expect(JSON.parse(body.result.content[0].text)).toEqual({
      error: "Missing API key",
    })
  })

  it("exposes the JSON operations of the public API", async () => {
    const key = await createApiKey(owner, { agent: ["read"] })

    const { status, body } = await mcp(key, "tools/list")

    expect(status).toBe(200)
    const tools = Object.fromEntries(
      body.result.tools.map((tool: { name: string }) => [tool.name, tool])
    )
    expect(tools.get_agent).toEqual(
      expect.objectContaining({
        title: "Get an agent",
        annotations: expect.objectContaining({ readOnlyHint: true }),
        inputSchema: expect.objectContaining({ required: ["id"] }),
      })
    )
    expect(tools.delete_agent.annotations.destructiveHint).toBe(true)
    expect(tools.create_agent.inputSchema.required).toEqual(["body"])
    expect(
      tools.create_agent.inputSchema.properties.body.properties.config
        .properties
    ).toBeDefined()
    const schemas = JSON.stringify(
      body.result.tools.map(
        (tool: { inputSchema: unknown }) => tool.inputSchema
      )
    )
    for (const keyword of ["$ref", "pattern", "example", "minLength"]) {
      expect(schemas).not.toContain(`"${keyword}"`)
    }
    expect(tools.get_call_recording).toBeUndefined()
    expect(tools.download_knowledge_base_document).toBeUndefined()
    expect(tools.create_knowledge_base_document).toBeUndefined()
  })

  it("calls the public API with the organization of the key", async () => {
    const agent = await createAgent(org.id, { name: "Support" })
    const other = await createOrganization()
    const otherAgent = await createAgent(other.id)
    const key = await createApiKey(owner, { agent: ["read", "update"] })

    const list = await callTool(key, "list_agents", {})
    expect(list.body.result.isError).toBe(false)
    expect(JSON.parse(list.body.result.content[0].text)).toEqual([
      expect.objectContaining({ id: agent.id, name: "Support" }),
    ])

    const renamed = await callTool(key, "update_agent", {
      id: agent.id,
      body: { name: "Sales" },
    })
    expect(JSON.parse(renamed.body.result.content[0].text)).toEqual(
      expect.objectContaining({ id: agent.id, name: "Sales" })
    )

    const notFound = await callTool(key, "get_agent", { id: otherAgent.id })
    expect(notFound.body.result.isError).toBe(true)
    expect(JSON.parse(notFound.body.result.content[0].text)).toEqual({
      error: "Agent not found",
    })
  })

  it("returns public API errors as tool errors", async () => {
    const key = await createApiKey(owner, { agent: ["read"] })

    const invalid = await callTool(key, "get_agent", { id: "not-a-uuid" })
    expect(invalid.body.result.isError).toBe(true)

    const forbidden = await callTool(key, "list_phone_numbers", {})
    expect(forbidden.body.result.isError).toBe(true)
    expect(JSON.parse(forbidden.body.result.content[0].text)).toEqual({
      error: "API key lacks the required permissions",
    })
  })

  it("serves 2025 clients without a session", async () => {
    const key = await createApiKey(owner, { agent: ["read"] })

    const response = await app.request("/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "x-api-key": key,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-11-25",
          capabilities: {},
          clientInfo: { name: "test", version: "1.0.0" },
        },
      }),
    })

    expect(response.status).toBe(200)
    expect(response.headers.get("mcp-session-id")).toBeNull()
    expect(await response.text()).toContain('"name":"phoneflow"')
  })
})
