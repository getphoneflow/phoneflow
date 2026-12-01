import { and, eq } from "drizzle-orm"
import { type Context, Hono } from "hono"
import { describeRoute, resolver, validator } from "hono-openapi"
import { z } from "zod"

import { db } from "@workspace/db/client"
import { agentsTable, agentVersionsTable } from "@workspace/db/schema/agents"
import { createDefaultAgentConfig } from "@workspace/shared/agents/templates/defaults"
import { agentConfigSchema } from "@workspace/shared/api/agent-config/schemas"
import { requireApiKey } from "@/lib/auth/api-key"

const agentIdParamsSchema = z.object({
  id: z.uuid().meta({
    description: "Agent ID",
    example: "0b9d4f3e-5c1a-4f7e-9a63-2f8f1d6c7b21",
  }),
})

const agentNameSchema = z.string().trim().min(1).max(64).meta({
  description: "Name of the agent",
  example: "Appointment booking",
})

const agentConfig = agentConfigSchema.meta({
  id: "AgentConfig",
  description:
    "Conversation flow of the agent: speech-to-text, LLM and text-to-speech models, turn handling, call settings, global prompt, dynamic variables, tools, and the nodes and edges of the flow.",
  example: createDefaultAgentConfig(),
})

const agentResponseOptions = { options: { io: "input" } }

const agentConfigHook = (
  result:
    | { success: true }
    | {
        success: false
        error: readonly { message: string; path?: readonly unknown[] }[]
      },
  c: Context
) => {
  if (result.success) return

  const error = result.error.filter((issue) => issue.path?.[0] !== "config")
  if (error.length < result.error.length) {
    error.push({ message: "Invalid agent config", path: ["config"] })
  }
  return c.json({ success: false, error }, 400)
}

const agentFields = {
  id: z.uuid().meta({
    description: "Agent ID",
    example: "0b9d4f3e-5c1a-4f7e-9a63-2f8f1d6c7b21",
  }),
  name: z.string().meta({
    description: "Name of the agent",
    example: "Appointment booking",
  }),
  createdAt: z.iso.datetime().meta({
    description: "When the agent was created",
    example: "2026-11-02T09:30:00.000Z",
  }),
  updatedAt: z.iso.datetime().meta({
    description: "When the agent was last updated",
    example: "2026-11-20T16:45:12.000Z",
  }),
}

const agentSchema = z
  .object({
    ...agentFields,
    config: agentConfig,
  })
  .meta({ id: "Agent" })

const agentVersionFields = {
  id: z.uuid().meta({
    description: "Agent version ID",
    example: "6c2a8e14-93b7-4d0f-a5e2-0c7f4b9d1e38",
  }),
  agentId: z.uuid().meta({
    description: "ID of the agent the version belongs to",
    example: "0b9d4f3e-5c1a-4f7e-9a63-2f8f1d6c7b21",
  }),
  number: z.int().positive().meta({
    description: "Sequential version number, starting at 1",
    example: 3,
  }),
  name: z.string().nullable().meta({
    description: "Optional label for the version",
    example: "Holiday hours",
  }),
  description: z.string().nullable().meta({
    description: "Optional notes about what changed",
    example: "Adds the December opening hours",
  }),
  publishedAt: z.iso.datetime().meta({
    description: "When the version was published",
    example: "2026-11-20T16:45:12.000Z",
  }),
  createdAt: z.iso.datetime().meta({
    description: "When the version was created",
    example: "2026-11-20T16:45:12.000Z",
  }),
}

const agentVersionSchema = z
  .object({
    ...agentVersionFields,
    config: agentConfig,
  })
  .meta({ id: "AgentVersion" })

const agentNotFoundResponse = {
  description: "No agent with this ID in the organization",
  content: {
    "application/json": {
      schema: resolver(z.object({ error: z.literal("Agent not found") })),
    },
  },
}

export const agentRoutes = new Hono()

agentRoutes.get(
  "/",
  describeRoute({
    operationId: "listAgents",
    summary: "List agents",
    description:
      "Returns all agents in the organization sorted by last updated.",
    tags: ["Agents"],
    responses: {
      200: {
        description: "Agents",
        content: {
          "application/json": {
            schema: resolver(z.array(z.object(agentFields))),
          },
        },
      },
    },
  }),
  requireApiKey({ agent: ["read"] }),
  async (c) => {
    const agents = await db.query.agentsTable.findMany({
      where: { organizationId: c.get("organizationId") },
      columns: { organizationId: false, config: false },
      orderBy: { updatedAt: "desc" },
    })

    return c.json(agents, 200)
  }
)

agentRoutes.post(
  "/",
  describeRoute({
    operationId: "createAgent",
    summary: "Create an agent",
    description: "Creates an agent with a draft config.",
    tags: ["Agents"],
    responses: {
      201: {
        description: "Created agent",
        content: {
          "application/json": {
            schema: resolver(agentSchema, agentResponseOptions),
          },
        },
      },
    },
  }),
  requireApiKey({ agent: ["create"] }),
  validator(
    "json",
    z.object({ name: agentNameSchema, config: agentConfig }),
    agentConfigHook
  ),
  async (c) => {
    const payload = c.req.valid("json")

    const [agent] = await db
      .insert(agentsTable)
      .values({
        id: crypto.randomUUID(),
        organizationId: c.get("organizationId"),
        name: payload.name,
        config: payload.config,
      })
      .returning({
        id: agentsTable.id,
        name: agentsTable.name,
        config: agentsTable.config,
        createdAt: agentsTable.createdAt,
        updatedAt: agentsTable.updatedAt,
      })

    return c.json(agent, 201)
  }
)

agentRoutes.get(
  "/:id",
  describeRoute({
    operationId: "getAgent",
    summary: "Get an agent",
    description: "Returns the agent with its draft config.",
    tags: ["Agents"],
    responses: {
      200: {
        description: "Agent",
        content: {
          "application/json": {
            schema: resolver(agentSchema, agentResponseOptions),
          },
        },
      },
      404: agentNotFoundResponse,
    },
  }),
  requireApiKey({ agent: ["read"] }),
  validator("param", agentIdParamsSchema),
  async (c) => {
    const agent = await db.query.agentsTable.findFirst({
      where: {
        id: c.req.valid("param").id,
        organizationId: c.get("organizationId"),
      },
      columns: { organizationId: false },
    })

    if (!agent) {
      return c.json({ error: "Agent not found" }, 404)
    }

    return c.json(agent, 200)
  }
)

agentRoutes.patch(
  "/:id",
  describeRoute({
    operationId: "updateAgent",
    summary: "Update an agent",
    description: "Updates the agent and its draft config.",
    tags: ["Agents"],
    responses: {
      200: {
        description: "Updated agent",
        content: {
          "application/json": {
            schema: resolver(agentSchema, agentResponseOptions),
          },
        },
      },
      404: agentNotFoundResponse,
    },
  }),
  requireApiKey({ agent: ["update"] }),
  validator("param", agentIdParamsSchema),
  validator(
    "json",
    z
      .object({
        name: agentNameSchema.optional(),
        config: agentConfig
          .optional()
          .meta({ description: "Replaces the whole draft config" }),
      })
      .refine((payload) => payload.name || payload.config, {
        message: "Provide name or config",
      }),
    agentConfigHook
  ),
  async (c) => {
    const payload = c.req.valid("json")

    const [agent] = await db
      .update(agentsTable)
      .set({
        name: payload.name,
        config: payload.config,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(agentsTable.id, c.req.valid("param").id),
          eq(agentsTable.organizationId, c.get("organizationId"))
        )
      )
      .returning({
        id: agentsTable.id,
        name: agentsTable.name,
        config: agentsTable.config,
        createdAt: agentsTable.createdAt,
        updatedAt: agentsTable.updatedAt,
      })

    if (!agent) {
      return c.json({ error: "Agent not found" }, 404)
    }

    return c.json(agent, 200)
  }
)

agentRoutes.delete(
  "/:id",
  describeRoute({
    operationId: "deleteAgent",
    summary: "Delete an agent",
    description: "Deletes the agent and its versions.",
    tags: ["Agents"],
    responses: {
      200: {
        description: "Deleted agent",
        content: {
          "application/json": {
            schema: resolver(z.object({ id: agentFields.id })),
          },
        },
      },
      404: agentNotFoundResponse,
    },
  }),
  requireApiKey({ agent: ["delete"] }),
  validator("param", agentIdParamsSchema),
  async (c) => {
    const [agent] = await db
      .delete(agentsTable)
      .where(
        and(
          eq(agentsTable.id, c.req.valid("param").id),
          eq(agentsTable.organizationId, c.get("organizationId"))
        )
      )
      .returning({ id: agentsTable.id })

    if (!agent) {
      return c.json({ error: "Agent not found" }, 404)
    }

    return c.json(agent, 200)
  }
)

agentRoutes.get(
  "/:id/versions",
  describeRoute({
    operationId: "listAgentVersions",
    summary: "List an agent's versions",
    description: "Returns all versions of the agent sorted by version number.",
    tags: ["Agents"],
    responses: {
      200: {
        description: "Agent versions",
        content: {
          "application/json": {
            schema: resolver(z.array(z.object(agentVersionFields))),
          },
        },
      },
      404: agentNotFoundResponse,
    },
  }),
  requireApiKey({ agent: ["read"] }),
  validator("param", agentIdParamsSchema),
  async (c) => {
    const agent = await db.query.agentsTable.findFirst({
      where: {
        id: c.req.valid("param").id,
        organizationId: c.get("organizationId"),
      },
      columns: { id: true },
      with: {
        versions: { columns: { config: false }, orderBy: { number: "desc" } },
      },
    })

    if (!agent) {
      return c.json({ error: "Agent not found" }, 404)
    }

    return c.json(agent.versions, 200)
  }
)

agentRoutes.get(
  "/:id/versions/:number",
  describeRoute({
    operationId: "getAgentVersion",
    summary: "Get an agent version",
    description: "Returns the agent version with its config.",
    tags: ["Agents"],
    responses: {
      200: {
        description: "Agent version",
        content: {
          "application/json": {
            schema: resolver(agentVersionSchema, agentResponseOptions),
          },
        },
      },
      404: {
        description: "No version with this number for the agent",
        content: {
          "application/json": {
            schema: resolver(
              z.object({ error: z.literal("Agent version not found") })
            ),
          },
        },
      },
    },
  }),
  requireApiKey({ agent: ["read"] }),
  validator(
    "param",
    agentIdParamsSchema.extend({
      number: z.coerce
        .number()
        .int()
        .positive()
        .meta({ description: "Version number", example: 3 }),
    })
  ),
  async (c) => {
    const { id, number } = c.req.valid("param")

    const version = await db.query.agentVersionsTable.findFirst({
      where: {
        agentId: id,
        number,
        agent: { organizationId: c.get("organizationId") },
      },
    })

    if (!version) {
      return c.json({ error: "Agent version not found" }, 404)
    }

    return c.json(version, 200)
  }
)

agentRoutes.post(
  "/:id/publish",
  describeRoute({
    operationId: "publishAgent",
    summary: "Publish an agent",
    description:
      "Snapshots the draft config as a new version with the next version number.",
    tags: ["Agents"],
    responses: {
      201: {
        description: "Published version",
        content: {
          "application/json": {
            schema: resolver(agentVersionSchema, agentResponseOptions),
          },
        },
      },
      404: agentNotFoundResponse,
    },
  }),
  requireApiKey({ agent: ["update"] }),
  validator("param", agentIdParamsSchema),
  validator(
    "json",
    z.object({
      name: z.string().trim().max(255).optional().meta({
        description: "Optional label for the version",
        example: "Holiday hours",
      }),
      description: z.string().trim().optional().meta({
        description: "Optional notes about what changed",
        example: "Adds the December opening hours",
      }),
    })
  ),
  async (c) => {
    const agentId = c.req.valid("param").id
    const organizationId = c.get("organizationId")
    const payload = c.req.valid("json")

    const version = await db.transaction(async (tx) => {
      const agent = await tx.query.agentsTable.findFirst({
        where: { id: agentId, organizationId },
        columns: { config: true },
      })

      if (!agent) {
        return null
      }

      const latestVersion = await tx.query.agentVersionsTable.findFirst({
        where: { agentId },
        columns: { number: true },
        orderBy: { number: "desc" },
      })

      const [created] = await tx
        .insert(agentVersionsTable)
        .values({
          id: crypto.randomUUID(),
          agentId,
          number: (latestVersion?.number ?? 0) + 1,
          name: payload.name,
          description: payload.description,
          config: agent.config,
        })
        .returning()

      return created
    })

    if (!version) {
      return c.json({ error: "Agent not found" }, 404)
    }

    return c.json(version, 201)
  }
)
