import { z } from "zod"

import {
  CALL_EXTRACTION_MODEL_IDS,
  DEFAULT_CALL_EXTRACTION_MODEL,
} from "@workspace/shared/call-extraction/constants"

export const callExtractionSchemaSchema = z
  .discriminatedUnion("type", [
    z.object({ type: z.literal("boolean") }).strict(),
    z
      .object({
        type: z.literal("string"),
        choices: z
          .array(
            z
              .string()
              .trim()
              .min(1, "schemas.call_extraction.choice.required")
              .max(200, "schemas.call_extraction.choice.max")
          )
          .max(50),
      })
      .strict(),
    z
      .object({
        type: z.literal("number"),
        minimum: z.number().optional(),
        maximum: z.number().optional(),
      })
      .strict(),
  ])
  .superRefine((schema, ctx) => {
    if (schema.type === "string") {
      const seen = new Set<string>()
      schema.choices.forEach((choice, index) => {
        if (seen.has(choice)) {
          ctx.addIssue({
            code: "custom",
            message: "schemas.call_extraction.duplicate_choice",
            path: ["choices", index],
          })
        }
        seen.add(choice)
      })
    }

    if (
      schema.type === "number" &&
      schema.minimum !== undefined &&
      schema.maximum !== undefined &&
      schema.minimum > schema.maximum
    ) {
      ctx.addIssue({
        code: "custom",
        message: "schemas.call_extraction.bounds.range",
        path: ["maximum"],
      })
    }
  })

export const callExtractionRequestSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "schemas.call_extraction.name.required")
      .max(255, "schemas.call_extraction.name.max"),
    description: z
      .string()
      .trim()
      .min(1, "schemas.call_extraction.description.required")
      .max(4000, "schemas.call_extraction.description.max"),
    model: z
      .enum(CALL_EXTRACTION_MODEL_IDS)
      .default(DEFAULT_CALL_EXTRACTION_MODEL),
    schema: callExtractionSchemaSchema,
    agentIds: z.array(z.uuid()).max(100),
  })
  .strict()

export const callExtractionIdParamsSchema = z.object({
  id: z.uuid(),
})

export const completeCallExtractionRunRequestSchema = z
  .object({
    results: z.array(
      z
        .object({
          id: z.uuid(),
          status: z.enum(["completed", "failed"]),
          value: z.union([z.boolean(), z.string(), z.number()]).nullable(),
        })
        .strict()
    ),
  })
  .strict()

export const callExtractionRunParamsSchema = z.object({
  callId: z.uuid(),
  runId: z.uuid(),
})
