import type { z } from "zod"

import type {
  copilotChatRequestSchema,
  copilotConversationIdParamsSchema,
  copilotMessageFeedbackSchema,
  copilotMessageParamsSchema,
  copilotUiContextSchema,
  createCopilotConversationRequestSchema,
  updateCopilotConversationRequestSchema,
  updateCopilotMessageFeedbackRequestSchema,
} from "@workspace/shared/api/copilot/schemas"

export type CopilotMessageFeedback = z.infer<
  typeof copilotMessageFeedbackSchema
>
export type CopilotConversationIdParams = z.infer<
  typeof copilotConversationIdParamsSchema
>
export type CopilotMessageParams = z.infer<typeof copilotMessageParamsSchema>
export type CreateCopilotConversationRequest = z.infer<
  typeof createCopilotConversationRequestSchema
>
export type UpdateCopilotConversationRequest = z.infer<
  typeof updateCopilotConversationRequestSchema
>
export type UpdateCopilotMessageFeedbackRequest = z.infer<
  typeof updateCopilotMessageFeedbackRequestSchema
>
export type CopilotUiContext = z.infer<typeof copilotUiContextSchema>
export type CopilotChatRequest = z.infer<typeof copilotChatRequestSchema>

export type CopilotMessagePart = Record<string, unknown> & {
  type: string
}

export type CopilotConversationSummary = {
  id: string
  title: string | null
  createdAt: Date
  updatedAt: Date
}

export type CopilotConversationsListResponse = CopilotConversationSummary[]

export type CopilotMessageResponse = {
  id: string
  role: "user" | "assistant"
  parts: CopilotMessagePart[]
  model: string | null
  inputTokens: number | null
  cachedInputTokens: number | null
  outputTokens: number | null
  cost: string | null
  feedback: CopilotMessageFeedback | null
  createdAt: Date
}

export type CopilotConversationDetailResponse = CopilotConversationSummary & {
  messages: CopilotMessageResponse[]
}

export type DeleteCopilotConversationResponse = {
  id: string
}

export type UpdateCopilotMessageFeedbackResponse = {
  id: string
  feedback: CopilotMessageFeedback | null
}
