import { randomBytes } from "node:crypto"

import { db } from "@workspace/db/client"
import type {
  WebhookEvent,
  WebhookEventType,
  WebhookHeader,
} from "@workspace/shared/api/webhooks/types"
import type { DeliverWebhookPayload } from "@workspace/shared/jobs/webhooks/types"
import { decrypt, encrypt } from "@/lib/encryption"
import { logger } from "@/lib/logger"
import { webhooksQueue } from "@/lib/queues"

export function generateWebhookSecret() {
  return `whsec_${randomBytes(32).toString("base64")}`
}

export function encryptWebhookHeaders(headers: WebhookHeader[]) {
  return headers.map(({ key, value }) => ({ key, value: encrypt(value) }))
}

export function decryptWebhookHeaders(headers: WebhookHeader[]) {
  return headers.map(({ key, value }) => ({ key, value: decrypt(value) }))
}

async function getSubscribedEndpoints(
  organizationId: string,
  type: WebhookEventType
) {
  const endpoints = await db.query.webhookEndpointsTable.findMany({
    where: { organizationId, enabled: true },
    columns: { id: true, events: true, agentIds: true },
  })

  return endpoints.filter((endpoint) => endpoint.events.includes(type))
}

async function queueDeliveries(endpointIds: string[], event: WebhookEvent) {
  const jobs = endpointIds.map((endpointId) => {
    const payload: DeliverWebhookPayload = { endpointId, event }

    return {
      name: "deliver",
      data: payload,
      opts: {
        // Retries after about 30 s, 1 m, 2 m, 4 m and 8 m
        attempts: 6,
        backoff: { type: "exponential", delay: 30_000 },
        removeOnComplete: true,
        removeOnFail: { age: 7 * 24 * 60 * 60, count: 10_000 },
      },
    }
  })

  await webhooksQueue.addBulk(jobs)
}

export async function emitCallWebhookEvent(
  type: "call.started" | "call.ended" | "call.extraction_completed",
  organizationId: string,
  callId: string
) {
  try {
    const endpoints = await getSubscribedEndpoints(organizationId, type)
    if (endpoints.length === 0) {
      return
    }

    const call = await db.query.callsTable.findFirst({
      where: { id: callId, organizationId },
      columns: {
        organizationId: false,
        livekitRoomName: false,
        recordingStartedAt: false,
      },
      with: {
        extractionResults: {
          columns: { callId: false, latest: false },
          orderBy: { createdAt: "desc", name: "asc" },
        },
      },
    })
    if (!call) {
      return
    }

    const agentEndpoints = endpoints.filter((endpoint) => {
      if (!endpoint.agentIds) {
        return true
      }
      return endpoint.agentIds.includes(call.agentId)
    })
    if (agentEndpoints.length === 0) {
      return
    }

    const event: WebhookEvent = {
      id: crypto.randomUUID(),
      type,
      createdAt: new Date(),
      data: call,
    }

    await queueDeliveries(
      agentEndpoints.map((endpoint) => endpoint.id),
      event
    )
  } catch (error) {
    logger.error(
      { err: error, type, callId },
      "Failed to emit call webhook event"
    )
  }
}
