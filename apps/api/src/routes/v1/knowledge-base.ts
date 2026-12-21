import { and, eq } from "drizzle-orm"
import { Hono } from "hono"
import { describeRoute, resolver, validator } from "hono-openapi"
import { z } from "zod"

import { db } from "@workspace/db/client"
import { knowledgeBaseDocumentsTable } from "@workspace/db/schema/knowledge-base"
import type {
  DeleteKnowledgeBaseDocumentPayload,
  IndexKnowledgeBaseDocumentPayload,
} from "@workspace/shared/jobs/knowledge-base/types"
import {
  KNOWLEDGE_BASE_DOCUMENT_EXTENSIONS,
  knowledgeBaseDocumentExtension,
  MAX_KNOWLEDGE_BASE_DOCUMENT_BYTES,
} from "@workspace/shared/knowledge/constants"
import { requireApiKey } from "@/lib/auth/api-key"
import { knowledgeBaseQueue } from "@/lib/queues"
import {
  deletePrivateObject,
  getPrivateObject,
  privateS3Configured,
  putPrivateObject,
} from "@/lib/s3"

const documentIdParamsSchema = z.object({
  id: z.uuid().meta({
    description: "Document ID",
    example: "7f3a1c9e-4b2d-4e6f-8a0c-1d5b9e7f2a63",
  }),
})

const documentSchema = z
  .object({
    id: documentIdParamsSchema.shape.id,
    name: z.string().meta({
      description: "File name of the upload",
      example: "pricing.pdf",
    }),
    status: z.enum(["processing", "ready", "failed"]).meta({
      description:
        "Agents can search the document once indexing finishes and it is `ready`",
      example: "ready",
    }),
    contentType: z.string().meta({
      description: "MIME type of the file",
      example: "application/pdf",
    }),
    byteSize: z.int().meta({ description: "Size in bytes", example: 482133 }),
    createdAt: z.iso.datetime().meta({
      description: "When the document was uploaded",
      example: "2026-11-02T09:30:00.000Z",
    }),
    updatedAt: z.iso.datetime().meta({
      description: "When the document status last changed",
      example: "2026-11-02T09:30:41.000Z",
    }),
  })
  .meta({ id: "KnowledgeBaseDocument" })

const documentNotFoundResponse = {
  description: "No document with this ID in the organization",
  content: {
    "application/json": {
      schema: resolver(z.object({ error: z.literal("Document not found") })),
    },
  },
}

const storageNotConfiguredResponse = {
  description: "File storage is not configured on this deployment",
  content: {
    "application/json": {
      schema: resolver(
        z.object({ error: z.literal("File storage is not configured") })
      ),
    },
  },
}

export const knowledgeBaseRoutes = new Hono()

knowledgeBaseRoutes.get(
  "/documents",
  describeRoute({
    operationId: "listKnowledgeBaseDocuments",
    summary: "List knowledge base documents",
    description:
      "Returns all knowledge base documents in the organization sorted by creation date.",
    tags: ["Knowledge base"],
    responses: {
      200: {
        description: "Documents",
        content: {
          "application/json": { schema: resolver(z.array(documentSchema)) },
        },
      },
    },
  }),
  requireApiKey({ knowledgeBase: ["read"] }),
  async (c) => {
    const documents = await db.query.knowledgeBaseDocumentsTable.findMany({
      where: { organizationId: c.get("organizationId") },
      columns: { organizationId: false, storageKey: false },
      orderBy: { createdAt: "desc" },
    })

    return c.json(documents, 200)
  }
)

knowledgeBaseRoutes.post(
  "/documents",
  describeRoute({
    operationId: "createKnowledgeBaseDocument",
    summary: "Upload a knowledge base document",
    description:
      "Uploads a file as `multipart/form-data` and indexes it so agents can search it.",
    tags: ["Knowledge base"],
    responses: {
      201: {
        description: "Uploaded document",
        content: { "application/json": { schema: resolver(documentSchema) } },
      },
      503: storageNotConfiguredResponse,
    },
  }),
  requireApiKey({ knowledgeBase: ["create"] }),
  validator(
    "form",
    z.object({
      file: z
        .file()
        .max(MAX_KNOWLEDGE_BASE_DOCUMENT_BYTES)
        .refine((file) => file.name.trim().length > 0, "File name is required")
        .refine(
          (file) => knowledgeBaseDocumentExtension(file.name),
          "Unsupported file type"
        )
        .meta({
          description: `File of up to ${MAX_KNOWLEDGE_BASE_DOCUMENT_BYTES / 1024 / 1024} MB. Supported types: ${KNOWLEDGE_BASE_DOCUMENT_EXTENSIONS.join(", ")}.`,
        }),
    }),
    undefined,
    { media: "multipart/form-data" }
  ),
  async (c) => {
    const organizationId = c.get("organizationId")
    const { file } = c.req.valid("form")

    if (!privateS3Configured()) {
      return c.json({ error: "File storage is not configured" }, 503)
    }

    const id = crypto.randomUUID()
    const storageKey = `knowledge-base/${organizationId}/${id}`
    const contentType = file.type || "application/octet-stream"
    await putPrivateObject(
      storageKey,
      new Uint8Array(await file.arrayBuffer()),
      contentType
    )

    const [document] = await db
      .insert(knowledgeBaseDocumentsTable)
      .values({
        id,
        organizationId,
        name: file.name.trim().slice(0, 255),
        status: "processing",
        storageKey,
        contentType,
        byteSize: file.size,
      })
      .returning({
        id: knowledgeBaseDocumentsTable.id,
        name: knowledgeBaseDocumentsTable.name,
        status: knowledgeBaseDocumentsTable.status,
        contentType: knowledgeBaseDocumentsTable.contentType,
        byteSize: knowledgeBaseDocumentsTable.byteSize,
        createdAt: knowledgeBaseDocumentsTable.createdAt,
        updatedAt: knowledgeBaseDocumentsTable.updatedAt,
      })

    await knowledgeBaseQueue.add("index", {
      documentId: id,
    } satisfies IndexKnowledgeBaseDocumentPayload)

    return c.json(document, 201)
  }
)

knowledgeBaseRoutes.get(
  "/documents/:id",
  describeRoute({
    operationId: "getKnowledgeBaseDocument",
    summary: "Get a knowledge base document",
    description: "Returns the knowledge base document.",
    tags: ["Knowledge base"],
    responses: {
      200: {
        description: "Document",
        content: { "application/json": { schema: resolver(documentSchema) } },
      },
      404: documentNotFoundResponse,
    },
  }),
  requireApiKey({ knowledgeBase: ["read"] }),
  validator("param", documentIdParamsSchema),
  async (c) => {
    const document = await db.query.knowledgeBaseDocumentsTable.findFirst({
      where: {
        id: c.req.valid("param").id,
        organizationId: c.get("organizationId"),
      },
      columns: { organizationId: false, storageKey: false },
    })

    if (!document) {
      return c.json({ error: "Document not found" }, 404)
    }

    return c.json(document, 200)
  }
)

knowledgeBaseRoutes.get(
  "/documents/:id/file",
  describeRoute({
    operationId: "downloadKnowledgeBaseDocument",
    summary: "Download a knowledge base document",
    description: "Returns the uploaded file.",
    tags: ["Knowledge base"],
    responses: {
      200: {
        description: "Document file",
        content: {
          "application/octet-stream": {
            schema: { type: "string", format: "binary" },
          },
        },
      },
      404: documentNotFoundResponse,
      503: storageNotConfiguredResponse,
    },
  }),
  requireApiKey({ knowledgeBase: ["read"] }),
  validator("param", documentIdParamsSchema),
  async (c) => {
    const document = await db.query.knowledgeBaseDocumentsTable.findFirst({
      where: {
        id: c.req.valid("param").id,
        organizationId: c.get("organizationId"),
      },
      columns: { name: true, contentType: true, storageKey: true },
    })

    if (!document) {
      return c.json({ error: "Document not found" }, 404)
    }

    if (!privateS3Configured()) {
      return c.json({ error: "File storage is not configured" }, 503)
    }

    const object = await getPrivateObject(document.storageKey)
    if (!object.Body) {
      throw new Error(`Document ${document.storageKey} has no body`)
    }

    const fileName = document.name.replace(/[^\w.\- ()]/g, "_")
    return c.body(object.Body.transformToWebStream(), 200, {
      "Content-Type": document.contentType,
      "Content-Disposition": `attachment; filename="${fileName}"`,
    })
  }
)

knowledgeBaseRoutes.delete(
  "/documents/:id",
  describeRoute({
    operationId: "deleteKnowledgeBaseDocument",
    summary: "Delete a knowledge base document",
    description: "Deletes the document and removes it from the search index.",
    tags: ["Knowledge base"],
    responses: {
      200: {
        description: "Deleted document",
        content: {
          "application/json": {
            schema: resolver(z.object({ id: documentIdParamsSchema.shape.id })),
          },
        },
      },
      404: documentNotFoundResponse,
    },
  }),
  requireApiKey({ knowledgeBase: ["delete"] }),
  validator("param", documentIdParamsSchema),
  async (c) => {
    const organizationId = c.get("organizationId")

    const [document] = await db
      .delete(knowledgeBaseDocumentsTable)
      .where(
        and(
          eq(knowledgeBaseDocumentsTable.id, c.req.valid("param").id),
          eq(knowledgeBaseDocumentsTable.organizationId, organizationId)
        )
      )
      .returning({
        id: knowledgeBaseDocumentsTable.id,
        storageKey: knowledgeBaseDocumentsTable.storageKey,
      })

    if (!document) {
      return c.json({ error: "Document not found" }, 404)
    }

    if (privateS3Configured()) {
      await deletePrivateObject(document.storageKey)
    }

    await knowledgeBaseQueue.add("delete", {
      documentId: document.id,
      organizationId,
    } satisfies DeleteKnowledgeBaseDocumentPayload)

    return c.json({ id: document.id }, 200)
  }
)
