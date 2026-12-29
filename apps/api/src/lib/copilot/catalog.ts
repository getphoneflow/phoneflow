import { CALL_EXTRACTION_MODELS } from "@workspace/shared/call-extraction/models"
import {
  PLATFORM_USD_PER_MINUTE,
  TELEPHONY_USD_PER_MINUTE,
} from "@workspace/shared/constants/rates"
import {
  getModelLanguages,
  getModels,
  getVoices,
} from "@workspace/shared/models/helpers"
import { getModelParameters } from "@workspace/shared/models/parameters"

const MAX_VOICES_RESULTS = 25

function matchesLanguage(languages: readonly string[], query: string) {
  const normalized = query.toLowerCase()
  return languages.some((lang) => {
    const value = lang.toLowerCase()
    return (
      value === normalized ||
      value === "multi" ||
      value.startsWith(`${normalized}-`)
    )
  })
}

export function listCatalogModels({
  kind,
  provider,
  language,
  sortBy,
  modelId,
}: {
  kind: "stt" | "llm" | "tts" | "call_extraction"
  provider?: string
  language?: string
  sortBy?: "cost" | "latency" | "score"
  modelId?: string
}) {
  if (kind === "call_extraction") {
    let models = Object.entries(CALL_EXTRACTION_MODELS).map(([id, model]) => ({
      id,
      name: model.name,
      provider: id.split("/")[0],
      usdPerMinute: model.usdPerMinute,
    }))

    if (modelId) {
      models = models.filter((m) => m.id === modelId)
    }
    if (provider) {
      const q = provider.toLowerCase()
      models = models.filter((m) => m.provider.toLowerCase().includes(q))
    }
    if (sortBy === "cost") {
      models.sort((a, b) => a.usdPerMinute - b.usdPerMinute)
    }

    return { kind, models }
  }

  let models = getModels(kind).map((model) => {
    const params = getModelParameters(kind, model.id)
    const languages = getModelLanguages(kind, model.id)
    return {
      id: model.id,
      name: model.name,
      providerId: model.providerId,
      provider: model.providerName,
      usdPerMinute: model.usdPerMinute,
      latencyMs: model.latencyMs,
      score: model.score,
      ...(kind === "stt" ? { turnTaking: params?.turnTaking ?? false } : {}),
      languages,
      parameters: params?.parameters,
    }
  })

  if (modelId) {
    models = models.filter((m) => m.id === modelId)
  }
  if (provider) {
    const q = provider.toLowerCase()
    models = models.filter(
      (m) =>
        m.providerId.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q)
    )
  }
  if (language) {
    models = models.filter((m) => matchesLanguage(m.languages, language))
  }

  if (sortBy === "cost") {
    models.sort((a, b) => a.usdPerMinute - b.usdPerMinute)
  } else if (sortBy === "latency") {
    models.sort((a, b) => a.latencyMs - b.latencyMs)
  } else if (sortBy === "score") {
    models.sort((a, b) => b.score - a.score)
  }

  return {
    kind,
    baseRates: {
      platformUsdPerMinute: PLATFORM_USD_PER_MINUTE,
      telephonyUsdPerMinute: TELEPHONY_USD_PER_MINUTE,
    },
    models: models.map(({ providerId: _, languages, parameters, ...rest }) => ({
      ...rest,
      ...(modelId
        ? {
            ...(languages.length > 0 ? { languages } : {}),
            parameters,
          }
        : {}),
    })),
  }
}

export function listCatalogVoices({
  modelId,
  language,
  gender,
  query,
}: {
  modelId: string
  language?: string
  gender?: "male" | "female"
  query?: string
}) {
  let voices = getVoices(modelId)

  if (gender) {
    voices = voices.filter((voice) => voice.gender === gender)
  }
  if (language) {
    voices = voices.filter((voice) =>
      matchesLanguage(voice.languages, language)
    )
  }
  if (query) {
    const q = query.toLowerCase()
    voices = voices.filter(
      (voice) =>
        voice.name.toLowerCase().includes(q) ||
        voice.description.toLowerCase().includes(q) ||
        voice.tags.some((tag) => tag.toLowerCase().includes(q))
    )
  }

  return {
    modelId,
    total: voices.length,
    voices: voices.slice(0, MAX_VOICES_RESULTS),
  }
}
