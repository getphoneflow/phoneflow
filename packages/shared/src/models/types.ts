export type ModelKind = "stt" | "llm" | "tts"

export type SttConfig = {
  model: string
  language?: string
  keyterms?: string[]
  prompt?: string
  mode?: "min_latency" | "balanced" | "max_accuracy"
  endpointingMs?: number
  maxEndpointDelayMs?: number
  endpointLatencyAdjustmentLevel?: number
  vadThreshold?: number
  eagerEotThreshold?: number
  eotThreshold?: number
  eotTimeoutMs?: number
  minTurnSilence?: number
  maxTurnSilence?: number
  endOfTurnConfidenceThreshold?: number
  minEndOfTurnSilenceWhenConfident?: number
  smartTurn?: number
  smartTurnTimeout?: number
  agentContextCarryover?: boolean
  voiceFocus?: "near-field" | "far-field"
  voiceFocusThreshold?: number
  enableVoiceProfile?: boolean
  voiceProfileTopN?: number
  diarize?: boolean
  languageHintsStrict?: boolean
  smartFormat?: boolean
  mipOptOut?: boolean
}

export type LlmConfig = {
  model: string
  baseUrl?: string
  modelId?: string
  apiKey?: string
  temperature?: number

  maxTokens?: number
  reasoningEffort?:
    | "none"
    | "minimal"
    | "low"
    | "medium"
    | "high"
    | "xhigh"
    | "max"
  toolChoice?: "auto" | "none" | "required"
}

export type TtsConfig = {
  model: string
  voice: string
  language?: string
  instructions?: string
  speed?: number
  speedAlpha?: number
  volume?: number
  emotion?: string[]
  stability?: number
  similarityBoost?: number
  style?: number
  speakerBoost?: boolean
  temperature?: number
  topP?: number
  latencyMode?: "normal" | "balanced" | "low"
  mipOptOut?: boolean
}

export type ModelConfig = {
  stt: SttConfig
  llm: LlmConfig
  tts: TtsConfig
}

export type ParameterKey<Kind extends ModelKind> = Exclude<
  keyof ModelConfig[Kind],
  "model" | "voice"
>

export type EnumParameter<Value extends string = string> = {
  type: "enum"
  default: Value
  options?: readonly Value[]
}

export type NumberParameter = {
  type: "number" | "integer"
  default: number
  min?: number
  max?: number
  step?: number
}

export type BooleanParameter = {
  type: "boolean"
  default: boolean
}

export type StringsParameter = {
  type: "strings"
  default: readonly string[]
}

export type TextParameter = {
  type: "text"
  default: string
  input?: "textarea" | "text" | "url" | "password"
  required?: boolean
}

export type Parameter =
  | EnumParameter
  | NumberParameter
  | BooleanParameter
  | StringsParameter
  | TextParameter

export type CatalogParameters<Config> = {
  [Key in Exclude<keyof Config, "model" | "voice">]?:
    | (Config[Key] extends boolean | undefined
        ? BooleanParameter
        : Config[Key] extends number | undefined
          ? NumberParameter
          : Config[Key] extends string[] | undefined
            ? StringsParameter
            : string extends Config[Key]
              ? EnumParameter | TextParameter
              : EnumParameter<Exclude<Config[Key], undefined> & string>)
    | null
}

type AnyCatalogParameters = Partial<Record<string, Parameter | null>>

export type CatalogModel<Params = AnyCatalogParameters> = {
  name: string
  languages?: readonly string[]
  usdPerMinute: number
  latencyMs: number
  score: number
  turnTaking?: boolean
  parameters?: Params
}

export type CatalogProvider<Params = AnyCatalogParameters> = {
  name: string
  turnTaking?: boolean
  parameters: Params
  models: Record<string, CatalogModel<Params>>
}

export type ModelsCatalog = {
  stt: Record<string, CatalogProvider<CatalogParameters<SttConfig>>>
  llm: Record<string, CatalogProvider<CatalogParameters<LlmConfig>>>
  tts: Record<string, CatalogProvider<CatalogParameters<TtsConfig>>>
}
