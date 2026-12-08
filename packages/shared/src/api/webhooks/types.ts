import type { z } from "zod"

import type { CallDetailResponse } from "@workspace/shared/api/calls/types"
import type {
  updateWebhookRequestSchema,
  webhookRequestSchema,
} from "./schemas"

export const webhookEventTypes = [
  "call.started",
  "call.ended",
  "call.extraction_completed",
] as const

export type WebhookEventType = (typeof webhookEventTypes)[number]

export type WebhookHeader = { key: string; value: string }

export type WebhookEvent = {
  id: string
  type: WebhookEventType
  createdAt: Date
  data: Omit<
    CallDetailResponse,
    | "organizationId"
    | "livekitRoomName"
    | "recordingStartedAt"
    | "agent"
    | "agentVersion"
  >
}

export type WebhookTargetResponse =
  | { skip: true }
  | { skip: false; url: string; secret: string; headers: WebhookHeader[] }

export type WebhookRequest = z.infer<typeof webhookRequestSchema>
export type UpdateWebhookRequest = z.infer<typeof updateWebhookRequestSchema>

export type WebhookResponse = {
  id: string
  name: string
  url: string
  events: WebhookEventType[]
  agentIds: string[] | null
  headers: WebhookHeader[]
  enabled: boolean
  createdAt: Date
  updatedAt: Date
}

export type WebhookListResponse = WebhookResponse[]

export type CreateWebhookResponse = WebhookResponse & { secret: string }

export type WebhookSecretResponse = { secret: string }

export type DeleteWebhookResponse = { id: string }
