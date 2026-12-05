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

export type CallExtractionValue = boolean | string | number | null

export type CallExtractionResultStatus = "pending" | "completed" | "failed"

/** A call extraction as it was when its run started, with its outcome. Results of the same run share the run ID. */
export type CallExtractionResultResponse = {
  id: string
  runId: string
  callExtractionId: string | null
  name: string
  model: string
  schema: CallExtractionSchema
  status: CallExtractionResultStatus
  value: CallExtractionValue
  cost: string | null
  createdAt: Date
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
