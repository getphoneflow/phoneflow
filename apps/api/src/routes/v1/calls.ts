import {
  type AnyRelationsFilter,
  count,
  relationsFilterToSQL,
} from "drizzle-orm"
import { Hono } from "hono"
import { describeRoute, resolver, validator } from "hono-openapi"
import { z } from "zod"

import { db } from "@workspace/db/client"
import { callsTable } from "@workspace/db/schema/calls"
import { callEndReasonSchema } from "@workspace/shared/api/calls/schemas"
import { requireApiKey } from "@/lib/auth/api-key"
import { organizationHasCredits } from "@/lib/credits"
import { decrypt } from "@/lib/encryption"
import { env } from "@/lib/env"
import {
  getRecording,
  placeOutboundCall,
  removeCallParticipants,
} from "@/lib/livekit"

const callIdParamsSchema = z.object({
  id: z.uuid().meta({
    description: "Call ID",
    example: "9a1c5e7b-2d4f-4b8a-8e6c-3f0d2a7b9c14",
  }),
})

const callMetadataSchema = z
  .record(z.string().max(40), z.string().max(500))
  .refine(
    (metadata) => Object.keys(metadata).length <= 50,
    "Metadata can have at most 50 keys"
  )

const createCallResponseSchema = z
  .object({
    id: callIdParamsSchema.shape.id,
  })
  .meta({ id: "CreateCallResponse" })

const channelSchema = z.enum(["phone_call", "web_call"]).meta({
  description:
    "`phone_call` over the phone network, `web_call` from a browser test",
  example: "phone_call",
})
const directionSchema = z.enum(["inbound", "outbound"]).meta({
  description: "Whether the agent received or placed the call",
  example: "outbound",
})
const statusSchema = z.enum(["in_progress", "completed", "no_answer"]).meta({
  description: "`no_answer` when an outbound call was not picked up",
  example: "completed",
})

const callFields = {
  id: callIdParamsSchema.shape.id,
  agentId: z.uuid().meta({
    description: "ID of the agent that handled the call",
    example: "0b9d4f3e-5c1a-4f7e-9a63-2f8f1d6c7b21",
  }),
  agentVersionId: z.uuid().nullable().meta({
    description:
      "ID of the published agent version that ran. Null when the call ran the draft config.",
    example: "6c2a8e14-93b7-4d0f-a5e2-0c7f4b9d1e38",
  }),
  batchCallId: z.uuid().nullable().meta({
    description: "ID of the batch call that placed it, if any",
    example: null,
  }),
  contactId: z.uuid().nullable().meta({
    description: "ID of the contact matched by the caller's phone number",
    example: "4e8b2c6a-1f3d-4a9e-b7c5-8d0f6e2a4b19",
  }),
  channel: channelSchema,
  direction: directionSchema,
  status: statusSchema,
  endReason: callEndReasonSchema.nullable().meta({
    description: "Why the call ended. Null while in progress.",
    example: "user_hangup",
  }),
  fromNumber: z.string().nullable().meta({
    description: "Caller number in E.164. Null for web calls.",
    example: "+14155550123",
  }),
  toNumber: z.string().nullable().meta({
    description: "Callee number in E.164. Null for web calls.",
    example: "+14155550188",
  }),
  startedAt: z.iso.datetime().meta({
    description: "When the call started",
    example: "2026-11-20T16:45:12.000Z",
  }),
  endedAt: z.iso.datetime().nullable().meta({
    description: "When the call ended. Null while in progress.",
    example: "2026-11-20T16:48:40.000Z",
  }),
  durationMs: z.int().nullable().meta({
    description: "Duration in milliseconds. Null while in progress.",
    example: 208000,
  }),
  sttModel: z.string().meta({
    description: "Speech-to-text model",
    example: "deepgram/nova-3",
  }),
  llmModel: z.string().meta({
    description: "Language model",
    example: "openai/gpt-5.4-mini",
  }),
  ttsModel: z.string().meta({
    description: "Text-to-speech model",
    example: "cartesia/sonic-3",
  }),
  sttCost: z.string().nullable().meta({
    description:
      "Speech-to-text cost in USD, as a decimal string. Null until the call ends.",
    example: "0.014200",
  }),
  llmCost: z.string().nullable().meta({
    description:
      "Language model cost in USD, as a decimal string. Null until the call ends.",
    example: "0.006100",
  }),
  ttsCost: z.string().nullable().meta({
    description:
      "Text-to-speech cost in USD, as a decimal string. Null until the call ends.",
    example: "0.020800",
  }),
  telephonyCost: z.string().nullable().meta({
    description:
      "Telephony cost in USD, as a decimal string. Null until the call ends.",
    example: "0.010400",
  }),
  platformCost: z.string().nullable().meta({
    description:
      "Platform fee in USD, as a decimal string. Null until the call ends.",
    example: "0.034700",
  }),
  extractionCost: z.string().nullable().meta({
    description:
      "Call extractions cost in USD, as a decimal string. Grows as extractions complete. Null until the call ends.",
    example: "0.006900",
  }),
  totalCost: z.string().nullable().meta({
    description:
      "Total cost in USD, as a decimal string. Null until the call ends.",
    example: "0.093100",
  }),
  variables: z
    .record(z.string(), z.string())
    .nullable()
    .meta({
      description: "Values of the agent's dynamic variables for this call",
      example: { first_name: "Ada" },
    }),
  metadata: z
    .record(z.string(), z.string())
    .nullable()
    .meta({
      description: "Custom key-value pairs attached when the call was placed",
      example: { lead_id: "crm_48213" },
    }),
  createdAt: z.iso.datetime().meta({
    description: "When the call record was created",
    example: "2026-11-20T16:45:12.000Z",
  }),
  updatedAt: z.iso.datetime().meta({
    description: "When the call record was last updated",
    example: "2026-11-20T16:48:41.000Z",
  }),
}

const callNotFoundResponse = {
  description: "No call with this ID in the organization",
  content: {
    "application/json": {
      schema: resolver(z.object({ error: z.literal("Call not found") })),
    },
  },
}

export const callRoutes = new Hono()

callRoutes.get(
  "/",
  describeRoute({
    operationId: "listCalls",
    summary: "List calls",
    description:
      "Returns all calls in the organization matching the filters sorted by start time, without transcripts and extraction results.",
    tags: ["Calls"],
    responses: {
      200: {
        description: "Page of calls",
        content: {
          "application/json": {
            schema: resolver(
              z.object({
                items: z.array(z.object(callFields).meta({ id: "Call" })),
                total: z.int().meta({
                  description: "Calls matching the filters",
                  example: 128,
                }),
                page: z.int().meta({ example: 1 }),
                pageSize: z.int().meta({ example: 20 }),
              })
            ),
          },
        },
      },
    },
  }),
  requireApiKey({ calls: ["read"] }),
  validator(
    "query",
    z.object({
      page: z.coerce.number().int().min(1).default(1).meta({
        description: "Page number, starting at 1",
      }),
      pageSize: z.coerce.number().int().min(1).max(100).default(20).meta({
        description: "Calls per page",
      }),
      agentId: z
        .uuid()
        .optional()
        .meta({ description: "Only this agent's calls" }),
      batchCallId: z
        .uuid()
        .optional()
        .meta({ description: "Only calls placed by this batch call" }),
      contactId: z
        .uuid()
        .optional()
        .meta({ description: "Only this contact's calls" }),
      channel: channelSchema.optional(),
      direction: directionSchema.optional(),
      status: statusSchema.optional(),
      startedAfter: z.iso.datetime().optional().meta({
        description: "Only calls started at or after this time",
        example: "2026-11-01T00:00:00.000Z",
      }),
      startedBefore: z.iso.datetime().optional().meta({
        description: "Only calls started at or before this time",
        example: "2026-12-01T00:00:00.000Z",
      }),
      sortBy: z
        .enum(["startedAt", "durationMs", "totalCost"])
        .default("startedAt"),
      sortDir: z.enum(["asc", "desc"]).default("desc"),
    })
  ),
  async (c) => {
    const query = c.req.valid("query")

    const where: NonNullable<
      Parameters<typeof db.query.callsTable.findMany>[0]
    >["where"] = {
      organizationId: c.get("organizationId"),
      agentId: query.agentId,
      batchCallId: query.batchCallId,
      contactId: query.contactId,
      channel: query.channel,
      direction: query.direction,
      status: query.status,
    }

    if (query.startedAfter || query.startedBefore) {
      where.startedAt = {
        gte: query.startedAfter ? new Date(query.startedAfter) : undefined,
        lte: query.startedBefore ? new Date(query.startedBefore) : undefined,
      }
    }

    const [{ total }] = await db
      .select({ total: count() })
      .from(callsTable)
      .where(relationsFilterToSQL(callsTable, where as AnyRelationsFilter))

    const items = await db.query.callsTable.findMany({
      where,
      columns: {
        organizationId: false,
        livekitRoomName: false,
        recordingStartedAt: false,
        transcript: false,
      },
      orderBy: { [query.sortBy]: query.sortDir },
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
    })

    return c.json(
      { items, total, page: query.page, pageSize: query.pageSize },
      200
    )
  }
)

callRoutes.post(
  "/",
  describeRoute({
    operationId: "createCall",
    summary: "Place an outbound call",
    description:
      "Places an outbound call from a phone number of the organization, talking with the agent when the callee answers.",
    tags: ["Calls"],
    responses: {
      202: {
        description: "Call placed",
        content: {
          "application/json": {
            schema: resolver(createCallResponseSchema),
          },
        },
      },
      422: {
        description: "The phone number has no SIP trunk to place calls",
        content: {
          "application/json": {
            schema: resolver(
              z.object({
                error: z.literal("Phone number has no SIP connection"),
              })
            ),
          },
        },
      },
      402: {
        description: "The organization has no credits left",
        content: {
          "application/json": {
            schema: resolver(
              z.object({ error: z.literal("Insufficient credits") })
            ),
          },
        },
      },
      404: {
        description: "Phone number, agent or agent version not found",
        content: {
          "application/json": {
            schema: resolver(
              z.object({
                error: z.enum([
                  "Phone number not found",
                  "Agent not found",
                  "Agent version not found",
                ]),
              })
            ),
          },
        },
      },
    },
  }),
  requireApiKey({ calls: ["create"] }),
  validator(
    "json",
    z
      .object({
        phoneNumberId: z.uuid().meta({
          description: "ID of the organization's phone number to call from",
          example: "2d7f9b3c-6a1e-4c8d-9f2b-5e0a7c3d1b46",
        }),
        toNumber: z.e164().meta({
          description: "Number to call, in E.164",
          example: "+14155550188",
        }),
        agentId: z.uuid().meta({
          description: "ID of the agent that talks on the call",
          example: "0b9d4f3e-5c1a-4f7e-9a63-2f8f1d6c7b21",
        }),
        agentVersionId: z.uuid().nullable().optional().meta({
          description:
            "ID of the published version to run. Defaults to the draft config.",
          example: "6c2a8e14-93b7-4d0f-a5e2-0c7f4b9d1e38",
        }),
        variables: z
          .record(z.string(), z.string())
          .optional()
          .meta({
            description: "Values for the agent's dynamic variables",
            example: { first_name: "Ada" },
          }),
        metadata: callMetadataSchema.optional().meta({
          description:
            "Custom key-value pairs stored on the call and included in webhooks. Up to 50 keys, keys up to 40 characters, values up to 500 characters.",
          example: { lead_id: "crm_48213" },
        }),
      })
      .strict()
  ),
  async (c) => {
    const organizationId = c.get("organizationId")
    const payload = c.req.valid("json")

    const phoneNumber = await db.query.phoneNumbersTable.findFirst({
      where: { id: payload.phoneNumberId, organizationId },
      columns: {
        number: true,
        sipAddress: true,
        sipUsername: true,
        sipPassword: true,
      },
    })

    if (!phoneNumber) {
      return c.json({ error: "Phone number not found" }, 404)
    }

    if (!phoneNumber.sipAddress) {
      return c.json({ error: "Phone number has no SIP connection" }, 422)
    }

    const agent = await db.query.agentsTable.findFirst({
      where: { id: payload.agentId, organizationId },
      columns: { id: true },
    })

    if (!agent) {
      return c.json({ error: "Agent not found" }, 404)
    }

    if (env.IS_CLOUD && !(await organizationHasCredits(organizationId))) {
      return c.json({ error: "Insufficient credits" }, 402)
    }

    if (payload.agentVersionId) {
      const version = await db.query.agentVersionsTable.findFirst({
        where: { id: payload.agentVersionId, agentId: payload.agentId },
        columns: { id: true },
      })

      if (!version) {
        return c.json({ error: "Agent version not found" }, 404)
      }
    }

    const { callId } = await placeOutboundCall({
      agentId: payload.agentId,
      agentVersionId: payload.agentVersionId ?? null,
      toNumber: payload.toNumber,
      fromNumber: phoneNumber.number,
      sipAddress: phoneNumber.sipAddress,
      sipUsername: phoneNumber.sipUsername,
      sipPassword: decrypt(phoneNumber.sipPassword),
      variables: payload.variables ?? {},
      metadata: payload.metadata ?? null,
      batchCallId: null,
    })

    return c.json({ id: callId }, 202)
  }
)

callRoutes.get(
  "/:id",
  describeRoute({
    operationId: "getCall",
    summary: "Get a call",
    description: "Returns the call with its transcript and extraction results.",
    tags: ["Calls"],
    responses: {
      200: {
        description: "Call",
        content: {
          "application/json": {
            schema: resolver(
              z
                .object({
                  ...callFields,
                  transcript: z
                    .array(
                      z.discriminatedUnion("type", [
                        z.object({
                          type: z.literal("message"),
                          id: z.string(),
                          role: z.enum(["user", "assistant"]).meta({
                            description: "`user` is the person on the call",
                          }),
                          content: z
                            .string()
                            .meta({ example: "Hi, I'd like to book a table" }),
                          createdAt: z.int().meta({
                            description: "Milliseconds since the call started",
                            example: 1520,
                          }),
                        }),
                        z.object({
                          type: z.literal("tool_call"),
                          id: z.string(),
                          name: z.string().meta({
                            description: "Name of the tool the agent called",
                            example: "book_table",
                          }),
                          args: z.record(z.string(), z.unknown()).meta({
                            example: { party_size: 4 },
                          }),
                          createdAt: z.int(),
                        }),
                        z.object({
                          type: z.literal("transition"),
                          id: z.string(),
                          nodeId: z.string(),
                          nodeName: z.string().meta({
                            description: "Flow node the conversation moved to",
                            example: "Confirm booking",
                          }),
                          createdAt: z.int(),
                        }),
                      ])
                    )
                    .nullable()
                    .meta({
                      description:
                        "Messages, tool calls and flow transitions in order. Null until the call ends.",
                    }),
                  extractionResults: z
                    .array(
                      z.object({
                        id: z.uuid(),
                        runId: z.uuid().meta({
                          description:
                            "Shared by the results of the same run. A rerun adds a new run.",
                        }),
                        callExtractionId: z.uuid().nullable().meta({
                          description:
                            "Call extraction ID. Null if the extraction was deleted.",
                        }),
                        name: z.string().meta({ example: "Booked" }),
                        model: z
                          .string()
                          .meta({ example: "openai/gpt-5.4-mini" }),
                        schema: z.record(z.string(), z.unknown()).meta({
                          description: "Type of the extracted value",
                          example: { type: "boolean" },
                        }),
                        status: z.enum(["pending", "completed", "failed"]),
                        value: z
                          .union([z.boolean(), z.string(), z.number()])
                          .nullable()
                          .meta({
                            description: "Null until completed",
                            example: true,
                          }),
                        cost: z.string().nullable().meta({
                          description:
                            "Cost in USD of this extraction, as a decimal string. Null until completed.",
                          example: "0.006000",
                        }),
                        createdAt: z.iso.datetime().meta({
                          description: "When the run started",
                        }),
                      })
                    )
                    .meta({
                      description:
                        "Results of the agent's call extractions over the transcript, latest run first.",
                    }),
                })
                .meta({ id: "CallDetail" })
            ),
          },
        },
      },
      404: callNotFoundResponse,
    },
  }),
  requireApiKey({ calls: ["read"] }),
  validator("param", callIdParamsSchema),
  async (c) => {
    const call = await db.query.callsTable.findFirst({
      where: {
        id: c.req.valid("param").id,
        organizationId: c.get("organizationId"),
      },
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
      return c.json({ error: "Call not found" }, 404)
    }

    return c.json(call, 200)
  }
)

callRoutes.post(
  "/:id/end",
  describeRoute({
    operationId: "endCall",
    summary: "End a call",
    description: "Ends an in-progress call.",
    tags: ["Calls"],
    responses: {
      200: {
        description: "Call ended",
        content: {
          "application/json": {
            schema: resolver(z.object({ ok: z.literal(true) })),
          },
        },
      },
      404: callNotFoundResponse,
      409: {
        description: "The call already ended",
        content: {
          "application/json": {
            schema: resolver(
              z.object({ error: z.literal("Call is not in progress") })
            ),
          },
        },
      },
    },
  }),
  requireApiKey({ calls: ["create"] }),
  validator("param", callIdParamsSchema),
  async (c) => {
    const call = await db.query.callsTable.findFirst({
      where: {
        id: c.req.valid("param").id,
        organizationId: c.get("organizationId"),
      },
      columns: { status: true, livekitRoomName: true },
    })

    if (!call) {
      return c.json({ error: "Call not found" }, 404)
    }

    if (call.status !== "in_progress") {
      return c.json({ error: "Call is not in progress" }, 409)
    }

    await removeCallParticipants(call.livekitRoomName)

    return c.json({ ok: true }, 200)
  }
)

callRoutes.get(
  "/:id/recording",
  describeRoute({
    operationId: "getCallRecording",
    summary: "Download a call recording",
    description: "Returns the MP4 audio recording of the call.",
    tags: ["Calls"],
    responses: {
      200: {
        description: "MP4 audio recording",
        content: {
          "audio/mp4": { schema: { type: "string", format: "binary" } },
        },
      },
      404: callNotFoundResponse,
    },
  }),
  requireApiKey({ calls: ["read"] }),
  validator("param", callIdParamsSchema),
  async (c) => {
    const call = await db.query.callsTable.findFirst({
      where: {
        id: c.req.valid("param").id,
        organizationId: c.get("organizationId"),
      },
      columns: { id: true },
    })

    if (!call) {
      return c.json({ error: "Call not found" }, 404)
    }

    const recording = await getRecording(call.id)

    c.header("Content-Type", "audio/mp4")
    c.header("Cache-Control", "private, max-age=604800, immutable")
    if (recording.ContentLength != null) {
      c.header("Content-Length", String(recording.ContentLength))
    }
    return c.body(recording.Body.transformToWebStream())
  }
)
