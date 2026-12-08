import type { WebhookEvent } from "@workspace/shared/api/webhooks/types"

export type DeliverWebhookPayload = {
  endpointId: string
  event: WebhookEvent
}
