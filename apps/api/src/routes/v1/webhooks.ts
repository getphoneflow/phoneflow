import { and, eq } from "drizzle-orm"
import { Hono } from "hono"
import { describeRoute, resolver, validator } from "hono-openapi"
import { z } from "zod"

import { db } from "@workspace/db/client"
import { webhookEndpointsTable } from "@workspace/db/schema/webhooks"
import { webhookEventTypes } from "@workspace/shared/api/webhooks/types"
import { requireApiKey } from "@/lib/auth/api-key"
import { encrypt } from "@/lib/encryption"
import {
  decryptWebhookHeaders,
  encryptWebhookHeaders,
  generateWebhookSecret,
} from "@/lib/webhooks"

const webhookIdParamsSchema = z.object({
  id: z.uuid().meta({
    description: "Webhook ID",
    example: "3f6a1c9e-8b2d-4e7f-a5c3-1d9b0e4f7a62",
  }),
})

const nameSchema = z.string().trim().min(1).max(255).meta({
  description: "Name of the webhook",
  example: "Update CRM lead",
})

const urlSchema = z
  .httpUrl("URL must use HTTP or HTTPS and a domain name")
  .max(2048)
  .meta({
    description: "HTTP(S) URL with a domain name that receives the events",
    example: "https://example.com/webhooks/4f2a9c1e",
  })

const eventsSchema = z
  .array(z.enum(webhookEventTypes))
  .min(1)
  .meta({
    description:
      "Events to receive: `call.started`, `call.ended` (also unanswered calls) or `call.extraction_completed`",
    example: ["call.extraction_completed"],
  })

const agentIdsSchema = z
  .array(z.uuid())
  .max(100)
  .nullable()
  .meta({
    description: "Agents whose events are sent. Null or empty for all agents",
    example: ["0b9d4f3e-5c1a-4f7e-9a63-2f8f1d6c7b21"],
  })

const headersSchema = z
  .array(
    z
      .object({
        key: z
          .string()
          .trim()
          .min(1)
          .meta({ description: "Header name", example: "Authorization" }),
        value: z
          .string()
          .min(1)
          .meta({ description: "Header value", example: "Bearer 8f3c2a91d7" }),
      })
      .meta({ id: "WebhookHeader" })
  )
  .meta({
    description: "Custom headers sent with every request",
    example: [{ key: "Authorization", value: "Bearer 8f3c2a91d7" }],
  })

const webhookSchema = z
  .object({
    id: webhookIdParamsSchema.shape.id,
    name: nameSchema,
    url: urlSchema,
    events: eventsSchema,
    agentIds: agentIdsSchema,
    headers: headersSchema,
    enabled: z.boolean().meta({
      description: "Whether events are sent",
      example: true,
    }),
    createdAt: z.iso.datetime().meta({
      description: "When the webhook was created",
      example: "2026-12-07T10:00:00.000Z",
    }),
    updatedAt: z.iso.datetime().meta({
      description: "When the webhook was last updated",
      example: "2026-12-07T10:00:00.000Z",
    }),
  })
  .meta({ id: "Webhook" })

const webhookNotFoundResponse = {
  description: "No webhook with this ID in the organization",
  content: {
    "application/json": {
      schema: resolver(z.object({ error: z.literal("Webhook not found") })),
    },
  },
}

export const webhookRoutes = new Hono()

webhookRoutes.get(
  "/",
  describeRoute({
    operationId: "listWebhooks",
    summary: "List webhooks",
    description:
      "Returns all webhooks in the organization sorted by creation date.",
    tags: ["Webhooks"],
    responses: {
      200: {
        description: "Webhooks",
        content: {
          "application/json": { schema: resolver(z.array(webhookSchema)) },
        },
      },
    },
  }),
  requireApiKey({ webhook: ["read"] }),
  async (c) => {
    const webhooks = await db.query.webhookEndpointsTable.findMany({
      where: { organizationId: c.get("organizationId") },
      columns: { organizationId: false, secret: false },
      orderBy: { createdAt: "desc" },
    })

    return c.json(
      webhooks.map((webhook) => ({
        ...webhook,
        headers: decryptWebhookHeaders(webhook.headers),
      })),
      200
    )
  }
)

webhookRoutes.post(
  "/",
  describeRoute({
    operationId: "createWebhook",
    summary: "Create a webhook",
    description: `Creates a webhook that receives call events.

Each event is a POST request with the JSON body \`{ id, type, createdAt, data }\`, where \`data\` is the call as returned by \`GET /v1/calls/{id}\`. Requests are signed with [Standard Webhooks](https://www.standardwebhooks.com/) using the \`secret\`, returned only in this response.

5xx, 408 and 429 responses, timeouts (10 seconds) and network errors are retried for about 15 minutes. Use \`webhook-id\` to ignore duplicates.`,
    tags: ["Webhooks"],
    responses: {
      201: {
        description: "Created webhook",
        content: {
          "application/json": {
            schema: resolver(
              webhookSchema
                .extend({
                  secret: z.string().meta({
                    description: "Signing secret, returned only on creation",
                    example:
                      "whsec_V8xwgJ4uiE19Dk5CKjg/Ijj2vlQ5B1uzDhPESDMuBvo=",
                  }),
                })
                .meta({ id: "CreatedWebhook" })
            ),
          },
        },
      },
      404: {
        description: "One of `agentIds` is not an agent of the organization",
        content: {
          "application/json": {
            schema: resolver(z.object({ error: z.literal("Agent not found") })),
          },
        },
      },
    },
  }),
  requireApiKey({ webhook: ["create"] }),
  validator(
    "json",
    z
      .object({
        name: nameSchema,
        url: urlSchema,
        events: eventsSchema,
        agentIds: agentIdsSchema.optional(),
        headers: headersSchema.optional(),
      })
      .strict()
  ),
  async (c) => {
    const organizationId = c.get("organizationId")
    const payload = c.req.valid("json")
    const headers = payload.headers ?? []
    const agentIds = payload.agentIds?.length
      ? [...new Set(payload.agentIds)]
      : null

    if (agentIds?.length) {
      const agents = await db.query.agentsTable.findMany({
        where: { id: { in: agentIds }, organizationId },
        columns: { id: true },
      })
      if (agents.length < agentIds.length) {
        return c.json({ error: "Agent not found" }, 404)
      }
    }

    const secret = generateWebhookSecret()
    const [webhook] = await db
      .insert(webhookEndpointsTable)
      .values({
        id: crypto.randomUUID(),
        organizationId,
        name: payload.name,
        url: payload.url,
        events: [...new Set(payload.events)],
        agentIds,
        headers: encryptWebhookHeaders(headers),
        secret: encrypt(secret),
      })
      .returning()

    const { organizationId: _, secret: __, ...fields } = webhook
    return c.json({ ...fields, headers, secret }, 201)
  }
)

webhookRoutes.get(
  "/:id",
  describeRoute({
    operationId: "getWebhook",
    summary: "Get a webhook",
    description: "Returns the webhook.",
    tags: ["Webhooks"],
    responses: {
      200: {
        description: "Webhook",
        content: { "application/json": { schema: resolver(webhookSchema) } },
      },
      404: webhookNotFoundResponse,
    },
  }),
  requireApiKey({ webhook: ["read"] }),
  validator("param", webhookIdParamsSchema),
  async (c) => {
    const webhook = await db.query.webhookEndpointsTable.findFirst({
      where: {
        id: c.req.valid("param").id,
        organizationId: c.get("organizationId"),
      },
      columns: { organizationId: false, secret: false },
    })

    if (!webhook) {
      return c.json({ error: "Webhook not found" }, 404)
    }

    return c.json(
      { ...webhook, headers: decryptWebhookHeaders(webhook.headers) },
      200
    )
  }
)

webhookRoutes.delete(
  "/:id",
  describeRoute({
    operationId: "deleteWebhook",
    summary: "Delete a webhook",
    description: "Deletes the webhook. Pending deliveries are not sent.",
    tags: ["Webhooks"],
    responses: {
      200: {
        description: "Deleted webhook",
        content: {
          "application/json": {
            schema: resolver(z.object({ id: webhookIdParamsSchema.shape.id })),
          },
        },
      },
      404: webhookNotFoundResponse,
    },
  }),
  requireApiKey({ webhook: ["delete"] }),
  validator("param", webhookIdParamsSchema),
  async (c) => {
    const [webhook] = await db
      .delete(webhookEndpointsTable)
      .where(
        and(
          eq(webhookEndpointsTable.id, c.req.valid("param").id),
          eq(webhookEndpointsTable.organizationId, c.get("organizationId"))
        )
      )
      .returning({ id: webhookEndpointsTable.id })

    if (!webhook) {
      return c.json({ error: "Webhook not found" }, 404)
    }

    return c.json(webhook, 200)
  }
)
