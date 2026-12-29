import { z } from "zod"

export const copilotMessageFeedbackSchema = z.enum(["up", "down"])

export const copilotConversationIdParamsSchema = z.object({
  id: z.uuid({ error: "schemas.copilot.conversation_id.invalid" }),
})

export const copilotMessageParamsSchema = z.object({
  id: z.uuid({ error: "schemas.copilot.conversation_id.invalid" }),
  messageId: z.uuid({ error: "schemas.copilot.message_id.invalid" }),
})

export const createCopilotConversationRequestSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "schemas.copilot.title.required")
    .max(255, "schemas.copilot.title.max")
    .optional(),
})

export const updateCopilotConversationRequestSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "schemas.copilot.title.required")
    .max(255, "schemas.copilot.title.max"),
})

export const updateCopilotMessageFeedbackRequestSchema = z.object({
  feedback: copilotMessageFeedbackSchema.nullable(),
})

export const copilotUiContextSchema = z.object({
  pathname: z.string().max(500).optional(),
  agentId: z.uuid().optional(),
})

export const copilotChatMessageSchema = z.looseObject({
  id: z.uuid(),
  role: z.enum(["user", "assistant", "system"]),
  parts: z.array(z.record(z.string(), z.unknown())),
})

export const copilotChatRequestSchema = z.object({
  messages: z
    .array(copilotChatMessageSchema)
    .min(1, "schemas.copilot.messages.min"),
  context: copilotUiContextSchema.optional(),
})
