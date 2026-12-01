import type { z } from "zod"

import type { callTranscriptSchema } from "@workspace/shared/api/calls/schemas"
import type {
  callExtractionRequestSchema,
  callExtractionSchemaSchema,
  completeCallExtractionRunRequestSchema,
} from "./schemas"

export type CallExtractionSchema = z.infer<typeof callExtractionSchemaSchema>

export type CallExtractionRequest = z.infer<typeof callExtractionRequestSchema>

export type CompleteCallExtractionRunRequest = z.infer<
  typeof completeCallExtractionRunRequestSchema
>

export type CallExtractionResponse = {
  id: string
  name: string
  description: string
  model: string
  schema: CallExtractionSchema
  createdAt: Date
  updatedAt: Date
}

export type CallExtractionListResponse = (CallExtractionResponse & {
  agents: { agentId: string }[]
})[]

export type DeleteCallExtractionResponse = {
  id: string
}

/** A call extraction as it was when the run started, with its outcome in that run */
export type CallExtractionRunResult = {
  id: string
  name: string
  model: string
  schema: CallExtractionSchema
  status: "pending" | "completed" | "failed"
  value: boolean | string | number | null
  cost: string | null
}

export type CallExtractionRunResponse = {
  id: string
  results: CallExtractionRunResult[]
  createdAt: Date
  completedAt: Date | null
}

export type CreateCallExtractionRunResponse = {
  id: string
}

export type CallExtractionRunJobResponse = {
  transcript: z.infer<typeof callTranscriptSchema>
  extractions: {
    id: string
    description: string
    model: string
    schema: CallExtractionSchema
  }[]
}

export type CompleteCallExtractionRunResponse = {
  id: string
}
