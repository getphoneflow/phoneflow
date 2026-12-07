import type { tts } from "@livekit/agents"
import * as cartesia from "@livekit/agents-plugin-cartesia"
import * as deepgram from "@livekit/agents-plugin-deepgram"
import * as elevenlabs from "@livekit/agents-plugin-elevenlabs"
import * as fishaudio from "@livekit/agents-plugin-fishaudio"
import * as google from "@livekit/agents-plugin-google"
import * as inworld from "@livekit/agents-plugin-inworld"
import * as mistralai from "@livekit/agents-plugin-mistralai"
import * as rime from "@livekit/agents-plugin-rime"
import * as soniox from "@livekit/agents-plugin-soniox"
import * as xai from "@livekit/agents-plugin-xai"

import type { AgentConfig } from "@workspace/shared/api/agent-config/types"
import { env } from "@/lib/env"

export function TTS(config: AgentConfig["tts"]): tts.TTS {
  const slash = config.model.indexOf("/")
  if (slash === -1) {
    throw new Error(`Invalid TTS model "${config.model}"`)
  }

  const provider = config.model.slice(0, slash)
  const model = config.model.slice(slash + 1)

  switch (provider) {
    case "cartesia":
      return new cartesia.TTS({
        model,
        voice: config.voice,
        language: config.language,
        speed: config.speed,
        volume: config.volume,
        emotion: config.emotion,
        apiKey: env.CARTESIA_API_KEY,
      })
    case "deepgram":
      if (model === "flux") {
        return new deepgram.TTSv2({
          model: config.voice,
          speed: config.speed,
          mipOptOut: config.mipOptOut,
          apiKey: env.DEEPGRAM_API_KEY,
        })
      }
      return new deepgram.TTS({
        model: config.voice,
        speed: config.speed,
        mipOptOut: config.mipOptOut,
        apiKey: env.DEEPGRAM_API_KEY,
      })
    case "elevenlabs":
      return new elevenlabs.TTS({
        model,
        voiceId: config.voice,
        language: config.language,
        voiceSettings: {
          stability: config.stability ?? 0.5,
          similarity_boost: config.similarityBoost ?? 0.75,
          style: config.style,
          speed: config.speed,
          use_speaker_boost: config.speakerBoost,
        },
        apiKey: env.ELEVEN_API_KEY,
      })
    case "fishaudio":
      return new fishaudio.TTS({
        model,
        voiceId: config.voice,
        latencyMode: config.latencyMode,
        speed: config.speed,
        volume: config.volume,
        temperature: config.temperature,
        topP: config.topP,
        apiKey: env.FISHAUDIO_API_KEY,
      })
    case "google":
      return new google.beta.TTS({
        model,
        voiceName: config.voice,
        instructions: config.instructions || undefined,
        apiKey: env.GOOGLE_API_KEY,
      })
    case "inworld":
      return new inworld.TTS({
        model,
        voice: config.voice,
        language: config.language,
        speakingRate: config.speed,
        temperature: config.temperature,
        apiKey: env.INWORLD_API_KEY,
      })
    case "mistral":
      return new mistralai.TTS({
        model,
        voice: config.voice,
        apiKey: env.MISTRAL_API_KEY,
      })
    case "rime":
      return new rime.TTS({
        modelId: model,
        speaker: config.voice,
        lang: config.language,
        speedAlpha: config.speedAlpha,
        apiKey: env.RIME_API_KEY,
      })
    case "soniox":
      return new soniox.TTS({
        model,
        voice: config.voice,
        language: config.language,
        speed: config.speed,
        apiKey: env.SONIOX_API_KEY,
      })
    case "xai":
      return new xai.TTS({
        voice: config.voice,
        language: config.language,
        speed: config.speed,
        apiKey: env.XAI_API_KEY,
      })
    default:
      throw new Error(`Unsupported TTS provider: ${provider}`)
  }
}
