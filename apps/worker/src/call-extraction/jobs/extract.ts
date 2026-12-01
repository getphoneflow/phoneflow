import { createAnthropic } from "@ai-sdk/anthropic"
import { createDeepSeek } from "@ai-sdk/deepseek"
import { createGoogle } from "@ai-sdk/google"
import { createOpenAI } from "@ai-sdk/openai"
import { generateText, Output } from "ai"
import { z } from "zod"

import type {
  CallExtractionRunJobResponse,
  CompleteCallExtractionRunRequest,
  CompleteCallExtractionRunResponse,
} from "@workspace/shared/api/call-extractions/types"
import type { ExtractCallPayload } from "@workspace/shared/jobs/call-extraction/types"
import { splitModelId } from "@workspace/shared/models/helpers"
import { extractionValueSchema } from "@/call-extraction/utils/schema"
import { api } from "@/lib/api"
import { env } from "@/lib/env"
import { logger } from "@/lib/logger"

const providers = {
  anthropic: createAnthropic({ apiKey: env.ANTHROPIC_API_KEY }),
  deepseek: createDeepSeek({ apiKey: env.DEEPSEEK_API_KEY }),
  google: createGoogle({ apiKey: env.GOOGLE_API_KEY }),
  openai: createOpenAI({ apiKey: env.OPENAI_API_KEY }),
}

export async function extract(payload: ExtractCallPayload) {
  const path = `/calls/${payload.callId}/extraction-runs/${payload.runId}`
  const run = await api.get<CallExtractionRunJobResponse>(path)
  const results: CompleteCallExtractionRunRequest["results"] = []

  for (const extraction of run.extractions) {
    try {
      const { providerId, modelKey } = splitModelId(extraction.model)
      const result = await generateText({
        model: providers[providerId as keyof typeof providers](modelKey),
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
