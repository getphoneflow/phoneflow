import { Hono } from "hono"
import { describeRoute, resolver } from "hono-openapi"
import { z } from "zod"

import { db } from "@workspace/db/client"
import { requireApiKey } from "@/lib/auth/api-key"

const meResponseSchema = z
  .object({
    organizationId: z.string().meta({
      description: "ID of the organization the API key belongs to",
      example: "org_01J9Z2K4M8N6P7Q3R5S1T2V4W6",
    }),
    organizationName: z.string().meta({
      description: "Name of the organization",
      example: "Acme Corp",
    }),
  })
  .meta({ id: "MeResponse" })

export const meRoutes = new Hono()

meRoutes.get(
  "/",
  describeRoute({
    operationId: "getMe",
    summary: "Get current API key info",
    description: "Returns the organization associated with the API key.",
    tags: ["Auth"],
    responses: {
      200: {
        description: "API key organization",
        content: {
          "application/json": {
            schema: resolver(meResponseSchema),
          },
        },
      },
    },
  }),
  requireApiKey({}),
  async (c) => {
    const organizationId = c.get("organizationId")
    const organization = await db.query.organization.findFirst({
      where: { id: organizationId },
      columns: { id: true, name: true },
    })

    if (!organization) {
      return c.json({ error: "Invalid API key" }, 401)
    }

    return c.json(
      {
        organizationId: organization.id,
        organizationName: organization.name,
      },
      200
    )
  }
)
