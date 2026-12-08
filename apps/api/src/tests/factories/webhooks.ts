import { vi } from "vitest"

import { db } from "@workspace/db/client"
import { webhookEndpointsTable } from "@workspace/db/schema/webhooks"
import type { DeliverWebhookPayload } from "@workspace/shared/jobs/webhooks/types"
import { encrypt } from "@/lib/encryption"
import { webhooksQueue } from "@/lib/queues"
import { encryptWebhookHeaders, generateWebhookSecret } from "@/lib/webhooks"

export async function createWebhookEndpoint(
  organizationId: string,
  overrides: Partial<typeof webhookEndpointsTable.$inferInsert> = {}
) {
  const secret = overrides.secret ?? generateWebhookSecret()
  const [endpoint] = await db
    .insert(webhookEndpointsTable)
    .values({
      id: crypto.randomUUID(),
      organizationId,
      name: "Test webhook",
      url: "https://hooks.example.com/phoneflow",
      events: ["call.started", "call.ended", "call.extraction_completed"],
      ...overrides,
      headers: encryptWebhookHeaders(overrides.headers ?? []),
      secret: encrypt(secret),
    })
    .returning()
  return { ...endpoint, headers: overrides.headers ?? [], secret }
}

export function getQueuedWebhookDeliveries() {
  return vi
    .mocked(webhooksQueue.addBulk)
    .mock.calls.flatMap(([jobs]) =>
      jobs.map((job) => job.data as DeliverWebhookPayload)
    )
}
