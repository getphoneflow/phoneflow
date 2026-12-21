import {
  type CallToolResult,
  createMcpHandler,
  fromJsonSchema,
  type jsonSchemaValidator,
  type McpRequestContext,
  McpServer,
} from "@modelcontextprotocol/server"
import { Hono } from "hono"
import { generateSpecs } from "hono-openapi"

import { logger } from "@/lib/logger"
import { v1Routes } from "@/routes/v1"

type JsonSchema = Record<string, unknown>

type Operation = {
  operationId: string
  summary: string
  description?: string
  parameters?: {
    name: string
    in: string
    required?: boolean
    description?: string
    schema: JsonSchema
  }[]
  requestBody?: {
    required?: boolean
    content: Record<string, { schema: JsonSchema }>
  }
  responses: Record<string, { content?: Record<string, unknown> }>
}

type Tool = ReturnType<typeof toTools>[number]

const spec = await generateSpecs(v1Routes)
const components = spec.components?.schemas ?? {}

// The v1 routes validate every argument, so tool schemas leave out examples and constraints the model doesn't need
const OMITTED_KEYWORDS = new Set([
  "example",
  "pattern",
  "additionalProperties",
  "minLength",
  "maxLength",
])

const skipValidation: jsonSchemaValidator = {
  getValidator() {
    return acceptInput
  },
}

function acceptInput(input: unknown) {
  return { valid: true as const, data: input as never, errorMessage: undefined }
}

// JSON.stringify replacer that inlines `$ref`s, and also runs on the inlined schemas
function trimSchema(key: string, value: unknown) {
  if (
    OMITTED_KEYWORDS.has(key) ||
    Math.abs(value as number) === Number.MAX_SAFE_INTEGER
  )
    return undefined
  const ref = (value as { $ref?: string } | null)?.$ref
  if (ref)
    return {
      ...components[ref.split("/").pop() as string],
      ...(value as JsonSchema),
      $ref: undefined,
    }
  return value
}

// One tool per public API operation that takes and returns JSON
function toTools(path: string, method: string, operation: Operation) {
  const { parameters = [], requestBody, responses } = operation
  const body = requestBody?.content["application/json"]?.schema
  const returnsJson = Object.entries(responses).some(
    ([status, response]) =>
      status.startsWith("2") && response.content?.["application/json"]
  )
  if ((requestBody && !body) || !returnsJson) return []

  const inputSchema = {
    type: "object",
    properties: {
      ...Object.fromEntries(
        parameters.map(({ name, description, schema }) => [
          name,
          { ...schema, description },
        ])
      ),
      ...(body && { body }),
    },
    required: [
      ...parameters.filter(({ required }) => required).map(({ name }) => name),
      ...(requestBody?.required ? ["body"] : []),
    ],
  }

  return [
    {
      name: operation.operationId.replace(
        /[A-Z]/g,
        (letter) => `_${letter.toLowerCase()}`
      ),
      method: method.toUpperCase(),
      path,
      queryParameters: parameters
        .filter((parameter) => parameter.in === "query")
        .map(({ name }) => name),
      config: {
        title: operation.summary,
        description: operation.description ?? operation.summary,
        inputSchema: fromJsonSchema<Record<string, unknown>>(
          JSON.parse(JSON.stringify(inputSchema, trimSchema)),
          skipValidation
        ),
        annotations: {
          readOnlyHint: method === "get",
          destructiveHint: method === "delete",
        },
      },
    },
  ]
}

const tools = Object.entries(spec.paths).flatMap(([path, item]) =>
  Object.entries(item as Record<string, Operation>).flatMap(
    ([method, operation]) => toTools(path, method, operation)
  )
)

// Each tool calls its v1 route in-process with the caller's API key, so authentication, permissions and organization scoping stay there
export function createMcpRoutes(app: Hono) {
  async function callTool(
    tool: Tool,
    apiKey: string,
    { body, ...args }: Record<string, unknown> = {}
  ): Promise<CallToolResult> {
    const query = new URLSearchParams(
      tool.queryParameters
        .filter((parameter) => args[parameter] !== undefined)
        .map((parameter) => [parameter, String(args[parameter])])
    )
    const path = tool.path.replace(/\{(\w+)\}/g, (_, parameter) =>
      encodeURIComponent(String(args[parameter]))
    )
    const response = await app.request(`${path}?${query}`, {
      method: tool.method,
      headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    return {
      content: [{ type: "text", text: await response.text() }],
      isError: !response.ok,
    }
  }

  function createServer({ requestInfo }: McpRequestContext) {
    const apiKey = requestInfo?.headers.get("x-api-key") ?? ""
    const server = new McpServer(
      { name: "phoneflow", version: "1.0.0" },
      {
        instructions:
          "Manage a Phoneflow organization: voice agents and their conversation flows, phone numbers, calls, batch calls, call extractions, contacts, knowledge base documents and webhooks",
      }
    )
    for (const tool of tools) {
      server.registerTool(tool.name, tool.config, (args) =>
        callTool(tool, apiKey, args)
      )
    }
    return server
  }

  const handler = createMcpHandler(createServer, {
    logger,
    onerror: (err) => logger.error({ err }, "MCP request error"),
  })

  return new Hono().all("/", (c) => handler.fetch(c.req.raw))
}
