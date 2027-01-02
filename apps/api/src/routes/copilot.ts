import { createOpenAI } from "@ai-sdk/openai"
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  type LanguageModelUsage,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai"
import { and, eq } from "drizzle-orm"
import { Hono } from "hono"

import { db } from "@workspace/db/client"
import {
  copilotConversationsTable,
  copilotMessagesTable,
} from "@workspace/db/schema/copilot"
import {
  copilotChatRequestSchema,
  copilotConversationIdParamsSchema,
  copilotMessageParamsSchema,
  createCopilotConversationRequestSchema,
  updateCopilotConversationRequestSchema,
  updateCopilotMessageFeedbackRequestSchema,
} from "@workspace/shared/api/copilot/schemas"
import type {
  CopilotConversationDetailResponse,
  CopilotConversationSummary,
  CopilotConversationsListResponse,
  CopilotMessagePart,
  CopilotMessageResponse,
  CopilotUiContext,
  DeleteCopilotConversationResponse,
  UpdateCopilotMessageFeedbackResponse,
} from "@workspace/shared/api/copilot/types"
import {
  COPILOT_MODEL,
  COPILOT_USD_PER_MILLION_CACHED_INPUT_TOKENS,
  COPILOT_USD_PER_MILLION_INPUT_TOKENS,
  COPILOT_USD_PER_MILLION_OUTPUT_TOKENS,
} from "@workspace/shared/constants/copilot"
import { requireOrganization } from "@/lib/auth/organization"
import { requirePermission } from "@/lib/auth/permissions"
import { COPILOT_SYSTEM_PROMPT } from "@/lib/copilot/prompts"
import { copilotTools } from "@/lib/copilot/tools"
import {
  deductOrganizationCredits,
  getOrganizationCreditBalance,
} from "@/lib/credits"
import { env } from "@/lib/env"
import { t } from "@/lib/i18n"
import { logger } from "@/lib/logger"
import { validatorI18n } from "@/lib/validator"

const MAX_TOOL_STEPS = 10

function buildCopilotPrompt({
  pathname,
  agentId,
  timezone,
  role,
  creditBalance,
}: CopilotUiContext & {
  timezone?: string
  role?: string
  creditBalance?: number
}) {
  const parts = [
    COPILOT_SYSTEM_PROMPT,
    "\n## Current context",
    `- Current UTC time: ${new Date().toISOString()}`,
  ]

  if (timezone) {
    parts.push(`- User timezone: ${timezone}`)
  }

  if (role) {
    parts.push(`- User organization role: ${role}`)
  }

  if (creditBalance !== undefined) {
    parts.push(
      `- Organization credit balance: $${creditBalance.toFixed(2)} USD`
    )
  }

  if (pathname) {
    parts.push(`- Current page: ${pathname}`)
  }

  if (agentId) {
    parts.push(`- Open agent ID: ${agentId}`)
  }

  return parts.join("\n")
}

function computeCopilotUsageCost(usage: LanguageModelUsage | undefined) {
  const inputTokens = Math.max(0, usage?.inputTokens ?? 0)
  const cachedInputTokens = Math.min(
    inputTokens,
    Math.max(0, usage?.inputTokenDetails?.cacheReadTokens ?? 0)
  )
  const outputTokens = Math.max(0, usage?.outputTokens ?? 0)
  const uncachedInputTokens = inputTokens - cachedInputTokens

  const cost =
    (uncachedInputTokens / 1_000_000) * COPILOT_USD_PER_MILLION_INPUT_TOKENS +
    (cachedInputTokens / 1_000_000) *
      COPILOT_USD_PER_MILLION_CACHED_INPUT_TOKENS +
    (outputTokens / 1_000_000) * COPILOT_USD_PER_MILLION_OUTPUT_TOKENS

  return { inputTokens, cachedInputTokens, outputTokens, cost }
}

export const copilotRoutes = new Hono()

copilotRoutes.get(
  "/conversations",
  requireOrganization,
  requirePermission({ copilot: ["use"] }),
  async (c) => {
    const organizationId = c.get("organizationId")
    const userId = c.get("userId")
    const locale = c.get("locale")

    try {
      const conversations = await db.query.copilotConversationsTable.findMany({
        where: {
          organizationId,
          userId,
        },
        columns: {
          id: true,
          title: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: {
          updatedAt: "desc",
        },
      })

      return c.json(conversations satisfies CopilotConversationsListResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to load copilot conversations")
      return c.json({ error: t(locale, "copilot.list_failed") }, 500)
    }
  }
)

copilotRoutes.post(
  "/conversations",
  requireOrganization,
  requirePermission({ copilot: ["use"] }),
  validatorI18n("json", createCopilotConversationRequestSchema),
  async (c) => {
    const organizationId = c.get("organizationId")
    const userId = c.get("userId")
    const locale = c.get("locale")

    try {
      const payload = c.req.valid("json")

      const [conversation] = await db
        .insert(copilotConversationsTable)
        .values({
          id: crypto.randomUUID(),
          organizationId,
          userId,
          title: payload.title ?? null,
        })
        .returning({
          id: copilotConversationsTable.id,
          title: copilotConversationsTable.title,
          createdAt: copilotConversationsTable.createdAt,
          updatedAt: copilotConversationsTable.updatedAt,
        })

      return c.json(conversation satisfies CopilotConversationSummary, 201)
    } catch (error) {
      logger.error({ err: error }, "Failed to create copilot conversation")
      return c.json({ error: t(locale, "copilot.create_failed") }, 500)
    }
  }
)

copilotRoutes.get(
  "/conversations/:id",
  requireOrganization,
  requirePermission({ copilot: ["use"] }),
  validatorI18n("param", copilotConversationIdParamsSchema),
  async (c) => {
    const organizationId = c.get("organizationId")
    const userId = c.get("userId")
    const locale = c.get("locale")
    const { id: conversationId } = c.req.valid("param")

    try {
      const conversation = await db.query.copilotConversationsTable.findFirst({
        where: {
          id: conversationId,
          organizationId,
          userId,
        },
        columns: {
          id: true,
          title: true,
          createdAt: true,
          updatedAt: true,
        },
        with: {
          messages: {
            columns: {
              id: true,
              role: true,
              parts: true,
              model: true,
              inputTokens: true,
              cachedInputTokens: true,
              outputTokens: true,
              cost: true,
              feedback: true,
              createdAt: true,
            },
            orderBy: {
              createdAt: "asc",
            },
          },
        },
      })

      if (!conversation) {
        return c.json({ error: t(locale, "copilot.not_found") }, 404)
      }

      const response: CopilotConversationDetailResponse = {
        ...conversation,
        messages: conversation.messages as CopilotMessageResponse[],
      }

      return c.json(response)
    } catch (error) {
      logger.error({ err: error }, "Failed to load copilot conversation")
      return c.json({ error: t(locale, "copilot.load_failed") }, 500)
    }
  }
)

copilotRoutes.patch(
  "/conversations/:id",
  requireOrganization,
  requirePermission({ copilot: ["use"] }),
  validatorI18n("param", copilotConversationIdParamsSchema),
  validatorI18n("json", updateCopilotConversationRequestSchema),
  async (c) => {
    const organizationId = c.get("organizationId")
    const userId = c.get("userId")
    const locale = c.get("locale")
    const { id: conversationId } = c.req.valid("param")

    try {
      const payload = c.req.valid("json")

      const [conversation] = await db
        .update(copilotConversationsTable)
        .set({
          title: payload.title,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(copilotConversationsTable.id, conversationId),
            eq(copilotConversationsTable.organizationId, organizationId),
            eq(copilotConversationsTable.userId, userId)
          )
        )
        .returning({
          id: copilotConversationsTable.id,
          title: copilotConversationsTable.title,
          createdAt: copilotConversationsTable.createdAt,
          updatedAt: copilotConversationsTable.updatedAt,
        })

      if (!conversation) {
        return c.json({ error: t(locale, "copilot.not_found") }, 404)
      }

      return c.json(conversation satisfies CopilotConversationSummary)
    } catch (error) {
      logger.error({ err: error }, "Failed to update copilot conversation")
      return c.json({ error: t(locale, "copilot.update_failed") }, 500)
    }
  }
)

copilotRoutes.delete(
  "/conversations/:id",
  requireOrganization,
  requirePermission({ copilot: ["use"] }),
  validatorI18n("param", copilotConversationIdParamsSchema),
  async (c) => {
    const organizationId = c.get("organizationId")
    const userId = c.get("userId")
    const locale = c.get("locale")
    const { id: conversationId } = c.req.valid("param")

    try {
      const [deleted] = await db
        .delete(copilotConversationsTable)
        .where(
          and(
            eq(copilotConversationsTable.id, conversationId),
            eq(copilotConversationsTable.organizationId, organizationId),
            eq(copilotConversationsTable.userId, userId)
          )
        )
        .returning({ id: copilotConversationsTable.id })

      if (!deleted) {
        return c.json({ error: t(locale, "copilot.not_found") }, 404)
      }

      return c.json(deleted satisfies DeleteCopilotConversationResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to delete copilot conversation")
      return c.json({ error: t(locale, "copilot.delete_failed") }, 500)
    }
  }
)

copilotRoutes.patch(
  "/conversations/:id/messages/:messageId/feedback",
  requireOrganization,
  requirePermission({ copilot: ["use"] }),
  validatorI18n("param", copilotMessageParamsSchema),
  validatorI18n("json", updateCopilotMessageFeedbackRequestSchema),
  async (c) => {
    const organizationId = c.get("organizationId")
    const userId = c.get("userId")
    const locale = c.get("locale")
    const { id: conversationId, messageId } = c.req.valid("param")
    const { feedback } = c.req.valid("json")

    try {
      const [updated] = await db
        .update(copilotMessagesTable)
        .set({ feedback })
        .from(copilotConversationsTable)
        .where(
          and(
            eq(copilotMessagesTable.id, messageId),
            eq(copilotMessagesTable.conversationId, conversationId),
            eq(copilotMessagesTable.role, "assistant"),
            eq(
              copilotConversationsTable.id,
              copilotMessagesTable.conversationId
            ),
            eq(copilotConversationsTable.organizationId, organizationId),
            eq(copilotConversationsTable.userId, userId)
          )
        )
        .returning({
          id: copilotMessagesTable.id,
          feedback: copilotMessagesTable.feedback,
        })

      if (!updated) {
        return c.json({ error: t(locale, "copilot.message_not_found") }, 404)
      }

      return c.json(updated satisfies UpdateCopilotMessageFeedbackResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to save copilot message feedback")
      return c.json({ error: t(locale, "copilot.feedback_failed") }, 500)
    }
  }
)

copilotRoutes.post(
  "/conversations/:id/chat",
  requireOrganization,
  requirePermission({ copilot: ["use"] }),
  validatorI18n("param", copilotConversationIdParamsSchema),
  validatorI18n("json", copilotChatRequestSchema),
  async (c) => {
    const organizationId = c.get("organizationId")
    const userId = c.get("userId")
    const locale = c.get("locale")
    const { id: conversationId } = c.req.valid("param")
    const payload = c.req.valid("json")

    try {
      if (!env.OPENAI_API_KEY) {
        return c.json({ error: t(locale, "copilot.not_configured") }, 400)
      }

      const [creditBalance, currentUser, membership] = await Promise.all([
        env.IS_CLOUD ? getOrganizationCreditBalance(organizationId) : undefined,
        db.query.user.findFirst({
          where: { id: userId },
          columns: { timezone: true },
        }),
        db.query.member.findFirst({
          where: { organizationId, userId },
          columns: { role: true },
        }),
      ])

      if (env.IS_CLOUD && !(creditBalance && creditBalance > 0)) {
        return c.json({ error: t(locale, "copilot.insufficient_credits") }, 402)
      }

      const incomingMessages = payload.messages as unknown as UIMessage[]
      const lastMessage = incomingMessages.at(-1)

      const [updated] = await db.transaction(async (tx) => {
        const rows = await tx
          .update(copilotConversationsTable)
          .set({ updatedAt: new Date() })
          .where(
            and(
              eq(copilotConversationsTable.id, conversationId),
              eq(copilotConversationsTable.organizationId, organizationId),
              eq(copilotConversationsTable.userId, userId)
            )
          )
          .returning({ id: copilotConversationsTable.id })

        if (rows.length > 0 && lastMessage?.role === "user") {
          await tx
            .insert(copilotMessagesTable)
            .values({
              id: lastMessage.id,
              conversationId,
              role: "user",
              parts: lastMessage.parts as unknown as CopilotMessagePart[],
            })
            .onConflictDoUpdate({
              target: copilotMessagesTable.id,
              set: {
                parts: lastMessage.parts as unknown as CopilotMessagePart[],
              },
            })
        }

        return rows
      })

      if (!updated) {
        return c.json({ error: t(locale, "copilot.not_found") }, 404)
      }

      let turnUsage: LanguageModelUsage | undefined
      const openai = createOpenAI({ apiKey: env.OPENAI_API_KEY })

      const result = streamText({
        model: openai(COPILOT_MODEL),
        system: buildCopilotPrompt({
          ...payload.context,
          timezone: currentUser?.timezone,
          role: membership?.role,
          creditBalance,
        }),
        messages: await convertToModelMessages(incomingMessages),
        tools: copilotTools,
        providerOptions: {
          openai: {
            reasoningEffort: "medium",
            reasoningSummary: "auto",
          },
        },
        stopWhen: isStepCount(MAX_TOOL_STEPS),
        onEnd: ({ usage }) => {
          turnUsage = usage
        },
      })

      return createUIMessageStreamResponse({
        stream: toUIMessageStream({
          stream: result.stream,
          originalMessages: incomingMessages,
          sendReasoning: true,
          generateMessageId: () => crypto.randomUUID(),
          onEnd: async ({ responseMessage }) => {
            try {
              const { inputTokens, cachedInputTokens, outputTokens, cost } =
                computeCopilotUsageCost(turnUsage)

              await db.transaction(async (tx) => {
                await tx
                  .insert(copilotMessagesTable)
                  .values({
                    id: responseMessage.id,
                    conversationId,
                    role: "assistant",
                    parts:
                      responseMessage.parts as unknown as CopilotMessagePart[],
                    model: COPILOT_MODEL,
                    inputTokens,
                    cachedInputTokens,
                    outputTokens,
                    cost: cost.toFixed(6),
                  })
                  .onConflictDoUpdate({
                    target: copilotMessagesTable.id,
                    set: {
                      parts:
                        responseMessage.parts as unknown as CopilotMessagePart[],
                      model: COPILOT_MODEL,
                      inputTokens,
                      cachedInputTokens,
                      outputTokens,
                      cost: cost.toFixed(6),
                    },
                  })

                await tx
                  .update(copilotConversationsTable)
                  .set({
                    updatedAt: new Date(),
                  })
                  .where(eq(copilotConversationsTable.id, conversationId))
              })

              if (env.IS_CLOUD && cost > 0) {
                await deductOrganizationCredits(organizationId, cost)
              }
            } catch (error) {
              logger.error(
                { err: error, conversationId, organizationId },
                "Failed to persist copilot response"
              )
            }
          },
        }),
      })
    } catch (error) {
      logger.error({ err: error, conversationId }, "Failed to run copilot chat")
      return c.json({ error: t(locale, "copilot.chat_failed") }, 500)
    }
  }
)
