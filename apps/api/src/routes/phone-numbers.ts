import { and, eq } from "drizzle-orm"
import { Hono } from "hono"

import { db } from "@workspace/db/client"
import { phoneNumbersTable } from "@workspace/db/schema/phone-numbers"
import {
  createPhoneNumberRequestSchema,
  phoneNumberIdParamsSchema,
  updatePhoneNumberRequestSchema,
} from "@workspace/shared/api/phone-numbers/schemas"
import type {
  PhoneNumberListResponse,
  PhoneNumberResponse,
} from "@workspace/shared/api/phone-numbers/types"
import { requireOrganization } from "@/lib/auth/organization"
import { requirePermission } from "@/lib/auth/permissions"
import { encrypt, encryptedLength } from "@/lib/encryption"
import { t } from "@/lib/i18n"
import { deprovisionInbound, provisionInbound } from "@/lib/livekit"
import { logger } from "@/lib/logger"
import { validatorI18n } from "@/lib/validator"

export const phoneNumberRoutes = new Hono()

phoneNumberRoutes.get("/", requireOrganization, async (c) => {
  const organizationId = c.get("organizationId")
  const locale = c.get("locale")

  try {
    const phoneNumbers = await db.query.phoneNumbersTable.findMany({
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
      },
      orderBy: {
        createdAt: "desc",
      },
    })

    return c.json(
      phoneNumbers.map(({ sipPassword, ...phoneNumber }) => ({
        ...phoneNumber,
        sipPasswordLength: encryptedLength(sipPassword),
      })) satisfies PhoneNumberListResponse
    )
  } catch (error) {
    logger.error({ err: error }, "Failed to load phone numbers")
    return c.json({ error: t(locale, "phone_numbers.list_failed") }, 500)
  }
})

phoneNumberRoutes.post(
  "/",
  requireOrganization,
  requirePermission({ phoneNumber: ["create"] }),
  validatorI18n("json", createPhoneNumberRequestSchema),
  async (c) => {
    const organizationId = c.get("organizationId")
    const locale = c.get("locale")

    try {
      const payload = c.req.valid("json")

      if (payload.agentId) {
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
          return c.json(
            { error: t(locale, "phone_numbers.agent_not_found") },
            404
          )
        }
      }

      const [phoneNumber] = await db
        .insert(phoneNumbersTable)
        .values({
          id: crypto.randomUUID(),
          organizationId,
          number: payload.number,
          sipAddress: payload.sipAddress ?? null,
          sipUsername: payload.sipUsername,
          sipPassword: encrypt(payload.sipPassword),
          agentId: payload.agentId ?? null,
          agentVersionId: payload.agentVersionId ?? null,
        })
        .returning()

      try {
        await provisionInbound({ number: phoneNumber.number })
      } catch (error) {
        logger.error({ err: error }, "Failed to provision phone number")
        await db
          .delete(phoneNumbersTable)
          .where(eq(phoneNumbersTable.id, phoneNumber.id))
        return c.json(
          { error: t(locale, "phone_numbers.provision_failed") },
          502
        )
      }

      const { sipPassword: _, ...rest } = phoneNumber
      return c.json(
        {
          ...rest,
          sipPasswordLength: payload.sipPassword.length,
        } satisfies PhoneNumberResponse,
        201
      )
    } catch (error) {
      logger.error({ err: error }, "Failed to create phone number")
      return c.json({ error: t(locale, "phone_numbers.create_failed") }, 500)
    }
  }
)

phoneNumberRoutes.patch(
  "/:id",
  requireOrganization,
  requirePermission({ phoneNumber: ["update"] }),
  validatorI18n("param", phoneNumberIdParamsSchema),
  validatorI18n("json", updatePhoneNumberRequestSchema),
  async (c) => {
    const organizationId = c.get("organizationId")
    const locale = c.get("locale")
    const { id } = c.req.valid("param")

    try {
      const payload = c.req.valid("json")

      if (payload.agentId) {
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
          return c.json(
            { error: t(locale, "phone_numbers.agent_not_found") },
            404
          )
        }
      }

      const existing = await db.query.phoneNumbersTable.findFirst({
        where: {
          id,
          organizationId,
        },
        columns: {
          number: true,
        },
      })

      if (!existing) {
        return c.json({ error: t(locale, "phone_numbers.not_found") }, 404)
      }

      const [phoneNumber] = await db
        .update(phoneNumbersTable)
        .set({
          ...payload,
          sipPassword: payload.sipPassword
            ? encrypt(payload.sipPassword)
            : undefined,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(phoneNumbersTable.id, id),
            eq(phoneNumbersTable.organizationId, organizationId)
          )
        )
        .returning()

      if (payload.number !== undefined && payload.number !== existing.number) {
        await deprovisionInbound({ number: existing.number })
        try {
          await provisionInbound({ number: phoneNumber.number })
        } catch (error) {
          logger.error({ err: error }, "Failed to provision phone number")
          return c.json(
            { error: t(locale, "phone_numbers.provision_failed") },
            502
          )
        }
      }

      const { sipPassword, ...rest } = phoneNumber
      return c.json({
        ...rest,
        sipPasswordLength: encryptedLength(sipPassword),
      } satisfies PhoneNumberResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to update phone number")
      return c.json({ error: t(locale, "phone_numbers.update_failed") }, 500)
    }
  }
)

phoneNumberRoutes.delete(
  "/:id",
  requireOrganization,
  requirePermission({ phoneNumber: ["delete"] }),
  validatorI18n("param", phoneNumberIdParamsSchema),
  async (c) => {
    const organizationId = c.get("organizationId")
    const locale = c.get("locale")
    const { id } = c.req.valid("param")

    try {
      const [deletedPhoneNumber] = await db
        .delete(phoneNumbersTable)
        .where(
          and(
            eq(phoneNumbersTable.id, id),
            eq(phoneNumbersTable.organizationId, organizationId)
          )
        )
        .returning()

      if (!deletedPhoneNumber) {
        return c.json({ error: t(locale, "phone_numbers.not_found") }, 404)
      }

      await deprovisionInbound({ number: deletedPhoneNumber.number })

      const { sipPassword, ...rest } = deletedPhoneNumber
      return c.json({
        ...rest,
        sipPasswordLength: encryptedLength(sipPassword),
      } satisfies PhoneNumberResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to delete phone number")
      return c.json({ error: t(locale, "phone_numbers.delete_failed") }, 500)
    }
  }
)
