import {
  type AnyRelationsFilter,
  count,
  relationsFilterToSQL,
} from "drizzle-orm"
import { Hono } from "hono"
import { describeRoute, resolver, validator } from "hono-openapi"
import { z } from "zod"

import { db } from "@workspace/db/client"
import { contactsTable } from "@workspace/db/schema/contacts"
import { requireApiKey } from "@/lib/auth/api-key"

const contactIdParamsSchema = z.object({
  id: z.uuid().meta({
    description: "Contact ID",
    example: "4e8b2c6a-1f3d-4a9e-b7c5-8d0f6e2a4b19",
  }),
})

const contactSchema = z
  .object({
    id: contactIdParamsSchema.shape.id,
    phoneNumber: z.string().nullable().meta({
      description: "Phone number in E.164, unique in the organization",
      example: "+14155550188",
    }),
    externalId: z.string().nullable().meta({
      description: "Your own ID for the contact, unique in the organization",
      example: "crm_48213",
    }),
    firstName: z.string().nullable().meta({ example: "Ada" }),
    lastName: z.string().nullable().meta({ example: "Lovelace" }),
    callCount: z.int().meta({
      description: "Number of calls with the contact",
      example: 3,
    }),
    totalDurationMs: z.int().meta({
      description: "Total duration of the calls in milliseconds",
      example: 412000,
    }),
    firstCallAt: z.iso.datetime().nullable().meta({
      description: "When the first call started",
      example: "2026-10-14T11:02:00.000Z",
    }),
    latestCallAt: z.iso.datetime().nullable().meta({
      description: "When the latest call started",
      example: "2026-11-20T16:45:12.000Z",
    }),
    createdAt: z.iso.datetime().meta({
      description: "When the contact was created",
      example: "2026-10-14T11:02:00.000Z",
    }),
    updatedAt: z.iso.datetime().meta({
      description: "When the contact was last updated",
      example: "2026-11-20T16:48:41.000Z",
    }),
  })
  .meta({ id: "Contact" })

export const contactRoutes = new Hono()

contactRoutes.get(
  "/",
  describeRoute({
    operationId: "listContacts",
    summary: "List contacts",
    description:
      "Returns all contacts in the organization matching the filters sorted by latest call.",
    tags: ["Contacts"],
    responses: {
      200: {
        description: "Page of contacts",
        content: {
          "application/json": {
            schema: resolver(
              z.object({
                items: z.array(contactSchema),
                total: z.int().meta({
                  description: "Contacts matching the filters",
                  example: 1840,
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
  requireApiKey({ contact: ["read"] }),
  validator(
    "query",
    z.object({
      page: z.coerce.number().int().min(1).default(1).meta({
        description: "Page number, starting at 1",
      }),
      pageSize: z.coerce.number().int().min(1).max(100).default(20).meta({
        description: "Contacts per page",
      }),
      phoneNumber: z.string().optional().meta({
        description: "Only the contact with this phone number",
        example: "+14155550188",
      }),
      externalId: z.string().optional().meta({
        description: "Only the contact with this external ID",
        example: "crm_48213",
      }),
      sortBy: z
        .enum(["latestCallAt", "firstCallAt", "callCount", "totalDurationMs"])
        .default("latestCallAt"),
      sortDir: z.enum(["asc", "desc"]).default("desc"),
    })
  ),
  async (c) => {
    const query = c.req.valid("query")
    const where: NonNullable<
      Parameters<typeof db.query.contactsTable.findMany>[0]
    >["where"] = {
      organizationId: c.get("organizationId"),
      phoneNumber: query.phoneNumber,
      externalId: query.externalId,
    }

    const [{ total }] = await db
      .select({ total: count() })
      .from(contactsTable)
      .where(relationsFilterToSQL(contactsTable, where as AnyRelationsFilter))

    const items = await db.query.contactsTable.findMany({
      where,
      columns: { organizationId: false },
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

contactRoutes.get(
  "/:id",
  describeRoute({
    operationId: "getContact",
    summary: "Get a contact",
    description: "Returns the contact.",
    tags: ["Contacts"],
    responses: {
      200: {
        description: "Contact",
        content: { "application/json": { schema: resolver(contactSchema) } },
      },
      404: {
        description: "No contact with this ID in the organization",
        content: {
          "application/json": {
            schema: resolver(
              z.object({ error: z.literal("Contact not found") })
            ),
          },
        },
      },
    },
  }),
  requireApiKey({ contact: ["read"] }),
  validator("param", contactIdParamsSchema),
  async (c) => {
    const contact = await db.query.contactsTable.findFirst({
      where: {
        id: c.req.valid("param").id,
        organizationId: c.get("organizationId"),
      },
      columns: { organizationId: false },
    })

    if (!contact) {
      return c.json({ error: "Contact not found" }, 404)
    }

    return c.json(contact, 200)
  }
)
