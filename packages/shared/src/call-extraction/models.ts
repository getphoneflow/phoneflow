export const CALL_EXTRACTION_MODELS = {
  "openai/gpt-5.5": {
    name: "GPT-5.5",
    usdPerMinute: 0.02,
  },
  "openai/gpt-5.4": {
    name: "GPT-5.4",
    usdPerMinute: 0.01,
  },
  "openai/gpt-5.4-mini": {
    name: "GPT-5.4 mini",
    usdPerMinute: 0.003,
  },
  "openai/gpt-5.4-nano": {
    name: "GPT-5.4 nano",
    usdPerMinute: 0.001,
  },
  "openai/gpt-5.6-luna": {
    name: "GPT-5.6 Luna",
    usdPerMinute: 0.002,
  },
  "anthropic/claude-opus-5-5": {
    name: "Claude Opus 5.5",
    usdPerMinute: 0.016,
  },
  "anthropic/claude-sonnet-5-5": {
    name: "Claude Sonnet 5.5",
    usdPerMinute: 0.008,
  },
  "anthropic/claude-haiku-5-5": {
    name: "Claude Haiku 5.5",
    usdPerMinute: 0.001,
  },
  "anthropic/claude-haiku-4-5": {
    name: "Claude Haiku 4.5",
    usdPerMinute: 0.004,
  },
  "google/gemini-3.1-pro-preview": {
    name: "Gemini 3.1 Pro",
    usdPerMinute: 0.008,
  },
  "google/gemini-3.5-flash": {
    name: "Gemini 3.5 Flash",
    usdPerMinute: 0.006,
  },
  "google/gemini-3-flash-preview": {
    name: "Gemini 3 Flash",
    usdPerMinute: 0.002,
  },
  "google/gemini-3.1-flash-lite": {
    name: "Gemini 3.1 Flash Lite",
    usdPerMinute: 0.001,
  },
  "deepseek/deepseek-v4-pro": {
    name: "DeepSeek V4 Pro",
    usdPerMinute: 0.004,
  },
  "deepseek/deepseek-v4-flash": {
    name: "DeepSeek V4 Flash",
    usdPerMinute: 0.001,
  },
}

export type CallExtractionModel = keyof typeof CALL_EXTRACTION_MODELS

export const CALL_EXTRACTION_MODEL_IDS = Object.keys(
  CALL_EXTRACTION_MODELS
) as CallExtractionModel[]

export const DEFAULT_CALL_EXTRACTION_MODEL: CallExtractionModel =
  "openai/gpt-5.4-mini"
