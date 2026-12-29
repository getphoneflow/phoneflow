import { type ToolSet, tool } from "ai"
import { z } from "zod"

import { runAnalyticsQueryRequestSchema } from "@workspace/shared/api/analytics/schemas"
import { createBatchCallRequestSchema } from "@workspace/shared/api/batch-calls/schemas"
import { callExtractionRequestSchema } from "@workspace/shared/api/call-extractions/schemas"
import { listCatalogModels, listCatalogVoices } from "@/lib/copilot/catalog"
import { searchDocs } from "@/lib/copilot/docs"

export const copilotTools: ToolSet = {
  list_agents: tool({
    description:
      "List all voice agents in the active organization (names, IDs, assigned phone numbers, and timestamps).",
    inputSchema: z.object({}),
  }),

  get_agent: tool({
    description:
      "Fetch details, published status and version history, draft flow configuration, and live editor state (including unsaved edits, active version, selected node/edge, and validation errors when the agent is currently open).",
    inputSchema: z.object({
      agentId: z.uuid().describe("The UUID of the agent to inspect"),
    }),
  }),

  get_agent_version: tool({
    description:
      "Fetch the flow configuration of a specific published agent version.",
    inputSchema: z.object({
      agentId: z.uuid().describe("The UUID of the agent"),
      versionNumber: z
        .number()
        .int()
        .min(1)
        .describe("Published version number (e.g. 1, 2)"),
    }),
  }),

  create_agent: tool({
    description:
      "Create a new draft voice agent with a valid starter flow, optional global prompt, and optional initial conversation prompt.",
    inputSchema: z.object({
      name: z
        .string()
        .trim()
        .min(1)
        .max(64)
        .describe("Name for the new voice agent"),
      globalPrompt: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe("Global system instructions for the agent"),
      conversationPrompt: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe("Instructions for the initial conversation node"),
    }),
  }),

  duplicate_agent: tool({
    description: "Duplicate an existing voice agent and its draft flow.",
    inputSchema: z.object({
      agentId: z.uuid().describe("The UUID of the agent to duplicate"),
    }),
  }),

  update_agent_name: tool({
    description: "Rename an existing voice agent.",
    inputSchema: z.object({
      agentId: z.uuid().describe("The UUID of the agent to rename"),
      name: z.string().trim().min(1).max(64).describe("The new agent name"),
    }),
  }),

  update_agent_prompts: tool({
    description:
      "Update the global prompt and/or individual conversation or say node prompts on an agent's editable draft config (updates the live canvas with undo history when the agent is open).",
    inputSchema: z.object({
      agentId: z.uuid().describe("The UUID of the agent to update"),
      globalPrompt: z
        .string()
        .optional()
        .describe("New global system prompt for the agent"),
      nodeUpdates: z
        .array(
          z.object({
            nodeId: z.string().min(1).describe("ID of the node to update"),
            name: z
              .string()
              .trim()
              .min(1)
              .optional()
              .describe("Updated display name for the node"),
            prompt: z
              .string()
              .trim()
              .min(1)
              .optional()
              .describe("Updated prompt (for conversation nodes)"),
            text: z
              .string()
              .trim()
              .min(1)
              .optional()
              .describe("Updated spoken text (for say nodes)"),
          })
        )
        .optional()
        .describe("Optional list of node-level prompt/text edits"),
    }),
  }),

  publish_agent: tool({
    description:
      "Publish the current draft of a voice agent as a new immutable live version.",
    inputSchema: z.object({
      agentId: z.uuid().describe("The UUID of the agent to publish"),
      name: z
        .string()
        .trim()
        .max(64)
        .optional()
        .describe("Optional label for this version"),
      description: z
        .string()
        .trim()
        .max(255)
        .optional()
        .describe("Optional description of changes in this version"),
    }),
  }),

  list_knowledge_base_documents: tool({
    description:
      "List knowledge base documents uploaded to the active organization.",
    inputSchema: z.object({}),
  }),

  list_call_extractions: tool({
    description:
      "List configured post-call extractions and which agents they are attached to.",
    inputSchema: z.object({}),
  }),

  create_call_extraction: tool({
    description:
      "Create a new post-call extraction field to automatically extract structured data after calls complete.",
    inputSchema: callExtractionRequestSchema,
  }),

  update_call_extraction: tool({
    description: "Update an existing post-call extraction definition.",
    inputSchema: callExtractionRequestSchema.extend({
      callExtractionId: z
        .uuid()
        .describe("The UUID of the call extraction to update"),
    }),
  }),

  rerun_call_extraction: tool({
    description: "Re-run post-call extractions on a completed call.",
    inputSchema: z.object({
      callId: z.uuid().describe("The UUID of the call to re-extract"),
    }),
  }),

  list_phone_numbers: tool({
    description:
      "List phone numbers in the active organization and which agents they are assigned to.",
    inputSchema: z.object({}),
  }),

  update_phone_number: tool({
    description:
      "Connect or disconnect a voice agent (and optional published version) on an existing phone number to answer inbound calls.",
    inputSchema: z.object({
      phoneNumberId: z.uuid().describe("The UUID of the phone number"),
      agentId: z
        .uuid()
        .nullable()
        .describe("Agent UUID to assign, or null to unassign"),
      agentVersionId: z
        .uuid()
        .nullable()
        .optional()
        .describe(
          "Optional published version UUID (omit or null to use the latest published version)"
        ),
    }),
  }),

  list_batch_calls: tool({
    description: "List outbound batch call campaigns and their status.",
    inputSchema: z.object({}),
  }),

  create_batch_call: tool({
    description:
      "Create (and optionally schedule) an outbound batch call campaign.",
    inputSchema: createBatchCallRequestSchema,
  }),

  list_analytics_dashboards: tool({
    description:
      "List custom analytics dashboards configured in the organization.",
    inputSchema: z.object({}),
  }),

  run_analytics_query: tool({
    description:
      "Run an analytics query over calls (volume, duration, cost, answer rate, transfer rate, or extraction metrics) for a date range.",
    inputSchema: runAnalyticsQueryRequestSchema,
  }),

  list_calls: tool({
    description:
      "List voice calls in the active organization with status, duration, cost, agent, and metadata. Supports filtering by agent, status, channel, direction, date range, phone numbers, batch campaign, duration, cost, and sorting.",
    inputSchema: z.object({
      page: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe("Page number starting at 1 (default 1)"),
      agentId: z
        .uuid()
        .optional()
        .describe("Optional agent ID to filter calls by"),
      status: z
        .enum(["in_progress", "completed", "no_answer"])
        .optional()
        .describe("Optional call status filter"),
      channel: z
        .enum(["phone_call", "web_call"])
        .optional()
        .describe("Optional channel filter"),
      direction: z
        .enum(["inbound", "outbound"])
        .optional()
        .describe("Optional direction filter"),
      startedAtFrom: z.iso
        .datetime()
        .optional()
        .describe("Filter calls started at or after this ISO-8601 datetime"),
      startedAtTo: z.iso
        .datetime()
        .optional()
        .describe("Filter calls started at or before this ISO-8601 datetime"),
      fromNumber: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe("Optional caller phone number filter (E.164)"),
      toNumber: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe("Optional recipient phone number filter (E.164)"),
      batchId: z
        .uuid()
        .optional()
        .describe("Optional batch call campaign UUID"),
      durationOp: z
        .enum(["eq", "between", "gte", "lte"])
        .optional()
        .describe("Comparison operator for duration filter (default gte)"),
      duration: z
        .number()
        .nonnegative()
        .optional()
        .describe("Duration threshold in seconds"),
      durationMax: z
        .number()
        .nonnegative()
        .optional()
        .describe(
          "Upper duration bound in seconds (when durationOp is between)"
        ),
      costOp: z
        .enum(["eq", "between", "gte", "lte"])
        .optional()
        .describe("Comparison operator for cost filter (default gte)"),
      cost: z
        .number()
        .nonnegative()
        .optional()
        .describe("Cost threshold in USD"),
      costMax: z
        .number()
        .nonnegative()
        .optional()
        .describe("Upper cost bound in USD (when costOp is between)"),
      sortBy: z
        .enum(["startedAt", "duration", "cost"])
        .optional()
        .describe("Field to sort calls by (default startedAt)"),
      sortDir: z
        .enum(["asc", "desc"])
        .optional()
        .describe("Sort direction (default desc)"),
    }),
  }),

  get_call: tool({
    description:
      "Fetch full details, transcript, and extraction results for a specific call.",
    inputSchema: z.object({
      callId: z.uuid().describe("The UUID of the call to inspect"),
    }),
  }),

  list_contacts: tool({
    description:
      "List contacts in the active organization with call counts and durations.",
    inputSchema: z.object({
      page: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe("Page number starting at 1 (default 1)"),
      q: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe("Optional search query (phone number or contact text)"),
    }),
  }),

  get_contact: tool({
    description: "Fetch details and call history for a specific contact.",
    inputSchema: z.object({
      contactId: z.uuid().describe("The UUID of the contact to inspect"),
    }),
  }),

  list_webhooks: tool({
    description: "List configured webhook endpoints in the organization.",
    inputSchema: z.object({}),
  }),

  navigate_to: tool({
    description:
      "Navigate the user's browser to a specific page in Phoneflow so they can view a resource immediately.",
    inputSchema: z.object({
      path: z
        .string()
        .startsWith("/")
        .describe(
          "App route path, e.g. '/agents', '/agents/<uuid>', '/calls', '/phone-numbers', '/knowledge-base', '/analytics', '/webhooks', '/contacts', '/batch-calls', '/call-extractions', or '/settings/billing'"
        ),
    }),
  }),

  focus_flow_node: tool({
    description:
      "Select a specific node on the currently open agent flow canvas and open its configuration panel.",
    inputSchema: z.object({
      nodeId: z.string().min(1).describe("The node ID to select on the canvas"),
    }),
  }),

  list_models: tool({
    description:
      "List available STT, LLM, TTS, or call extraction models with pricing (USD/min), latency (ms), quality score, and base call rates. Filter by language or provider, sort by cost/latency/score, or pass modelId to inspect supported languages and tunable parameters.",
    inputSchema: z.object({
      kind: z
        .enum(["stt", "llm", "tts", "call_extraction"])
        .describe("Model category to list"),
      provider: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe(
          "Optional provider filter (e.g. 'openai', 'cartesia', 'deepgram')"
        ),
      language: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe(
          "Optional language code filter for STT/TTS (e.g. 'en', 'es', 'fr')"
        ),
      sortBy: z
        .enum(["cost", "latency", "score"])
        .optional()
        .describe("Optional sort order (cheapest, fastest, or highest score)"),
      modelId: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe(
          "Optional full model ID (e.g. 'cartesia/sonic-3') to inspect its supported languages and tunable parameters"
        ),
    }),
    execute: (input) => listCatalogModels(input),
  }),

  list_voices: tool({
    description:
      "List available TTS voices for a specific TTS model, optionally filtered by language, gender, or search query (returns up to 25 matching voices).",
    inputSchema: z.object({
      modelId: z
        .string()
        .trim()
        .min(1)
        .describe(
          "Full TTS model ID (e.g. 'fishaudio/s3-pro', 'cartesia/sonic-3')"
        ),
      language: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe("Optional language code filter (e.g. 'en', 'es')"),
      gender: z
        .enum(["male", "female"])
        .optional()
        .describe("Optional voice gender filter"),
      query: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe(
          "Optional text filter matched against voice name, description, and tags"
        ),
    }),
    execute: (input) => listCatalogVoices(input),
  }),

  search_docs: tool({
    description:
      "Search the official Phoneflow documentation for guides, concepts, API details, SIP setup, and configuration help.",
    inputSchema: z.object({
      query: z.string().trim().min(1).describe("Search query for the docs"),
    }),
    execute: async ({ query }) => ({
      results: await searchDocs(query),
    }),
  }),
}
