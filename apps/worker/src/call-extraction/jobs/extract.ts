import { createOpenAI } from "@ai-sdk/openai"
import { generateText, Output } from "ai"
import { z } from "zod"

import type {
  CallExtractionRunJobResponse,
  CompleteCallExtractionRunRequest,
  CompleteCallExtractionRunResponse,
} from "@workspace/shared/api/call-extractions/types"
import type { ExtractCallPayload } from "@workspace/shared/jobs/call-extraction/types"
import { extractionValueSchema } from "@/call-extraction/utils/schema"
import { api } from "@/lib/api"
import { env } from "@/lib/env"
import { logger } from "@/lib/logger"

function openAiModelId(model: string) {
  const slash = model.indexOf("/")
  return model.slice(slash + 1)
}

export async function extract(payload: ExtractCallPayload) {
  const path = `/calls/${payload.callId}/extraction-runs/${payload.runId}`
  const run = await api.get<CallExtractionRunJobResponse>(path)
  const openai = createOpenAI({ apiKey: env.OPENAI_API_KEY })
  const results: CompleteCallExtractionRunRequest["results"] = []

  for (const extraction of run.extractions) {
    try {
      const result = await generateText({
        model: openai(openAiModelId(extraction.model)),
        output: Output.object({
          schema: z.object({
            value: extractionValueSchema(extraction.schema),
          }),
          name: "call_extraction",
          description: extraction.description,
        }),
        prompt: JSON.stringify(run.transcript),
      })
      results.push({
        id: extraction.id,
        status: "completed",
        value: result.output.value,
      })
    } catch (error) {
      logger.warn(
        { err: error, runId: payload.runId, extractionId: extraction.id },
        "Call extraction failed"
      )
      results.push({ id: extraction.id, status: "failed", value: null })
    }
  }

  await api.patch<
    CompleteCallExtractionRunResponse,
    CompleteCallExtractionRunRequest
  >(path, { body: { results } })
}
