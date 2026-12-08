import type { llm } from "@livekit/agents"
import * as anthropic from "@livekit/agents-plugin-anthropic"
import * as cerebras from "@livekit/agents-plugin-cerebras"
import * as google from "@livekit/agents-plugin-google"
import * as mistralai from "@livekit/agents-plugin-mistralai"
import * as openai from "@livekit/agents-plugin-openai"

import type { AgentConfig } from "@workspace/shared/api/agent-config/types"
import { env } from "@/lib/env"

export function LLM(config: AgentConfig["llm"]): llm.LLM {
  const slash = config.model.indexOf("/")
  if (slash === -1) {
    throw new Error(`Invalid LLM model "${config.model}"`)
  }

  const provider = config.model.slice(0, slash)
  const model = config.model.slice(slash + 1)

  switch (provider) {
    case "anthropic":
      return new anthropic.LLM({
        model,
        apiKey: env.ANTHROPIC_API_KEY,
        temperature: config.temperature,
        maxTokens: config.maxTokens,
        toolChoice: config.toolChoice,
      })
    case "baseten":
      return new openai.LLM({
        model,
        apiKey: env.BASETEN_API_KEY,
        baseURL: "https://inference.baseten.co/v1",
        temperature: config.temperature,
        maxCompletionTokens: config.maxTokens,
        reasoningEffort: config.reasoningEffort as openai.ReasoningEffort,
        toolChoice: config.toolChoice,
      })
    case "cerebras":
      return new cerebras.LLM({
        model,
        apiKey: env.CEREBRAS_API_KEY,
        temperature: config.temperature,
        toolChoice: config.toolChoice,
      })
    case "cloudflare":
      return new openai.LLM({
        model,
        apiKey: env.CLOUDFLARE_API_TOKEN,
        baseURL: `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/v1`,
        temperature: config.temperature,
        maxCompletionTokens: config.maxTokens,
        reasoningEffort: config.reasoningEffort as openai.ReasoningEffort,
        toolChoice: config.toolChoice,
      })
    case "custom":
      return new openai.LLM({
        model: config.modelId,
        baseURL: config.baseUrl,
        apiKey: config.apiKey || "none",
        temperature: config.temperature,
        maxCompletionTokens: config.maxTokens,
        toolChoice: config.toolChoice,
      })
    case "deepinfra":
      return new openai.LLM({
        model,
        apiKey: env.DEEPINFRA_API_KEY,
        baseURL: "https://api.deepinfra.com/v1/openai",
        temperature: config.temperature,
        maxCompletionTokens: config.maxTokens,
        reasoningEffort: config.reasoningEffort as openai.ReasoningEffort,
        toolChoice: config.toolChoice,
        serviceTier: "priority",
      })
    case "deepseek":
      return openai.LLM.withDeepSeek({
        model,
        apiKey: env.DEEPSEEK_API_KEY,
        temperature: config.temperature,
        // @ts-expect-error withDeepSeek forwards every LLMOptions field but types only a few
        maxCompletionTokens: config.maxTokens,
        toolChoice: config.toolChoice,
      })
    case "fireworks":
      return openai.LLM.withFireworks({
        model,
        apiKey: env.FIREWORKS_API_KEY,
        temperature: config.temperature,
        maxCompletionTokens: config.maxTokens,
        reasoningEffort: config.reasoningEffort as openai.ReasoningEffort,
        toolChoice: config.toolChoice,
        serviceTier: "priority",
      })
    case "google":
      return new google.LLM({
        model,
        apiKey: env.GOOGLE_API_KEY,
        temperature: config.temperature,
        maxOutputTokens: config.maxTokens,
        thinkingConfig: config.reasoningEffort
          ? {
              thinkingLevel: config.reasoningEffort as NonNullable<
                google.LLMOptions["thinkingConfig"]
              >["thinkingLevel"],
            }
          : undefined,
        toolChoice: config.toolChoice,
      })
    case "groq":
      return openai.LLM.withGroq({
        model,
        apiKey: env.GROQ_API_KEY,
        temperature: config.temperature,
        // @ts-expect-error withGroq forwards every LLMOptions field but types only a few
        maxCompletionTokens: config.maxTokens,
        reasoningEffort: config.reasoningEffort,
        toolChoice: config.toolChoice,
      })
    case "hopper":
      return new openai.LLM({
        model,
        apiKey: env.HOPPER_API_KEY,
        baseURL: "https://api.withhopper.com/v1",
        temperature: config.temperature,
        maxCompletionTokens: config.maxTokens,
        reasoningEffort: config.reasoningEffort as openai.ReasoningEffort,
        toolChoice: config.toolChoice,
      })
    case "meta":
      return new openai.LLM({
        model,
        apiKey: env.META_API_KEY,
        baseURL: "https://api.meta.ai/v1",
        temperature: config.temperature,
        maxCompletionTokens: config.maxTokens,
        reasoningEffort: config.reasoningEffort as openai.ReasoningEffort,
        toolChoice: config.toolChoice,
      })
    case "mistral":
      return new mistralai.LLM({
        model,
        apiKey: env.MISTRAL_API_KEY,
        temperature: config.temperature,
        maxCompletionTokens: config.maxTokens,
        toolChoice: config.toolChoice,
      })
    case "openai":
      return new openai.responses.LLM({
        model: model.split(":")[0],
        apiKey: env.OPENAI_API_KEY,
        temperature: config.temperature,
        maxOutputTokens: config.maxTokens,
        reasoning: config.reasoningEffort
          ? { effort: config.reasoningEffort as openai.ReasoningEffort }
          : undefined,
        toolChoice: config.toolChoice,
        serviceTier: model.split(":")[1],
      })
    case "together":
      return openai.LLM.withTogether({
        model,
        apiKey: env.TOGETHER_API_KEY,
        temperature: config.temperature,
        // @ts-expect-error withTogether forwards every LLMOptions field but types only a few
        maxCompletionTokens: config.maxTokens,
        reasoningEffort: config.reasoningEffort,
        toolChoice: config.toolChoice,
      })
    case "wafer":
      return new openai.LLM({
        model,
        apiKey: env.WAFER_API_KEY,
        baseURL: "https://pass.wafer.ai/v1",
        temperature: config.temperature,
        maxCompletionTokens: config.maxTokens,
        reasoningEffort: config.reasoningEffort as openai.ReasoningEffort,
        toolChoice: config.toolChoice,
      })
    case "xai":
      return openai.LLM.withXAI({
        model,
        apiKey: env.XAI_API_KEY,
        temperature: config.temperature,
        // @ts-expect-error withXAI forwards every LLMOptions field but types only a few
        maxCompletionTokens: config.maxTokens,
        toolChoice: config.toolChoice,
      })
    default:
      throw new Error(`Unsupported LLM provider: ${provider}`)
  }
}
