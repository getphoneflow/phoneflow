import {
  type AnyRelationsFilter,
  and,
  count,
  eq,
  isNull,
  relationsFilterToSQL,
} from "drizzle-orm"
import { Hono } from "hono"

import { db } from "@workspace/db/client"
import { callExtractionResultsTable } from "@workspace/db/schema/call-extractions"
import { callsTable } from "@workspace/db/schema/calls"
import type { AgentConfig } from "@workspace/shared/api/agent-config/types"
import {
  callExtractionRunParamsSchema,
  completeCallExtractionRunRequestSchema,
} from "@workspace/shared/api/call-extractions/schemas"
import type {
  CallExtractionRunJobResponse,
  CompleteCallExtractionRunResponse,
  CreateCallExtractionRunResponse,
} from "@workspace/shared/api/call-extractions/types"
import {
  callListQuerySchema,
  completeCallRequestSchema,
  startInboundCallRequestSchema,
  startOutboundCallRequestSchema,
  startWebCallRequestSchema,
  triggerOutboundCallRequestSchema,
  unansweredCallRequestSchema,
} from "@workspace/shared/api/calls/schemas"
import type {
  CallDetailResponse,
  CallDownloadResponse,
  CallListResponse,
  CallSipConnection,
  CompleteCallResponse,
  EndCallResponse,
  JoinCallResponse,
  RequestCallDownloadResponse,
  StartCallResponse,
  TriggerOutboundCallResponse,
  UnansweredCallResponse,
} from "@workspace/shared/api/calls/types"
import type { ExtractCallPayload } from "@workspace/shared/jobs/call-extraction/types"
import type { SendDownloadCallsPayload } from "@workspace/shared/jobs/emails/types"
import { auth } from "@/lib/auth/config"
import { requireOrganization } from "@/lib/auth/organization"
import { requirePermission } from "@/lib/auth/permissions"
import { requireAuthToken } from "@/lib/auth/token"
import { computeCallCosts, computeCallExtractionCost } from "@/lib/call-cost"
import { recordContactCall, resolvePhoneContactId } from "@/lib/contacts"
import {
  deductOrganizationCredits,
  organizationHasCredits,
} from "@/lib/credits"
import { decrypt } from "@/lib/encryption"
import { env } from "@/lib/env"
import { t } from "@/lib/i18n"
import {
  createAccessToken,
  getRecording,
  MONITOR_IDENTITY_PREFIX,
  placeOutboundCall,
  removeCallParticipants,
  startCallRecording,
  stopCallRecording,
} from "@/lib/livekit"
import { logger } from "@/lib/logger"
import { callExtractionQueue, emailsQueue } from "@/lib/queues"
import { validator } from "@/lib/validator"
import { emitCallWebhookEvent } from "@/lib/webhooks"

export const callRoutes = new Hono()

type ResolvedAgentConfig = {
  organizationId: string
  agentVersionId: string | null
  config: AgentConfig
}

async function resolveAgentConfig(
  agentId: string,
  agentVersionId: string | null
): Promise<ResolvedAgentConfig | null> {
  const agent = await db.query.agentsTable.findFirst({
    where: {
      id: agentId,
    },
    columns: {
      organizationId: true,
      config: true,
    },
  })

  if (!agent) {
    return null
  }

  if (agentVersionId) {
    const version = await db.query.agentVersionsTable.findFirst({
      where: {
        id: agentVersionId,
        agentId,
      },
      columns: {
        config: true,
      },
    })

    if (!version) {
      return null
    }

    return {
      organizationId: agent.organizationId,
      agentVersionId,
      config: version.config,
    }
  }

  return {
    organizationId: agent.organizationId,
    agentVersionId: null,
    config: agent.config,
  }
}

function sipConnection(phoneNumber: {
  number: string
  sipAddress: string | null
  sipUsername: string
  sipPassword: string
}): CallSipConnection | null {
  if (!phoneNumber.sipAddress) {
    return null
  }

  return {
    number: phoneNumber.number,
    address: phoneNumber.sipAddress,
    username: phoneNumber.sipUsername,
    password: decrypt(phoneNumber.sipPassword),
  }
}

callRoutes.post(
  "/start/web",
  requireAuthToken,
  validator("json", startWebCallRequestSchema),
  async (c) => {
    try {
      const payload = c.req.valid("json")

      const resolved = await resolveAgentConfig(
        payload.agentId,
        payload.agentVersionId
      )

      if (!resolved) {
        return c.json(
          { error: t(c.get("locale"), "calls.agent_not_found") },
          404
        )
      }

      if (
        env.IS_CLOUD &&
        !(await organizationHasCredits(resolved.organizationId))
      ) {
        return c.json(
          { error: t(c.get("locale"), "calls.insufficient_credits") },
          402
        )
      }

      const [call] = await db
        .insert(callsTable)
        .values({
          id: crypto.randomUUID(),
          organizationId: resolved.organizationId,
          agentId: payload.agentId,
          agentVersionId: resolved.agentVersionId,
          channel: "web_call",
          direction: "inbound",
          status: "in_progress",
          sttModel: resolved.config.stt.model,
          llmModel: resolved.config.llm.model,
          ttsModel: resolved.config.tts.model,
          livekitRoomName: payload.livekitRoomName,
          startedAt: new Date(payload.startedAt),
        })
        .returning({ id: callsTable.id })

      await startCallRecording(payload.livekitRoomName, call.id)
      await emitCallWebhookEvent(
        "call.started",
        resolved.organizationId,
        call.id
      )

      return c.json(
        {
          callId: call.id,
          organizationId: resolved.organizationId,
          config: resolved.config,
          sip: null,
        } satisfies StartCallResponse,
        201
      )
    } catch (error) {
      logger.error({ err: error }, "Failed to start call")
      return c.json({ error: t(c.get("locale"), "calls.start_failed") }, 500)
    }
  }
)

callRoutes.post(
  "/start/inbound",
  requireAuthToken,
  validator("json", startInboundCallRequestSchema),
  async (c) => {
    try {
      const payload = c.req.valid("json")

      const phoneNumber = await db.query.phoneNumbersTable.findFirst({
        where: {
          number: payload.toNumber,
        },
        columns: {
          number: true,
          organizationId: true,
          agentId: true,
          agentVersionId: true,
          sipAddress: true,
          sipUsername: true,
          sipPassword: true,
        },
      })

      if (!phoneNumber?.agentId) {
        return c.json(
          { error: t(c.get("locale"), "calls.phone_number_not_found") },
          404
        )
      }

      const resolved = await resolveAgentConfig(
        phoneNumber.agentId,
        phoneNumber.agentVersionId
      )

      if (!resolved) {
        return c.json(
          { error: t(c.get("locale"), "calls.phone_number_not_found") },
          404
        )
      }

      if (
        env.IS_CLOUD &&
        !(await organizationHasCredits(phoneNumber.organizationId))
      ) {
        return c.json(
          { error: t(c.get("locale"), "calls.insufficient_credits") },
          402
        )
      }

      const contactId = await resolvePhoneContactId(
        phoneNumber.organizationId,
        "inbound",
        payload.fromNumber,
        payload.toNumber
      )

      const [call] = await db
        .insert(callsTable)
        .values({
          id: crypto.randomUUID(),
          organizationId: phoneNumber.organizationId,
          agentId: phoneNumber.agentId,
          agentVersionId: resolved.agentVersionId,
          contactId,
          channel: "phone_call",
          direction: "inbound",
          status: "in_progress",
          fromNumber: payload.fromNumber,
          toNumber: payload.toNumber,
          sttModel: resolved.config.stt.model,
          llmModel: resolved.config.llm.model,
          ttsModel: resolved.config.tts.model,
          livekitRoomName: payload.livekitRoomName,
          startedAt: new Date(payload.startedAt),
        })
        .returning({ id: callsTable.id })

      await startCallRecording(payload.livekitRoomName, call.id)
      await emitCallWebhookEvent(
        "call.started",
        phoneNumber.organizationId,
        call.id
      )

      return c.json(
        {
          callId: call.id,
          organizationId: resolved.organizationId,
          config: resolved.config,
          sip: sipConnection(phoneNumber),
        } satisfies StartCallResponse,
        201
      )
    } catch (error) {
      logger.error({ err: error }, "Failed to start call")
      return c.json({ error: t(c.get("locale"), "calls.start_failed") }, 500)
    }
  }
)

callRoutes.post(
  "/start/outbound",
  requireAuthToken,
  validator("json", startOutboundCallRequestSchema),
  async (c) => {
    try {
      const payload = c.req.valid("json")

      const resolved = await resolveAgentConfig(
        payload.agentId,
        payload.agentVersionId
      )

      if (!resolved) {
        return c.json(
          { error: t(c.get("locale"), "calls.agent_not_found") },
          404
        )
      }

      const phoneNumber = await db.query.phoneNumbersTable.findFirst({
        where: {
          number: payload.fromNumber,
          organizationId: resolved.organizationId,
        },
        columns: {
          number: true,
          sipAddress: true,
          sipUsername: true,
          sipPassword: true,
        },
      })

      if (
        env.IS_CLOUD &&
        !(await organizationHasCredits(resolved.organizationId))
      ) {
        return c.json(
          { error: t(c.get("locale"), "calls.insufficient_credits") },
          402
        )
      }

      const contactId = await resolvePhoneContactId(
        resolved.organizationId,
        "outbound",
        payload.fromNumber,
        payload.toNumber
      )

      const [call] = await db
        .insert(callsTable)
        .values({
          id: payload.callId,
          organizationId: resolved.organizationId,
          agentId: payload.agentId,
          agentVersionId: resolved.agentVersionId,
          contactId,
          channel: "phone_call",
          direction: "outbound",
          status: "in_progress",
          fromNumber: payload.fromNumber,
          toNumber: payload.toNumber,
          sttModel: resolved.config.stt.model,
          llmModel: resolved.config.llm.model,
          ttsModel: resolved.config.tts.model,
          livekitRoomName: payload.livekitRoomName,
          startedAt: new Date(payload.startedAt),
          batchCallId: payload.batchCallId,
          metadata: payload.metadata ?? null,
        })
        .returning({ id: callsTable.id })

      await startCallRecording(payload.livekitRoomName, call.id)
      await emitCallWebhookEvent(
        "call.started",
        resolved.organizationId,
        call.id
      )

      return c.json(
        {
          callId: call.id,
          organizationId: resolved.organizationId,
          config: resolved.config,
          sip: phoneNumber ? sipConnection(phoneNumber) : null,
        } satisfies StartCallResponse,
        201
      )
    } catch (error) {
      logger.error({ err: error }, "Failed to start call")
      return c.json({ error: t(c.get("locale"), "calls.start_failed") }, 500)
    }
  }
)

callRoutes.post(
  "/unanswered",
  requireAuthToken,
  validator("json", unansweredCallRequestSchema),
  async (c) => {
    try {
      const payload = c.req.valid("json")

      const resolved = await resolveAgentConfig(
        payload.agentId,
        payload.agentVersionId
      )

      if (!resolved) {
        return c.json(
          { error: t(c.get("locale"), "calls.agent_not_found") },
          404
        )
      }

      const contactId = await resolvePhoneContactId(
        resolved.organizationId,
        "outbound",
        payload.fromNumber,
        payload.toNumber
      )
      const startedAt = new Date(payload.startedAt)

      const [call] = await db
        .insert(callsTable)
        .values({
          id: payload.callId,
          organizationId: resolved.organizationId,
          agentId: payload.agentId,
          agentVersionId: resolved.agentVersionId,
          contactId,
          channel: "phone_call",
          direction: "outbound",
          status: "no_answer",
          endReason: "no_answer",
          fromNumber: payload.fromNumber,
          toNumber: payload.toNumber,
          sttModel: resolved.config.stt.model,
          llmModel: resolved.config.llm.model,
          ttsModel: resolved.config.tts.model,
          livekitRoomName: payload.livekitRoomName,
          startedAt,
          endedAt: new Date(payload.endedAt),
          durationMs: 0,
          ...(env.IS_CLOUD
            ? {
                sttCost: "0",
                llmCost: "0",
                ttsCost: "0",
                telephonyCost: "0",
                platformCost: "0",
                extractionCost: "0",
                totalCost: "0",
              }
            : {}),
          batchCallId: payload.batchCallId,
          metadata: payload.metadata ?? null,
        })
        .returning({ id: callsTable.id })

      if (contactId) {
        await recordContactCall(contactId, startedAt, 0)
      }

      await emitCallWebhookEvent("call.ended", resolved.organizationId, call.id)

      return c.json({ callId: call.id } satisfies UnansweredCallResponse, 201)
    } catch (error) {
      logger.error({ err: error }, "Failed to record unanswered call")
      return c.json(
        { error: t(c.get("locale"), "calls.record_unanswered_failed") },
        500
      )
    }
  }
)

callRoutes.post(
  "/complete",
  requireAuthToken,
  validator("json", completeCallRequestSchema),
  async (c) => {
    try {
      const payload = c.req.valid("json")

      const call = await db.query.callsTable.findFirst({
        where: {
          id: payload.callId,
        },
      })

      if (!call) {
        return c.json({ error: t(c.get("locale"), "calls.not_found") }, 404)
      }

      if (call.endedAt) {
        return c.json({ error: t(c.get("locale"), "calls.already_ended") }, 409)
      }

      const endedAt = new Date(payload.endedAt)

      if (endedAt.getTime() < call.startedAt.getTime()) {
        return c.json(
          { error: t(c.get("locale"), "calls.ended_before_started") },
          400
        )
      }

      const durationMs = endedAt.getTime() - call.startedAt.getTime()
      const costs = env.IS_CLOUD
        ? computeCallCosts({
            durationMs,
            channel: call.channel,
            sttModel: call.sttModel,
            llmModel: call.llmModel,
            ttsModel: call.ttsModel,
          })
        : null

      const recordingStartedAt = await stopCallRecording(call.livekitRoomName)

      const [updated] = await db
        .update(callsTable)
        .set({
          status: payload.status,
          endReason: payload.endReason,
          endedAt,
          durationMs,
          recordingStartedAt,
          ...(costs
            ? {
                sttCost: costs.stt.toFixed(6),
                llmCost: costs.llm.toFixed(6),
                ttsCost: costs.tts.toFixed(6),
                telephonyCost: costs.telephony.toFixed(6),
                platformCost: costs.platform.toFixed(6),
                extractionCost: "0",
                totalCost: costs.total.toFixed(6),
              }
            : {}),
          transcript: payload.transcript,
          variables: payload.variables ?? null,
          updatedAt: new Date(),
        })
        .where(
          and(eq(callsTable.id, payload.callId), isNull(callsTable.endedAt))
        )
        .returning()

      if (!updated) {
        return c.json({ error: t(c.get("locale"), "calls.already_ended") }, 409)
      }

      if (call.contactId) {
        await recordContactCall(call.contactId, call.startedAt, durationMs)
      }

      if (costs) {
        await deductOrganizationCredits(call.organizationId, costs.total)
      }

      const extractions = await db.query.callExtractionsTable.findMany({
        where: { agents: { agentId: updated.agentId } },
        orderBy: { createdAt: "asc" },
      })

      if (payload.transcript.length > 0 && extractions.length > 0) {
        const runId = crypto.randomUUID()
        await db.insert(callExtractionResultsTable).values(
          extractions.map((extraction) => ({
            id: crypto.randomUUID(),
            runId,
            callId: updated.id,
            callExtractionId: extraction.id,
            name: extraction.name,
            model: extraction.model,
            schema: extraction.schema,
            status: "pending" as const,
          }))
        )
        await callExtractionQueue.add("extract", {
          callId: updated.id,
          runId,
        } satisfies ExtractCallPayload)
      }

      await emitCallWebhookEvent(
        "call.ended",
        updated.organizationId,
        updated.id
      )

      return c.json({
        id: updated.id,
        durationMs,
      } satisfies CompleteCallResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to complete call")
      return c.json({ error: t(c.get("locale"), "calls.complete_failed") }, 500)
    }
  }
)

callRoutes.get(
  "/:callId/extraction-runs/:runId",
  requireAuthToken,
  validator("param", callExtractionRunParamsSchema),
  async (c) => {
    const locale = c.get("locale")
    const { callId, runId } = c.req.valid("param")

    try {
      const call = await db.query.callsTable.findFirst({
        where: { id: callId },
        columns: { transcript: true },
        with: {
          extractionResults: {
            where: { runId, status: "pending" },
            columns: { id: true, model: true, schema: true },
            with: { callExtraction: { columns: { description: true } } },
          },
        },
      })

      if (!call?.transcript) {
        return c.json({ error: t(locale, "calls.not_found") }, 404)
      }

      return c.json({
        transcript: call.transcript,
        extractions: call.extractionResults.flatMap((result) =>
          result.callExtraction
            ? [
                {
                  id: result.id,
                  description: result.callExtraction.description,
                  model: result.model,
                  schema: result.schema,
                },
              ]
            : []
        ),
      } satisfies CallExtractionRunJobResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to load call extraction run")
      return c.json({ error: t(locale, "calls.extraction_load_failed") }, 500)
    }
  }
)

callRoutes.patch(
  "/:callId/extraction-runs/:runId",
  requireAuthToken,
  validator("param", callExtractionRunParamsSchema),
  validator("json", completeCallExtractionRunRequestSchema),
  async (c) => {
    const locale = c.get("locale")
    const { callId, runId } = c.req.valid("param")
    const { results: outcomes } = c.req.valid("json")

    try {
      const charge = await db.transaction(async (tx) => {
        const [call] = await tx
          .select({
            organizationId: callsTable.organizationId,
            durationMs: callsTable.durationMs,
            extractionCost: callsTable.extractionCost,
            totalCost: callsTable.totalCost,
          })
          .from(callsTable)
          .where(eq(callsTable.id, callId))
          .for("update")

        if (!call) {
          return null
        }

        const results = await tx
          .select({
            id: callExtractionResultsTable.id,
            model: callExtractionResultsTable.model,
          })
          .from(callExtractionResultsTable)
          .where(
            and(
              eq(callExtractionResultsTable.runId, runId),
              eq(callExtractionResultsTable.callId, callId),
              eq(callExtractionResultsTable.status, "pending")
            )
          )

        if (results.length === 0) {
          return {
            organizationId: call.organizationId,
            cost: 0,
            extractionCompleted: false,
          }
        }

        await tx
          .update(callExtractionResultsTable)
          .set({ latest: false })
          .where(eq(callExtractionResultsTable.callId, callId))

        let cost = 0
        for (const result of results) {
          const outcome = outcomes.find((item) => item.id === result.id)
          const completed = outcome?.status === "completed"
          const resultCost =
            completed && env.IS_CLOUD
              ? computeCallExtractionCost({
                  durationMs: call.durationMs ?? 0,
                  model: result.model,
                })
              : null
          cost += resultCost ?? 0

          await tx
            .update(callExtractionResultsTable)
            .set({
              status: completed ? "completed" : "failed",
              value: completed ? outcome.value : null,
              cost: resultCost?.toFixed(6) ?? null,
              latest: completed,
            })
            .where(eq(callExtractionResultsTable.id, result.id))
        }

        if (!env.IS_CLOUD) {
          return {
            organizationId: call.organizationId,
            cost: 0,
            extractionCompleted: true,
          }
        }

        await tx
          .update(callsTable)
          .set({
            extractionCost: (Number(call.extractionCost) + cost).toFixed(6),
            totalCost: (Number(call.totalCost) + cost).toFixed(6),
            updatedAt: new Date(),
          })
          .where(eq(callsTable.id, callId))

        return {
          organizationId: call.organizationId,
          cost,
          extractionCompleted: true,
        }
      })

      if (!charge) {
        return c.json({ error: t(locale, "calls.not_found") }, 404)
      }

      await deductOrganizationCredits(charge.organizationId, charge.cost)

      if (charge.extractionCompleted) {
        await emitCallWebhookEvent(
          "call.extraction_completed",
          charge.organizationId,
          callId
        )
      }

      return c.json({ id: runId } satisfies CompleteCallExtractionRunResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to complete call extraction run")
      return c.json({ error: t(locale, "calls.extraction_update_failed") }, 500)
    }
  }
)

callRoutes.post(
  "/:callId/extraction-runs",
  requireOrganization,
  requirePermission({ callExtraction: ["update"] }),
  async (c) => {
    const locale = c.get("locale")
    const organizationId = c.get("organizationId")
    const callId = c.req.param("callId")

    try {
      const call = await db.query.callsTable.findFirst({
        where: { id: callId, organizationId },
      })

      if (!call) {
        return c.json({ error: t(locale, "calls.not_found") }, 404)
      }

      if (env.IS_CLOUD && !(await organizationHasCredits(organizationId))) {
        return c.json({ error: t(locale, "calls.insufficient_credits") }, 402)
      }

      if (!call.transcript?.length) {
        return c.json({ error: t(locale, "calls.extraction_not_ready") }, 400)
      }

      const extractions = await db.query.callExtractionsTable.findMany({
        where: { agents: { agentId: call.agentId } },
        orderBy: { createdAt: "asc" },
      })

      if (extractions.length === 0) {
        return c.json(
          { error: t(locale, "calls.extraction_none_attached") },
          400
        )
      }

      const runId = crypto.randomUUID()
      await db.insert(callExtractionResultsTable).values(
        extractions.map((extraction) => ({
          id: crypto.randomUUID(),
          runId,
          callId: call.id,
          callExtractionId: extraction.id,
          name: extraction.name,
          model: extraction.model,
          schema: extraction.schema,
          status: "pending" as const,
        }))
      )
      await callExtractionQueue.add("extract", {
        callId: call.id,
        runId,
      } satisfies ExtractCallPayload)

      return c.json(
        { id: runId } satisfies CreateCallExtractionRunResponse,
        201
      )
    } catch (error) {
      logger.error({ err: error }, "Failed to create call extraction run")
      return c.json({ error: t(locale, "calls.extraction_rerun_failed") }, 500)
    }
  }
)

callRoutes.post("/download", requireOrganization, async (c) => {
  const locale = c.get("locale")
  const organizationId = c.get("organizationId")

  try {
    const session = await auth.api.getSession({ headers: c.req.raw.headers })

    if (!session?.user.email) {
      return c.json({ error: t(locale, "calls.user_email_not_found") }, 400)
    }

    const organization = await db.query.organization.findFirst({
      where: {
        id: organizationId,
      },
      columns: {
        name: true,
      },
    })

    if (!organization) {
      return c.json({ error: t(locale, "calls.organization_not_found") }, 404)
    }

    await emailsQueue.add("send-download-calls", {
      to: session.user.email,
      organizationId,
      organizationName: organization.name,
      locale: locale,
    } satisfies SendDownloadCallsPayload)

    return c.json({ ok: true } satisfies RequestCallDownloadResponse)
  } catch (error) {
    logger.error({ err: error }, "Failed to request calls download")
    return c.json({ error: t(locale, "calls.request_download_failed") }, 500)
  }
})

callRoutes.get("/export/:organizationId", requireAuthToken, async (c) => {
  const organizationId = c.req.param("organizationId")

  try {
    const calls = await db.query.callsTable.findMany({
      where: {
        organizationId,
      },
      with: {
        agent: {
          columns: {
            name: true,
          },
        },
        agentVersion: {
          columns: {
            number: true,
          },
        },
        extractionResults: {
          columns: { callId: false, latest: false },
          orderBy: { createdAt: "desc", name: "asc" },
        },
      },
      orderBy: {
        startedAt: "desc",
      },
    })

    return c.json(calls satisfies CallDownloadResponse)
  } catch (error) {
    logger.error({ err: error }, "Failed to export calls")
    return c.json({ error: t(c.get("locale"), "calls.export_failed") }, 500)
  }
})

callRoutes.get("/:callId/recording", requireOrganization, async (c) => {
  const locale = c.get("locale")
  const organizationId = c.get("organizationId")
  const callId = c.req.param("callId")

  try {
    const call = await db.query.callsTable.findFirst({
      where: {
        id: callId,
        organizationId,
      },
      columns: {
        id: true,
      },
    })

    if (!call) {
      return c.json({ error: t(locale, "calls.not_found") }, 404)
    }

    const recording = await getRecording(call.id)

    c.header("Content-Type", "audio/mp4")
    c.header("Cache-Control", "private, max-age=604800, immutable")
    if (recording.ContentLength != null) {
      c.header("Content-Length", String(recording.ContentLength))
    }
    return c.body(recording.Body.transformToWebStream())
  } catch (error) {
    logger.error({ err: error }, "Failed to fetch recording")
    return c.json({ error: t(locale, "calls.load_recording_failed") }, 500)
  }
})

callRoutes.post("/:callId/join", requireOrganization, async (c) => {
  const locale = c.get("locale")
  const organizationId = c.get("organizationId")
  const callId = c.req.param("callId")

  try {
    const call = await db.query.callsTable.findFirst({
      where: {
        id: callId,
        organizationId,
      },
      columns: {
        status: true,
        livekitRoomName: true,
      },
    })

    if (!call) {
      return c.json({ error: t(locale, "calls.not_found") }, 404)
    }

    if (call.status !== "in_progress") {
      return c.json({ error: t(locale, "calls.not_in_progress") }, 400)
    }

    const token = await createAccessToken({
      identity: `${MONITOR_IDENTITY_PREFIX}${crypto.randomUUID()}`,
      name: "Monitor",
      grant: {
        room: call.livekitRoomName,
        roomJoin: true,
        canSubscribe: true,
        canPublish: false,
        canPublishData: false,
      },
    })

    return c.json(token satisfies JoinCallResponse, 201)
  } catch (error) {
    logger.error({ err: error }, "Failed to join call")
    return c.json({ error: t(locale, "calls.join_failed") }, 500)
  }
})

callRoutes.post("/:callId/end", requireOrganization, async (c) => {
  const locale = c.get("locale")
  const organizationId = c.get("organizationId")
  const callId = c.req.param("callId")

  try {
    const call = await db.query.callsTable.findFirst({
      where: {
        id: callId,
        organizationId,
      },
      columns: {
        status: true,
        livekitRoomName: true,
      },
    })

    if (!call) {
      return c.json({ error: t(locale, "calls.not_found") }, 404)
    }

    if (call.status !== "in_progress") {
      return c.json({ error: t(locale, "calls.not_in_progress") }, 400)
    }

    await removeCallParticipants(call.livekitRoomName)

    return c.json({ ok: true } satisfies EndCallResponse)
  } catch (error) {
    logger.error({ err: error }, "Failed to end call")
    return c.json({ error: t(locale, "calls.end_failed") }, 500)
  }
})

callRoutes.get("/:callId", requireOrganization, async (c) => {
  const locale = c.get("locale")
  const organizationId = c.get("organizationId")
  const callId = c.req.param("callId")

  try {
    const call = await db.query.callsTable.findFirst({
      where: {
        id: callId,
        organizationId,
      },
      with: {
        agent: {
          columns: {
            name: true,
          },
        },
        agentVersion: {
          columns: {
            number: true,
          },
        },
        extractionResults: {
          columns: { callId: false, latest: false },
          orderBy: { createdAt: "desc", name: "asc" },
        },
      },
    })

    if (!call) {
      return c.json({ error: t(locale, "calls.not_found") }, 404)
    }

    return c.json(call satisfies CallDetailResponse)
  } catch (error) {
    logger.error({ err: error }, "Failed to fetch call")
    return c.json({ error: t(locale, "calls.load_failed") }, 500)
  }
})

callRoutes.get(
  "/",
  requireOrganization,
  validator("query", callListQuerySchema),
  async (c) => {
    const organizationId = c.get("organizationId")
    const locale = c.get("locale")
    const query = c.req.valid("query")

    try {
      const where: NonNullable<
        Parameters<typeof db.query.callsTable.findMany>[0]
      >["where"] = {
        organizationId,
      }

      if (query.channel) {
        where.channel = query.channel
      }

      if (query.direction) {
        where.direction = query.direction
      }

      if (query.status) {
        where.status = query.status
      }

      const startedAt: { gte?: Date; lte?: Date } = {}
      if (query.startedAtFrom) {
        startedAt.gte = new Date(query.startedAtFrom)
      }
      if (query.startedAtTo) {
        startedAt.lte = new Date(query.startedAtTo)
      }
      if (startedAt.gte || startedAt.lte) {
        where.startedAt = startedAt
      }

      if (query.agentIds) {
        const agentIds = Array.isArray(query.agentIds)
          ? query.agentIds
          : query.agentIds.split(",")
        where.agentId = { in: agentIds }
      }

      if (query.fromNumbers) {
        const fromNumbers = Array.isArray(query.fromNumbers)
          ? query.fromNumbers
          : query.fromNumbers.split(",")
        where.fromNumber = { in: fromNumbers }
      }

      if (query.toNumbers) {
        const toNumbers = Array.isArray(query.toNumbers)
          ? query.toNumbers
          : query.toNumbers.split(",")
        where.toNumber = { in: toNumbers }
      }

      if (query.batchId) {
        where.batchCallId = query.batchId
      }

      if (query.cost !== undefined) {
        const cost = query.cost.toFixed(6)

        if (query.costOp === "between" && query.costMax !== undefined) {
          where.totalCost = {
            gte: Math.min(query.cost, query.costMax).toFixed(6),
            lte: Math.max(query.cost, query.costMax).toFixed(6),
          }
        } else if (query.costOp === "lte") {
          where.totalCost = { lte: cost }
        } else if (query.costOp === "eq") {
          where.totalCost = { eq: cost }
        } else {
          where.totalCost = { gte: cost }
        }
      }

      if (query.duration !== undefined) {
        const durationMs = Math.round(query.duration * 1000)

        if (query.durationOp === "between" && query.durationMax !== undefined) {
          const maxDurationMs = Math.round(query.durationMax * 1000)
          where.durationMs = {
            gte: Math.min(durationMs, maxDurationMs),
            lte: Math.max(durationMs, maxDurationMs),
          }
        } else if (query.durationOp === "lte") {
          where.durationMs = { lte: durationMs }
        } else if (query.durationOp === "eq") {
          where.durationMs = { eq: durationMs }
        } else {
          where.durationMs = { gte: durationMs }
        }
      }

      const [{ total }] = await db
        .select({ total: count() })
        .from(callsTable)
        .where(relationsFilterToSQL(callsTable, where as AnyRelationsFilter))

      const items = await db.query.callsTable.findMany({
        where,
        columns: {
          transcript: false,
        },
        with: {
          agent: {
            columns: {
              name: true,
            },
          },
          agentVersion: {
            columns: {
              number: true,
            },
          },
        },
        orderBy:
          query.sortBy === "duration"
            ? { durationMs: query.sortDir }
            : query.sortBy === "cost"
              ? { totalCost: query.sortDir }
              : { startedAt: query.sortDir },
        limit: query.pageSize,
        offset: (query.page - 1) * query.pageSize,
      })

      return c.json({
        items,
        total,
        page: query.page,
        pageSize: query.pageSize,
      } satisfies CallListResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to load calls")
      return c.json({ error: t(locale, "calls.list_failed") }, 500)
    }
  }
)

callRoutes.post(
  "/outbound",
  requireOrganization,
  requirePermission({ calls: ["create"] }),
  validator("json", triggerOutboundCallRequestSchema),
  async (c) => {
    const locale = c.get("locale")
    const organizationId = c.get("organizationId")
    const payload = c.req.valid("json")

    try {
      const phoneNumber = await db.query.phoneNumbersTable.findFirst({
        where: {
          id: payload.phoneNumberId,
          organizationId,
        },
        columns: {
          number: true,
          sipAddress: true,
          sipUsername: true,
          sipPassword: true,
        },
      })

      if (!phoneNumber) {
        return c.json({ error: t(locale, "calls.phone_number_not_found") }, 404)
      }

      if (!phoneNumber.sipAddress) {
        return c.json(
          { error: t(locale, "calls.phone_number_without_sip") },
          400
        )
      }

      const agent = await db.query.agentsTable.findFirst({
        where: {
          id: payload.agentId,
          organizationId,
        },
        columns: {
          id: true,
        },
      })

      if (!agent) {
        return c.json({ error: t(locale, "calls.agent_not_found") }, 404)
      }

      if (env.IS_CLOUD && !(await organizationHasCredits(organizationId))) {
        return c.json({ error: t(locale, "calls.insufficient_credits") }, 402)
      }

      if (payload.agentVersionId) {
        const version = await db.query.agentVersionsTable.findFirst({
          where: {
            id: payload.agentVersionId,
            agentId: payload.agentId,
          },
          columns: {
            id: true,
          },
        })

        if (!version) {
          return c.json(
            { error: t(locale, "calls.agent_version_not_found") },
            404
          )
        }
      }

      await placeOutboundCall({
        agentId: payload.agentId,
        agentVersionId: payload.agentVersionId ?? null,
        toNumber: payload.toNumber,
        fromNumber: phoneNumber.number,
        sipAddress: phoneNumber.sipAddress,
        sipUsername: phoneNumber.sipUsername,
        sipPassword: decrypt(phoneNumber.sipPassword),
        variables: payload.variables ?? {},
        batchCallId: null,
      })

      return c.json({ ok: true } satisfies TriggerOutboundCallResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to start outbound call")
      return c.json({ error: t(locale, "calls.start_outbound_failed") }, 500)
    }
  }
)
