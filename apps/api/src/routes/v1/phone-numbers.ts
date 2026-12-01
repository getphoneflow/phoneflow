import { and, eq } from "drizzle-orm"
import { Hono } from "hono"
import { describeRoute, resolver, validator } from "hono-openapi"
import { z } from "zod"

import { db } from "@workspace/db/client"
import { phoneNumbersTable } from "@workspace/db/schema/phone-numbers"
import { requireApiKey } from "@/lib/auth/api-key"
import { deprovisionInbound, provisionInbound } from "@/lib/livekit"
import { logger } from "@/lib/logger"

const phoneNumberIdParamsSchema = z.object({
  id: z.uuid().meta({
    description: "Phone number ID",
    example: "2d7f9b3c-6a1e-4c8d-9f2b-5e0a7c3d1b46",
  }),
})

const numberSchema = z.e164().meta({
  description: "Phone number in E.164, unique across Phoneflow",
  example: "+14155550123",
})

const sipAddressSchema = z.string().trim().min(1).nullable().meta({
  description:
    "Address of your SIP trunk, used to place outbound calls. Null if the number only receives calls.",
  example: "sip.telnyx.com",
})

const sipUsernameSchema = z.string().trim().min(1).nullable().meta({
  description:
    "Username of your SIP trunk. Inbound calls only reach the agent when the trunk has credentials.",
  example: "phoneflow-trunk",
})

const sipPasswordSchema = z.string().trim().min(1).nullable().meta({
  description:
    "Password of your SIP trunk. Write-only: it is never returned. Required when `sipUsername` is set.",
  example: "s3cret-trunk-password",
})

const agentIdSchema = z.uuid().nullable().meta({
  description:
    "ID of the agent that answers inbound calls to this number. Null to stop answering.",
  example: "0b9d4f3e-5c1a-4f7e-9a63-2f8f1d6c7b21",
})

const agentVersionIdSchema = z.uuid().nullable().meta({
  description:
    "ID of a published version of `agentId` to answer with. Null to always answer with the agent's latest draft config.",
  example: "6c2a8e14-93b7-4d0f-a5e2-0c7f4b9d1e38",
})

const phoneNumberSchema = z
  .object({
    id: phoneNumberIdParamsSchema.shape.id,
    number: numberSchema,
    sipAddress: sipAddressSchema,
    sipUsername: sipUsernameSchema,
    agentId: agentIdSchema,
    agentVersionId: agentVersionIdSchema,
    createdAt: z.iso.datetime().meta({
      description: "When the phone number was added",
      example: "2026-11-02T09:30:00.000Z",
    }),
    updatedAt: z.iso.datetime().meta({
      description: "When the phone number was last updated",
      example: "2026-11-20T16:45:12.000Z",
    }),
  })
  .meta({ id: "PhoneNumber" })

const phoneNumberNotFoundResponse = {
  description: "No phone number with this ID in the organization",
  content: {
    "application/json": {
      schema: resolver(
        z.object({ error: z.literal("Phone number not found") })
      ),
    },
  },
}

const agentNotFoundResponse = {
  description:
    "`agentId` is not an agent of the organization, or `agentVersionId` is not a version of it",
  content: {
    "application/json": {
      schema: resolver(
        z.object({
          error: z.enum(["Agent not found", "Agent version not found"]),
        })
      ),
    },
  },
}

const provisionFailedResponse = {
  description: "The SIP trunk could not be set up to receive calls",
  content: {
    "application/json": {
      schema: resolver(
        z.object({ error: z.literal("Failed to set up inbound calls") })
      ),
    },
  },
}

export const phoneNumberRoutes = new Hono()

phoneNumberRoutes.get(
  "/",
  describeRoute({
    operationId: "listPhoneNumbers",
    summary: "List phone numbers",
    description:
      "Returns all phone numbers in the organization sorted by creation date.",
    tags: ["Phone numbers"],
    responses: {
      200: {
        description: "Phone numbers",
        content: {
          "application/json": { schema: resolver(z.array(phoneNumberSchema)) },
        },
      },
    },
  }),
  requireApiKey({ phoneNumber: ["read"] }),
  async (c) => {
    const phoneNumbers = await db.query.phoneNumbersTable.findMany({
      where: { organizationId: c.get("organizationId") },
      columns: { organizationId: false, sipPassword: false },
      orderBy: { createdAt: "desc" },
    })

    return c.json(phoneNumbers, 200)
  }
)

phoneNumberRoutes.post(
  "/",
  describeRoute({
    operationId: "createPhoneNumber",
    summary: "Add a phone number",
    description:
      "Adds a phone number from your SIP provider. The agent in `agentId` answers its inbound calls.",
    tags: ["Phone numbers"],
    responses: {
      201: {
        description: "Added phone number",
        content: {
          "application/json": { schema: resolver(phoneNumberSchema) },
        },
      },
      404: agentNotFoundResponse,
      409: {
        description:
          "The number was already added, here or in another organization",
        content: {
          "application/json": {
            schema: resolver(
              z.object({ error: z.literal("Phone number already exists") })
            ),
          },
        },
      },
      502: provisionFailedResponse,
    },
  }),
  requireApiKey({ phoneNumber: ["create"] }),
  validator(
    "json",
    z
      .object({
        number: numberSchema,
        sipAddress: sipAddressSchema.optional(),
        sipUsername: sipUsernameSchema.optional(),
        sipPassword: sipPasswordSchema.optional(),
        agentId: agentIdSchema.optional(),
        agentVersionId: agentVersionIdSchema.optional(),
      })
      .strict()
      .refine((payload) => !payload.agentVersionId || payload.agentId, {
        message: "agentId is required with agentVersionId",
        path: ["agentId"],
      })
      .refine((payload) => !payload.sipUsername || payload.sipPassword, {
        message: "sipPassword is required with sipUsername",
        path: ["sipPassword"],
      })
  ),
  async (c) => {
    const organizationId = c.get("organizationId")
    const payload = c.req.valid("json")

    if (payload.agentId) {
      const agent = await db.query.agentsTable.findFirst({
        where: { id: payload.agentId, organizationId },
        columns: { id: true },
      })
      if (!agent) {
        return c.json({ error: "Agent not found" }, 404)
      }
    }

    if (payload.agentId && payload.agentVersionId) {
      const version = await db.query.agentVersionsTable.findFirst({
        where: { id: payload.agentVersionId, agentId: payload.agentId },
        columns: { id: true },
      })
      if (!version) {
        return c.json({ error: "Agent version not found" }, 404)
      }
    }

    const [phoneNumber] = await db
      .insert(phoneNumbersTable)
      .values({
        id: crypto.randomUUID(),
        organizationId,
        number: payload.number,
        sipAddress: payload.sipAddress ?? null,
        sipUsername: payload.sipUsername ?? null,
        sipPassword: payload.sipPassword ?? null,
        agentId: payload.agentId ?? null,
        agentVersionId: payload.agentVersionId ?? null,
      })
      .onConflictDoNothing({ target: phoneNumbersTable.number })
      .returning({
        id: phoneNumbersTable.id,
        number: phoneNumbersTable.number,
        sipAddress: phoneNumbersTable.sipAddress,
        sipUsername: phoneNumbersTable.sipUsername,
        agentId: phoneNumbersTable.agentId,
        agentVersionId: phoneNumbersTable.agentVersionId,
        createdAt: phoneNumbersTable.createdAt,
        updatedAt: phoneNumbersTable.updatedAt,
      })

    if (!phoneNumber) {
      return c.json({ error: "Phone number already exists" }, 409)
    }

    try {
      await provisionInbound({
        number: payload.number,
        sipUsername: payload.sipUsername ?? null,
        sipPassword: payload.sipPassword ?? null,
      })
    } catch (error) {
      logger.error({ err: error }, "Failed to provision phone number")
      await db
        .delete(phoneNumbersTable)
        .where(eq(phoneNumbersTable.id, phoneNumber.id))
      return c.json({ error: "Failed to set up inbound calls" }, 502)
    }

    return c.json(phoneNumber, 201)
  }
)

phoneNumberRoutes.get(
  "/:id",
  describeRoute({
    operationId: "getPhoneNumber",
    summary: "Get a phone number",
    description: "Returns the phone number.",
    tags: ["Phone numbers"],
    responses: {
      200: {
        description: "Phone number",
        content: {
          "application/json": { schema: resolver(phoneNumberSchema) },
        },
      },
      404: phoneNumberNotFoundResponse,
    },
  }),
  requireApiKey({ phoneNumber: ["read"] }),
  validator("param", phoneNumberIdParamsSchema),
  async (c) => {
    const phoneNumber = await db.query.phoneNumbersTable.findFirst({
      where: {
        id: c.req.valid("param").id,
        organizationId: c.get("organizationId"),
      },
      columns: { organizationId: false, sipPassword: false },
    })

    if (!phoneNumber) {
      return c.json({ error: "Phone number not found" }, 404)
    }

    return c.json(phoneNumber, 200)
  }
)

phoneNumberRoutes.patch(
  "/:id",
  describeRoute({
    operationId: "updatePhoneNumber",
    summary: "Update a phone number",
    description:
      "Updates the phone number. Set `agentId` to the agent that answers its inbound calls, or to null to stop answering.",
    tags: ["Phone numbers"],
    responses: {
      200: {
        description: "Updated phone number",
        content: {
          "application/json": { schema: resolver(phoneNumberSchema) },
        },
      },
      404: {
        description:
          "No phone number with this ID, `agentId` is not an agent of the organization, or `agentVersionId` is not a version of it",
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
      409: {
        description: "The new number was already added",
        content: {
          "application/json": {
            schema: resolver(
              z.object({ error: z.literal("Phone number already exists") })
            ),
          },
        },
      },
      502: provisionFailedResponse,
    },
  }),
  requireApiKey({ phoneNumber: ["update"] }),
  validator("param", phoneNumberIdParamsSchema),
  validator(
    "json",
    z
      .object({
        number: numberSchema.optional(),
        sipAddress: sipAddressSchema.optional(),
        sipUsername: sipUsernameSchema.optional(),
        sipPassword: sipPasswordSchema.optional(),
        agentId: agentIdSchema.optional(),
        agentVersionId: agentVersionIdSchema.optional(),
      })
      .strict()
      .refine((payload) => !payload.agentVersionId || payload.agentId, {
        message: "agentId is required with agentVersionId",
        path: ["agentId"],
      })
      .refine((payload) => !payload.sipUsername || payload.sipPassword, {
        message: "sipPassword is required with sipUsername",
        path: ["sipPassword"],
      })
  ),
  async (c) => {
    const organizationId = c.get("organizationId")
    const { id } = c.req.valid("param")
    const payload = c.req.valid("json")

    const existing = await db.query.phoneNumbersTable.findFirst({
      where: { id, organizationId },
      columns: { number: true },
    })

    if (!existing) {
      return c.json({ error: "Phone number not found" }, 404)
    }

    if (payload.agentId) {
      const agent = await db.query.agentsTable.findFirst({
        where: { id: payload.agentId, organizationId },
        columns: { id: true },
      })
      if (!agent) {
        return c.json({ error: "Agent not found" }, 404)
      }
    }

    if (payload.agentId && payload.agentVersionId) {
      const version = await db.query.agentVersionsTable.findFirst({
        where: { id: payload.agentVersionId, agentId: payload.agentId },
        columns: { id: true },
      })
      if (!version) {
        return c.json({ error: "Agent version not found" }, 404)
      }
    }

    if (payload.number && payload.number !== existing.number) {
      const taken = await db.query.phoneNumbersTable.findFirst({
        where: { number: payload.number },
        columns: { id: true },
      })
      if (taken) {
        return c.json({ error: "Phone number already exists" }, 409)
      }
    }

    const [phoneNumber] = await db
      .update(phoneNumbersTable)
      .set({
        ...payload,
        agentVersionId:
          payload.agentId !== undefined
            ? (payload.agentVersionId ?? null)
            : payload.agentVersionId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(phoneNumbersTable.id, id),
          eq(phoneNumbersTable.organizationId, organizationId)
        )
      )
      .returning({
        id: phoneNumbersTable.id,
        number: phoneNumbersTable.number,
        sipAddress: phoneNumbersTable.sipAddress,
        sipUsername: phoneNumbersTable.sipUsername,
        sipPassword: phoneNumbersTable.sipPassword,
        agentId: phoneNumbersTable.agentId,
        agentVersionId: phoneNumbersTable.agentVersionId,
        createdAt: phoneNumbersTable.createdAt,
        updatedAt: phoneNumbersTable.updatedAt,
      })

    if (
      payload.number !== undefined ||
      payload.sipUsername !== undefined ||
      payload.sipPassword !== undefined
    ) {
      await deprovisionInbound({ number: existing.number })
      try {
        await provisionInbound(phoneNumber)
      } catch (error) {
        logger.error({ err: error }, "Failed to provision phone number")
        return c.json({ error: "Failed to set up inbound calls" }, 502)
      }
    }

    const { sipPassword: _, ...publicPhoneNumber } = phoneNumber
    return c.json(publicPhoneNumber, 200)
  }
)

phoneNumberRoutes.delete(
  "/:id",
  describeRoute({
    operationId: "deletePhoneNumber",
    summary: "Delete a phone number",
    description: "Deletes the phone number and its SIP trunk.",
    tags: ["Phone numbers"],
    responses: {
      200: {
        description: "Deleted phone number",
        content: {
          "application/json": {
            schema: resolver(
              z.object({ id: phoneNumberIdParamsSchema.shape.id })
            ),
          },
        },
      },
      404: phoneNumberNotFoundResponse,
    },
  }),
  requireApiKey({ phoneNumber: ["delete"] }),
  validator("param", phoneNumberIdParamsSchema),
  async (c) => {
    const [phoneNumber] = await db
      .delete(phoneNumbersTable)
      .where(
        and(
          eq(phoneNumbersTable.id, c.req.valid("param").id),
          eq(phoneNumbersTable.organizationId, c.get("organizationId"))
        )
      )
      .returning({ id: phoneNumbersTable.id, number: phoneNumbersTable.number })

    if (!phoneNumber) {
      return c.json({ error: "Phone number not found" }, 404)
    }

    await deprovisionInbound({ number: phoneNumber.number })

    return c.json({ id: phoneNumber.id }, 200)
  }
)
