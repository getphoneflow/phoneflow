import { createHmac } from "node:crypto"
import { UnrecoverableError } from "bullmq"

import type { WebhookTargetResponse } from "@workspace/shared/api/webhooks/types"
import type { DeliverWebhookPayload } from "@workspace/shared/jobs/webhooks/types"
import { api } from "@/lib/api"

export async function deliver({ endpointId, event }: DeliverWebhookPayload) {
  const target = await api.get<WebhookTargetResponse>(
    `/webhooks/${endpointId}/target`
  )
  if (target.skip) {
    return
  }

  // Standard Webhooks signature: https://www.standardwebhooks.com/
  const body = JSON.stringify(event)
  const timestamp = Math.floor(Date.now() / 1000)
  const key = Buffer.from(target.secret.replace(/^whsec_/, ""), "base64")
  const signature = createHmac("sha256", key)
    .update(`${event.id}.${timestamp}.${body}`)
    .digest("base64")

  const headers = new Headers(
    target.headers.map((header) => [header.key, header.value])
  )
  headers.set("content-type", "application/json")
  headers.set("user-agent", "Phoneflow-Webhooks/1.0")
  headers.set("webhook-id", event.id)
  headers.set("webhook-timestamp", String(timestamp))
  headers.set("webhook-signature", `v1,${signature}`)

  const response = await fetch(target.url, {
    method: "POST",
    headers,
    body,
    redirect: "manual",
    signal: AbortSignal.timeout(10_000),
  })
  await response.body?.cancel()

  if (response.ok) {
    return
  }

  const message = `Webhook responded with ${response.status}`
  const retryable =
    response.status >= 500 || response.status === 408 || response.status === 429
  throw retryable ? new Error(message) : new UnrecoverableError(message)
}
