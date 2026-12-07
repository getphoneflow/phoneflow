import type { stt } from "@livekit/agents"
import * as assemblyai from "@livekit/agents-plugin-assemblyai"
import * as cartesia from "@livekit/agents-plugin-cartesia"
import * as deepgram from "@livekit/agents-plugin-deepgram"
import * as elevenlabs from "@livekit/agents-plugin-elevenlabs"
import * as google from "@livekit/agents-plugin-google"
import * as inworld from "@livekit/agents-plugin-inworld"
import * as meta from "@livekit/agents-plugin-meta"
import * as mistralai from "@livekit/agents-plugin-mistralai"
import * as soniox from "@livekit/agents-plugin-soniox"
import * as xai from "@livekit/agents-plugin-xai"

import type { AgentConfig } from "@workspace/shared/api/agent-config/types"
import { env } from "@/lib/env"

export function STT(config: AgentConfig["stt"]): stt.STT {
  const slash = config.model.indexOf("/")
  if (slash === -1) {
    throw new Error(`Invalid STT model "${config.model}"`)
  }

  const provider = config.model.slice(0, slash)
  const model = config.model.slice(slash + 1)
  const language = config.language === "multi" ? undefined : config.language

  switch (provider) {
    case "assemblyai":
      return new assemblyai.STT({
        apiKey: env.ASSEMBLYAI_API_KEY,
        speechModel: model as assemblyai.STTModels,
        languageCodes:
          language && !model.startsWith("universal-streaming")
            ? [language]
            : undefined,
        keytermsPrompt: config.keyterms,
        prompt: config.prompt || undefined,
        mode: config.mode,
        vadThreshold: config.vadThreshold,
        minTurnSilence: config.minTurnSilence,
        maxTurnSilence: config.maxTurnSilence,
        endOfTurnConfidenceThreshold: config.endOfTurnConfidenceThreshold,
        agentContextCarryover: config.agentContextCarryover,
        voiceFocus: config.voiceFocus,
        voiceFocusThreshold: config.voiceFocusThreshold,
        speakerLabels: config.diarize,
      })
    case "cartesia":
      return new cartesia.STT({
        model,
        apiKey: env.CARTESIA_API_KEY,
        language,
      })
    case "deepgram":
      if (model.startsWith("flux-")) {
        return new deepgram.STTv2({
          model,
          apiKey: env.DEEPGRAM_API_KEY,
          language: config.language,
          keyterms: config.keyterms,
          eagerEotThreshold: config.eagerEotThreshold,
          eotThreshold: config.eotThreshold,
          eotTimeoutMs: config.eotTimeoutMs,
          mipOptOut: config.mipOptOut,
        })
      }
      return new deepgram.STT({
        model,
        apiKey: env.DEEPGRAM_API_KEY,
        language: config.language,
        keyterm: model.startsWith("nova-2") ? [] : config.keyterms,
        keywords: model.startsWith("nova-2")
          ? config.keyterms?.map((term) => [term, 1])
          : [],
        endpointing: config.endpointingMs,
        smartFormat: config.smartFormat,
        diarize: config.diarize,
        mipOptOut: config.mipOptOut,
      })
    case "elevenlabs":
      return new elevenlabs.STT({
        model,
        apiKey: env.ELEVEN_API_KEY,
        languageCode: language,
        keyterms: config.keyterms,
      })
    case "google":
      return new google.beta.GeminiSTT({
        model,
        apiKey: env.GOOGLE_API_KEY,
        language,
        customVocabulary: config.keyterms,
      })
    case "inworld":
      return new inworld.STT({
        model: config.model,
        apiKey: env.INWORLD_API_KEY,
        language,
        vadThreshold: config.vadThreshold,
        minEndOfTurnSilenceWhenConfident:
          config.minEndOfTurnSilenceWhenConfident,
        endOfTurnConfidenceThreshold: config.endOfTurnConfidenceThreshold,
        enableVoiceProfile: config.enableVoiceProfile,
        voiceProfileTopN: config.voiceProfileTopN,
      })
    case "meta":
      return new meta.STT({
        model,
        apiKey: env.META_API_KEY,
        keywords: config.keyterms,
      })
    case "mistral":
      return new mistralai.STT({
        model,
        apiKey: env.MISTRAL_API_KEY,
        language,
        contextBias: config.keyterms?.length ? config.keyterms : undefined,
      })
    case "soniox":
      return new soniox.STT({
        model,
        apiKey: env.SONIOX_API_KEY,
        languageHints: language ? [language] : undefined,
        languageHintsStrict: config.languageHintsStrict,
        context: config.keyterms?.length
          ? { terms: config.keyterms }
          : undefined,
        maxEndpointDelayMs: config.maxEndpointDelayMs,
        endpointLatencyAdjustmentLevel: config.endpointLatencyAdjustmentLevel,
        enableSpeakerDiarization: config.diarize,
      })
    case "xai":
      return new xai.STT({
        apiKey: env.XAI_API_KEY,
        language,
        endpointing: config.endpointingMs,
        enableDiarization: config.diarize,
        vadThreshold: config.vadThreshold,
        smartTurn: config.smartTurn,
        smartTurnTimeout: config.smartTurnTimeout,
        keyterm: config.keyterms,
      })
    default:
      throw new Error(`Unsupported STT provider: ${provider}`)
  }
}
