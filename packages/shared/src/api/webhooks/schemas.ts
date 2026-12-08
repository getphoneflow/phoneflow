import { z } from "zod"

import { webhookEventTypes } from "./types"

export const webhookRequestSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "schemas.webhooks.name.required")
    .max(255, "schemas.webhooks.name.max"),
  url: z
    .httpUrl("schemas.webhooks.url.invalid")
    .max(2048, "schemas.webhooks.url.max"),
  events: z
    .array(z.enum(webhookEventTypes))
    .min(1, "schemas.webhooks.events.required"),
  agentIds: z.array(z.uuid()).max(100, "schemas.webhooks.agents.max"),
  headers: z.array(
    z.object({
      key: z.string().trim().min(1, "schemas.webhooks.headers.key.required"),
      value: z.string().min(1, "schemas.webhooks.headers.value.required"),
    })
  ),
})

export const updateWebhookRequestSchema = webhookRequestSchema
  .extend({ enabled: z.boolean() })
  .partial()

export const webhookParamsSchema = z.object({
  id: z.uuid(),
})
