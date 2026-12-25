import { and, eq } from "drizzle-orm"
import { Hono } from "hono"

import { db } from "@workspace/db/client"
import { webhookEndpointsTable } from "@workspace/db/schema/webhooks"
import {
  updateWebhookRequestSchema,
  webhookParamsSchema,
  webhookRequestSchema,
} from "@workspace/shared/api/webhooks/schemas"
import type {
  CreateWebhookResponse,
  DeleteWebhookResponse,
  WebhookListResponse,
  WebhookResponse,
  WebhookSecretResponse,
  WebhookTargetResponse,
} from "@workspace/shared/api/webhooks/types"
import { requireOrganization } from "@/lib/auth/organization"
import { requirePermission } from "@/lib/auth/permissions"
import { requireAuthToken } from "@/lib/auth/token"
import { decrypt, encrypt } from "@/lib/encryption"
import { t } from "@/lib/i18n"
import { logger } from "@/lib/logger"
import { validatorI18n } from "@/lib/validator"
import {
  decryptWebhookHeaders,
  encryptWebhookHeaders,
  generateWebhookSecret,
} from "@/lib/webhooks"

export const webhookRoutes = new Hono()

webhookRoutes.get(
  "/:id/target",
  requireAuthToken,
  validatorI18n("param", webhookParamsSchema),
  async (c) => {
    try {
      const webhook = await db.query.webhookEndpointsTable.findFirst({
        where: { id: c.req.valid("param").id },
        columns: { url: true, secret: true, headers: true, enabled: true },
      })

      if (!webhook?.enabled) {
        return c.json({ skip: true } satisfies WebhookTargetResponse)
      }

      return c.json({
        skip: false,
        url: webhook.url,
        secret: decrypt(webhook.secret),
        headers: decryptWebhookHeaders(webhook.headers),
      } satisfies WebhookTargetResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to load webhook target")
      return c.json(
        { error: t(c.get("locale"), "webhooks.target_load_failed") },
        500
      )
    }
  }
)

webhookRoutes.get(
  "/",
  requireOrganization,
  requirePermission({ webhook: ["read"] }),
  async (c) => {
    try {
      const webhooks = await db.query.webhookEndpointsTable.findMany({
        where: { organizationId: c.get("organizationId") },
        columns: { organizationId: false, secret: false },
        orderBy: { createdAt: "desc" },
      })
      return c.json(
        webhooks.map((webhook) => ({
          ...webhook,
          headers: decryptWebhookHeaders(webhook.headers),
        })) satisfies WebhookListResponse
      )
    } catch (error) {
      logger.error({ err: error }, "Failed to load webhooks")
      return c.json({ error: t(c.get("locale"), "webhooks.list_failed") }, 500)
    }
  }
)

webhookRoutes.post(
  "/",
  requireOrganization,
  requirePermission({ webhook: ["create"] }),
  validatorI18n("json", webhookRequestSchema),
  async (c) => {
    const locale = c.get("locale")
    const organizationId = c.get("organizationId")
    const payload = c.req.valid("json")

    try {
      const agentIds = [...new Set(payload.agentIds)]
      if (agentIds.length > 0) {
        const agents = await db.query.agentsTable.findMany({
          where: { id: { in: agentIds }, organizationId },
          columns: { id: true },
        })
        if (agents.length < agentIds.length) {
          return c.json({ error: t(locale, "webhooks.agent_not_found") }, 404)
        }
      }

      const secret = generateWebhookSecret()
      const [webhook] = await db
        .insert(webhookEndpointsTable)
        .values({
          id: crypto.randomUUID(),
          organizationId,
          name: payload.name,
          url: payload.url,
          events: [...new Set(payload.events)],
          agentIds: agentIds.length > 0 ? agentIds : null,
          headers: encryptWebhookHeaders(payload.headers),
          secret: encrypt(secret),
        })
        .returning()

      const { organizationId: _, secret: __, ...fields } = webhook
      return c.json(
        {
          ...fields,
          headers: payload.headers,
          secret,
        } satisfies CreateWebhookResponse,
        201
      )
    } catch (error) {
      logger.error({ err: error }, "Failed to create webhook")
      return c.json({ error: t(locale, "webhooks.create_failed") }, 500)
    }
  }
)

webhookRoutes.patch(
  "/:id",
  requireOrganization,
  requirePermission({ webhook: ["update"] }),
  validatorI18n("param", webhookParamsSchema),
  validatorI18n("json", updateWebhookRequestSchema),
  async (c) => {
    const locale = c.get("locale")
    const organizationId = c.get("organizationId")
    const { id } = c.req.valid("param")
    const { agentIds, events, headers, ...payload } = c.req.valid("json")

    try {
      if (agentIds && agentIds.length > 0) {
        const agents = await db.query.agentsTable.findMany({
          where: { id: { in: agentIds }, organizationId },
          columns: { id: true },
        })
        if (agents.length < new Set(agentIds).size) {
          return c.json({ error: t(locale, "webhooks.agent_not_found") }, 404)
        }
      }

      const [webhook] = await db
        .update(webhookEndpointsTable)
        .set({
          ...payload,
          ...(events ? { events: [...new Set(events)] } : {}),
          ...(agentIds
            ? { agentIds: agentIds.length ? [...new Set(agentIds)] : null }
            : {}),
          ...(headers ? { headers: encryptWebhookHeaders(headers) } : {}),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(webhookEndpointsTable.id, id),
            eq(webhookEndpointsTable.organizationId, organizationId)
          )
        )
        .returning()

      if (!webhook) {
        return c.json({ error: t(locale, "webhooks.not_found") }, 404)
      }

      const { organizationId: _, secret: __, ...fields } = webhook
      return c.json({
        ...fields,
        headers: decryptWebhookHeaders(fields.headers),
      } satisfies WebhookResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to update webhook")
      return c.json({ error: t(locale, "webhooks.update_failed") }, 500)
    }
  }
)

webhookRoutes.delete(
  "/:id",
  requireOrganization,
  requirePermission({ webhook: ["delete"] }),
  validatorI18n("param", webhookParamsSchema),
  async (c) => {
    const locale = c.get("locale")

    try {
      const [webhook] = await db
        .delete(webhookEndpointsTable)
        .where(
          and(
            eq(webhookEndpointsTable.id, c.req.valid("param").id),
            eq(webhookEndpointsTable.organizationId, c.get("organizationId"))
          )
        )
        .returning({ id: webhookEndpointsTable.id })

      if (!webhook) {
        return c.json({ error: t(locale, "webhooks.not_found") }, 404)
      }

      return c.json(webhook satisfies DeleteWebhookResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to delete webhook")
      return c.json({ error: t(locale, "webhooks.delete_failed") }, 500)
    }
  }
)

webhookRoutes.get(
  "/:id/secret",
  requireOrganization,
  requirePermission({ webhook: ["update"] }),
  validatorI18n("param", webhookParamsSchema),
  async (c) => {
    const locale = c.get("locale")

    try {
      const webhook = await db.query.webhookEndpointsTable.findFirst({
        where: {
          id: c.req.valid("param").id,
          organizationId: c.get("organizationId"),
        },
        columns: { secret: true },
      })

      if (!webhook) {
        return c.json({ error: t(locale, "webhooks.not_found") }, 404)
      }

      return c.json({
        secret: decrypt(webhook.secret),
      } satisfies WebhookSecretResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to load webhook secret")
      return c.json({ error: t(locale, "webhooks.secret_failed") }, 500)
    }
  }
)

webhookRoutes.post(
  "/:id/secret",
  requireOrganization,
  requirePermission({ webhook: ["update"] }),
  validatorI18n("param", webhookParamsSchema),
  async (c) => {
    const locale = c.get("locale")

    try {
      const secret = generateWebhookSecret()
      const [webhook] = await db
        .update(webhookEndpointsTable)
        .set({ secret: encrypt(secret), updatedAt: new Date() })
        .where(
          and(
            eq(webhookEndpointsTable.id, c.req.valid("param").id),
            eq(webhookEndpointsTable.organizationId, c.get("organizationId"))
          )
        )
        .returning({ id: webhookEndpointsTable.id })

      if (!webhook) {
        return c.json({ error: t(locale, "webhooks.not_found") }, 404)
      }

      return c.json({ secret } satisfies WebhookSecretResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to rotate webhook secret")
      return c.json({ error: t(locale, "webhooks.update_failed") }, 500)
    }
  }
)
