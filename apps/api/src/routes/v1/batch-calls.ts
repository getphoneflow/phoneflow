import { Hono } from "hono"
import { describeRoute, resolver, validator } from "hono-openapi"
import { z } from "zod"

import { db } from "@workspace/db/client"
import {
  batchCallRecipientsTable,
  batchCallsTable,
} from "@workspace/db/schema/batch-calls"
import type { ProcessBatchCallPayload } from "@workspace/shared/jobs/batch-calls/types"
import { requireApiKey } from "@/lib/auth/api-key"
import { organizationHasCredits } from "@/lib/credits"
import { env } from "@/lib/env"
import { batchCallsQueue } from "@/lib/queues"

const batchCallIdParamsSchema = z.object({
  id: z.uuid().meta({
    description: "Batch call ID",
    example: "8e4c2a6f-1b3d-4f9a-b5e7-0d2c8a4f6b13",
  }),
})

const batchCallSchema = z
  .object({
    id: batchCallIdParamsSchema.shape.id,
    name: z.string().trim().min(1).max(255).meta({
      description: "Name of the batch call",
      example: "December reminders",
    }),
    phoneNumberId: z.uuid().meta({
      description: "ID of the phone number the calls are placed from",
      example: "2d7f9b3c-6a1e-4c8d-9f2b-5e0a7c3d1b46",
    }),
    agentId: z.uuid().meta({
      description: "ID of the agent that talks on the calls",
      example: "0b9d4f3e-5c1a-4f7e-9a63-2f8f1d6c7b21",
    }),
    agentVersionId: z.uuid().nullable().meta({
      description:
        "ID of the published agent version that runs. Null to run the agent's draft config.",
      example: "6c2a8e14-93b7-4d0f-a5e2-0c7f4b9d1e38",
    }),
    status: z.enum(["scheduled", "triggered"]).meta({
      description: "`triggered` once the calls started being placed",
      example: "triggered",
    }),
    scheduledAt: z.iso.datetime().nullable().meta({
      description: "When the calls are placed. Null to place them right away.",
      example: "2027-01-15T15:00:00.000Z",
    }),
    totalCount: z.int().meta({
      description: "Number of recipients",
      example: 250,
    }),
    createdAt: z.iso.datetime().meta({
      description: "When the batch call was created",
      example: "2026-11-28T10:12:00.000Z",
    }),
    updatedAt: z.iso.datetime().meta({
      description: "When the batch call was last updated",
      example: "2026-12-01T15:00:02.000Z",
    }),
  })
  .meta({ id: "BatchCall" })

export const batchCallRoutes = new Hono()

batchCallRoutes.get(
  "/",
  describeRoute({
    operationId: "listBatchCalls",
    summary: "List batch calls",
    description:
      "Returns all batch calls in the organization sorted by last updated.",
    tags: ["Batch calls"],
    responses: {
      200: {
        description: "Batch calls",
        content: {
          "application/json": { schema: resolver(z.array(batchCallSchema)) },
        },
      },
    },
  }),
  requireApiKey({ calls: ["read"] }),
  async (c) => {
    const batchCalls = await db.query.batchCallsTable.findMany({
      where: { organizationId: c.get("organizationId") },
      columns: { organizationId: false },
      orderBy: { updatedAt: "desc" },
    })

    return c.json(batchCalls, 200)
  }
)

batchCallRoutes.post(
  "/",
  describeRoute({
    operationId: "createBatchCall",
    summary: "Create a batch call",
    description:
      "Creates a batch call that calls every recipient right away or at `scheduledAt`.",
    tags: ["Batch calls"],
    responses: {
      201: {
        description: "Created batch call",
        content: { "application/json": { schema: resolver(batchCallSchema) } },
      },
      422: {
        description:
          "The phone number has no SIP trunk to place calls, or `scheduledAt` is in the past",
        content: {
          "application/json": {
            schema: resolver(
              z.object({
                error: z.enum([
                  "Phone number has no SIP connection",
                  "Scheduled time must be in the future",
                ]),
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
        name: batchCallSchema.shape.name,
        phoneNumberId: batchCallSchema.shape.phoneNumberId,
        agentId: batchCallSchema.shape.agentId,
        agentVersionId: batchCallSchema.shape.agentVersionId.optional(),
        scheduledAt: batchCallSchema.shape.scheduledAt.optional(),
        recipients: z
          .array(
            z
              .object({
                toNumber: z.e164().meta({
                  description: "Number to call, in E.164",
                  example: "+14155550188",
                }),
                variables: z
                  .record(z.string(), z.string())
                  .optional()
                  .meta({
                    description: "Values for the agent's dynamic variables",
                    example: { first_name: "Ada" },
                  }),
              })
              .strict()
          )
          .min(1)
          .max(500)
          .meta({ description: "People to call, up to 500" }),
      })
      .strict()
  ),
  async (c) => {
    const organizationId = c.get("organizationId")
    const payload = c.req.valid("json")

    const phoneNumber = await db.query.phoneNumbersTable.findFirst({
      where: { id: payload.phoneNumberId, organizationId },
      columns: { sipAddress: true, sipUsername: true, sipPassword: true },
    })

    if (!phoneNumber) {
      return c.json({ error: "Phone number not found" }, 404)
    }

    if (
      !phoneNumber.sipAddress ||
      !phoneNumber.sipUsername ||
      !phoneNumber.sipPassword
    ) {
      return c.json({ error: "Phone number has no SIP connection" }, 422)
    }

    const agent = await db.query.agentsTable.findFirst({
      where: { id: payload.agentId, organizationId },
      columns: { id: true },
    })

    if (!agent) {
      return c.json({ error: "Agent not found" }, 404)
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

    if (env.IS_CLOUD && !(await organizationHasCredits(organizationId))) {
      return c.json({ error: "Insufficient credits" }, 402)
    }

    const scheduledAt = payload.scheduledAt
      ? new Date(payload.scheduledAt)
      : null

    if (scheduledAt && scheduledAt.getTime() <= Date.now()) {
      return c.json({ error: "Scheduled time must be in the future" }, 422)
    }

    const batchCall = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(batchCallsTable)
        .values({
          id: crypto.randomUUID(),
          organizationId,
          name: payload.name,
          phoneNumberId: payload.phoneNumberId,
          agentId: payload.agentId,
          agentVersionId: payload.agentVersionId ?? null,
          status: scheduledAt ? "scheduled" : "triggered",
          scheduledAt,
          totalCount: payload.recipients.length,
        })
        .returning({
          id: batchCallsTable.id,
          name: batchCallsTable.name,
          phoneNumberId: batchCallsTable.phoneNumberId,
          agentId: batchCallsTable.agentId,
          agentVersionId: batchCallsTable.agentVersionId,
          status: batchCallsTable.status,
          scheduledAt: batchCallsTable.scheduledAt,
          totalCount: batchCallsTable.totalCount,
          createdAt: batchCallsTable.createdAt,
          updatedAt: batchCallsTable.updatedAt,
        })

      await tx.insert(batchCallRecipientsTable).values(
        payload.recipients.map((recipient) => ({
          id: crypto.randomUUID(),
          batchCallId: created.id,
          toNumber: recipient.toNumber,
          variables: recipient.variables ?? {},
        }))
      )

      return created
    })

    await batchCallsQueue.add(
      "process-batch-call",
      { batchCallId: batchCall.id } satisfies ProcessBatchCallPayload,
      scheduledAt ? { delay: scheduledAt.getTime() - Date.now() } : undefined
    )

    return c.json(batchCall, 201)
  }
)

batchCallRoutes.get(
  "/:id",
  describeRoute({
    operationId: "getBatchCall",
    summary: "Get a batch call",
    description: "Returns the batch call.",
    tags: ["Batch calls"],
    responses: {
      200: {
        description: "Batch call",
        content: { "application/json": { schema: resolver(batchCallSchema) } },
      },
      404: {
        description: "No batch call with this ID in the organization",
        content: {
          "application/json": {
            schema: resolver(
              z.object({ error: z.literal("Batch call not found") })
            ),
          },
        },
      },
    },
  }),
  requireApiKey({ calls: ["read"] }),
  validator("param", batchCallIdParamsSchema),
  async (c) => {
    const batchCall = await db.query.batchCallsTable.findFirst({
      where: {
        id: c.req.valid("param").id,
        organizationId: c.get("organizationId"),
      },
      columns: { organizationId: false },
    })

    if (!batchCall) {
      return c.json({ error: "Batch call not found" }, 404)
    }

    return c.json(batchCall, 200)
  }
)
