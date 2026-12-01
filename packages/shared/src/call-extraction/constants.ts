export const CALL_EXTRACTION_MODELS = {
  "openai/gpt-5.4-mini": {
    name: "GPT-5.4 mini",
    usdPerMinute: 0.003,
  },
  "openai/gpt-5.4-nano": {
    name: "GPT-5.4 nano",
    usdPerMinute: 0.001,
  },
  "openai/gpt-5.4": {
    name: "GPT-5.4",
    usdPerMinute: 0.01,
  },
  "openai/gpt-5.6-luna": {
    name: "GPT-5.6 Luna",
    usdPerMinute: 0.002,
  },
}

export type CallExtractionModel = keyof typeof CALL_EXTRACTION_MODELS

export const CALL_EXTRACTION_MODEL_IDS = Object.keys(
  CALL_EXTRACTION_MODELS
) as CallExtractionModel[]

export const DEFAULT_CALL_EXTRACTION_MODEL: CallExtractionModel =
  "openai/gpt-5.4-mini"
