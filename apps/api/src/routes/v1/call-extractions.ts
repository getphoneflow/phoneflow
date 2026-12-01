import { and, eq } from "drizzle-orm"
import { Hono } from "hono"
import { describeRoute, resolver, validator } from "hono-openapi"
import { z } from "zod"

import { db } from "@workspace/db/client"
import {
  callExtractionAgentsTable,
  callExtractionsTable,
} from "@workspace/db/schema/call-extractions"
import {
  CALL_EXTRACTION_MODEL_IDS,
  DEFAULT_CALL_EXTRACTION_MODEL,
} from "@workspace/shared/call-extraction/constants"
import { requireApiKey } from "@/lib/auth/api-key"

const callExtractionIdParamsSchema = z.object({
  id: z.uuid().meta({
    description: "Call extraction ID",
    example: "5b1e9d3f-7a2c-4f8e-a6d0-9c3b7e1f5a28",
  }),
})

const nameSchema = z.string().trim().min(1).max(255).meta({
  description: "Name of the extracted field",
  example: "Booked",
})

const descriptionSchema = z.string().trim().min(1).max(4000).meta({
  description: "Instructions for the model on what to extract",
  example: "Whether the caller booked a table during the call",
})

const modelSchema = z.enum(CALL_EXTRACTION_MODEL_IDS).meta({
  description: "Model that reads the transcript",
  example: DEFAULT_CALL_EXTRACTION_MODEL,
})

const valueSchema = z
  .discriminatedUnion("type", [
    z.object({ type: z.literal("boolean") }).strict(),
    z
      .object({
        type: z.literal("string"),
        choices: z
          .array(z.string().trim().min(1).max(200))
          .max(50)
          .meta({
            description: "Allowed values. Empty for free text.",
            example: ["breakfast", "lunch", "dinner"],
          }),
      })
      .strict(),
    z
      .object({
        type: z.literal("number"),
        minimum: z.number().optional().meta({ example: 1 }),
        maximum: z.number().optional().meta({ example: 12 }),
      })
      .strict(),
  ])
  .superRefine((schema, ctx) => {
    if (
      schema.type === "string" &&
      new Set(schema.choices).size < schema.choices.length
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Choices must be unique",
        path: ["choices"],
      })
    }
    if (
      schema.type === "number" &&
      schema.minimum !== undefined &&
      schema.maximum !== undefined &&
      schema.minimum > schema.maximum
    ) {
      ctx.addIssue({
        code: "custom",
        message: "maximum must be greater than or equal to minimum",
        path: ["maximum"],
      })
    }
  })
  .meta({ description: "Type of the value to extract" })

const agentIdsSchema = z
  .array(z.uuid())
  .max(100)
  .meta({
    description: "IDs of the agents whose completed calls run this extraction",
    example: ["0b9d4f3e-5c1a-4f7e-9a63-2f8f1d6c7b21"],
  })

const callExtractionRequestSchema = z
  .object({
    name: nameSchema,
    description: descriptionSchema,
    model: modelSchema.default(DEFAULT_CALL_EXTRACTION_MODEL),
    schema: valueSchema,
    agentIds: agentIdsSchema,
  })
  .strict()

const callExtractionSchema = z
  .object({
    id: callExtractionIdParamsSchema.shape.id,
    name: nameSchema,
    description: descriptionSchema,
    model: modelSchema,
    schema: valueSchema,
    agents: z
      .array(
        z.object({
          agentId: z
            .uuid()
            .meta({ example: "0b9d4f3e-5c1a-4f7e-9a63-2f8f1d6c7b21" }),
        })
      )
      .meta({
        description: "Agents whose completed calls run this extraction",
      }),
    createdAt: z.iso.datetime().meta({
      description: "When the call extraction was created",
      example: "2026-11-02T09:30:00.000Z",
    }),
    updatedAt: z.iso.datetime().meta({
      description: "When the call extraction was last updated",
      example: "2026-11-20T16:45:12.000Z",
    }),
  })
  .meta({ id: "CallExtraction" })

const callExtractionNotFoundResponse = {
  description: "No call extraction with this ID in the organization",
  content: {
    "application/json": {
      schema: resolver(
        z.object({ error: z.literal("Call extraction not found") })
      ),
    },
  },
}

export const callExtractionRoutes = new Hono()

callExtractionRoutes.get(
  "/",
  describeRoute({
    operationId: "listCallExtractions",
    summary: "List call extractions",
    description:
      "Returns all call extractions in the organization sorted by creation date.",
    tags: ["Call extractions"],
    responses: {
      200: {
        description: "Call extractions",
        content: {
          "application/json": {
            schema: resolver(z.array(callExtractionSchema)),
          },
        },
      },
    },
  }),
  requireApiKey({ callExtraction: ["read"] }),
  async (c) => {
    const extractions = await db.query.callExtractionsTable.findMany({
      where: { organizationId: c.get("organizationId") },
      columns: { organizationId: false },
      with: { agents: { columns: { agentId: true } } },
      orderBy: { createdAt: "desc" },
    })

    return c.json(extractions, 200)
  }
)

callExtractionRoutes.post(
  "/",
  describeRoute({
    operationId: "createCallExtraction",
    summary: "Create a call extraction",
    description:
      "Creates a call extraction that runs on the completed calls of the given agents.",
    tags: ["Call extractions"],
    responses: {
      201: {
        description: "Created call extraction",
        content: {
          "application/json": { schema: resolver(callExtractionSchema) },
        },
      },
      404: {
        description: "One of `agentIds` is not an agent of the organization",
        content: {
          "application/json": {
            schema: resolver(z.object({ error: z.literal("Agent not found") })),
          },
        },
      },
    },
  }),
  requireApiKey({ callExtraction: ["create"] }),
  validator("json", callExtractionRequestSchema),
  async (c) => {
    const organizationId = c.get("organizationId")
    const payload = c.req.valid("json")

    const extraction = await db.transaction(async (tx) => {
      const agents =
        payload.agentIds.length > 0
          ? await tx.query.agentsTable.findMany({
              where: { id: { in: payload.agentIds }, organizationId },
              columns: { id: true },
            })
          : []
      if (agents.length < new Set(payload.agentIds).size) {
        return null
      }

      const id = crypto.randomUUID()
      await tx.insert(callExtractionsTable).values({
        id,
        organizationId,
        name: payload.name,
        description: payload.description,
        model: payload.model,
        schema: payload.schema,
      })

      if (agents.length > 0) {
        await tx.insert(callExtractionAgentsTable).values(
          agents.map((agent) => ({
            callExtractionId: id,
            agentId: agent.id,
          }))
        )
      }

      return tx.query.callExtractionsTable.findFirst({
        where: { id },
        columns: { organizationId: false },
        with: { agents: { columns: { agentId: true } } },
      })
    })

    if (!extraction) {
      return c.json({ error: "Agent not found" }, 404)
    }

    return c.json(extraction, 201)
  }
)

callExtractionRoutes.get(
  "/:id",
  describeRoute({
    operationId: "getCallExtraction",
    summary: "Get a call extraction",
    description: "Returns the call extraction.",
    tags: ["Call extractions"],
    responses: {
      200: {
        description: "Call extraction",
        content: {
          "application/json": { schema: resolver(callExtractionSchema) },
        },
      },
      404: callExtractionNotFoundResponse,
    },
  }),
  requireApiKey({ callExtraction: ["read"] }),
  validator("param", callExtractionIdParamsSchema),
  async (c) => {
    const extraction = await db.query.callExtractionsTable.findFirst({
      where: {
        id: c.req.valid("param").id,
        organizationId: c.get("organizationId"),
      },
      columns: { organizationId: false },
      with: { agents: { columns: { agentId: true } } },
    })

    if (!extraction) {
      return c.json({ error: "Call extraction not found" }, 404)
    }

    return c.json(extraction, 200)
  }
)

callExtractionRoutes.put(
  "/:id",
  describeRoute({
    operationId: "updateCallExtraction",
    summary: "Replace a call extraction",
    description:
      "Replaces every field of the call extraction, including its agents.",
    tags: ["Call extractions"],
    responses: {
      200: {
        description: "Updated call extraction",
        content: {
          "application/json": { schema: resolver(callExtractionSchema) },
        },
      },
      404: {
        description:
          "No call extraction with this ID, or one of `agentIds` is not an agent of the organization",
        content: {
          "application/json": {
            schema: resolver(
              z.object({
                error: z.enum(["Call extraction not found", "Agent not found"]),
              })
            ),
          },
        },
      },
    },
  }),
  requireApiKey({ callExtraction: ["update"] }),
  validator("param", callExtractionIdParamsSchema),
  validator("json", callExtractionRequestSchema),
  async (c) => {
    const organizationId = c.get("organizationId")
    const { id } = c.req.valid("param")
    const payload = c.req.valid("json")

    const result = await db.transaction(async (tx) => {
      const agents =
        payload.agentIds.length > 0
          ? await tx.query.agentsTable.findMany({
              where: { id: { in: payload.agentIds }, organizationId },
              columns: { id: true },
            })
          : []
      if (agents.length < new Set(payload.agentIds).size) {
        return { error: "Agent not found" }
      }

      const [updated] = await tx
        .update(callExtractionsTable)
        .set({
          name: payload.name,
          description: payload.description,
          model: payload.model,
          schema: payload.schema,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(callExtractionsTable.id, id),
            eq(callExtractionsTable.organizationId, organizationId)
          )
        )
        .returning({ id: callExtractionsTable.id })

      if (!updated) {
        return { error: "Call extraction not found" }
      }

      await tx
        .delete(callExtractionAgentsTable)
        .where(eq(callExtractionAgentsTable.callExtractionId, id))

      if (agents.length > 0) {
        await tx.insert(callExtractionAgentsTable).values(
          agents.map((agent) => ({
            callExtractionId: id,
            agentId: agent.id,
          }))
        )
      }

      return {
        extraction: await tx.query.callExtractionsTable.findFirst({
          where: { id },
          columns: { organizationId: false },
          with: { agents: { columns: { agentId: true } } },
        }),
      }
    })

    if ("error" in result) {
      return c.json({ error: result.error }, 404)
    }

    return c.json(result.extraction, 200)
  }
)

callExtractionRoutes.delete(
  "/:id",
  describeRoute({
    operationId: "deleteCallExtraction",
    summary: "Delete a call extraction",
    description: "Deletes the call extraction.",
    tags: ["Call extractions"],
    responses: {
      200: {
        description: "Deleted call extraction",
        content: {
          "application/json": {
            schema: resolver(
              z.object({ id: callExtractionIdParamsSchema.shape.id })
            ),
          },
        },
      },
      404: callExtractionNotFoundResponse,
    },
  }),
  requireApiKey({ callExtraction: ["delete"] }),
  validator("param", callExtractionIdParamsSchema),
  async (c) => {
    const [extraction] = await db
      .delete(callExtractionsTable)
      .where(
        and(
          eq(callExtractionsTable.id, c.req.valid("param").id),
          eq(callExtractionsTable.organizationId, c.get("organizationId"))
        )
      )
      .returning({ id: callExtractionsTable.id })

    if (!extraction) {
      return c.json({ error: "Call extraction not found" }, 404)
    }

    return c.json(extraction, 200)
  }
)
