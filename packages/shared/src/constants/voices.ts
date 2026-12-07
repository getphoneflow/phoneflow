import { cartesiaVoices } from "./cartesia-voices"
import { deepgramAura2Voices, deepgramFluxVoices } from "./deepgram-voices"
import { elevenlabsVoices } from "./elevenlabs-voices"
import { fishaudioVoices } from "./fishaudio-voices"
import { geminiVoices } from "./gemini-voices"
import { inworldVoices } from "./inworld-voices"
import { mistralVoices } from "./mistral-voices"
import { rimeCodaVoices, rimeMistV3Voices } from "./rime-voices"
import { sonioxVoices } from "./soniox-voices"
import { xaiVoices } from "./xai-voices"

export const VOICES = {
  cartesia: {
    "sonic-3": cartesiaVoices,
    "sonic-3.5": cartesiaVoices,
    "sonic-3.6": cartesiaVoices,
    "sonic-preview": cartesiaVoices,
  },
  deepgram: {
    "aura-2": deepgramAura2Voices,
    flux: deepgramFluxVoices,
  },
  elevenlabs: {
    eleven_v4: elevenlabsVoices,
    eleven_v4_turbo: elevenlabsVoices,
    eleven_v3: elevenlabsVoices,
    eleven_v3_conversational: elevenlabsVoices,
    eleven_flash_v2_5: elevenlabsVoices,
    eleven_flash_v2: elevenlabsVoices,
    eleven_multilingual_v2: elevenlabsVoices,
  },
  fishaudio: {
    "s3-pro": fishaudioVoices,
    "s2-pro": fishaudioVoices,
    "s2.1-pro": fishaudioVoices,
    "drama-3": fishaudioVoices,
  },
  google: {
    "gemini-3.8-flash-tts": geminiVoices,
    "gemini-3.8-flash-lite-tts": geminiVoices,
  },
  inworld: {
    "inworld-tts-2": inworldVoices,
    "inworld-tts-2-flash": inworldVoices,
  },
  mistral: {
    "voxtral-mini-tts-latest": mistralVoices,
  },
  rime: {
    coda: rimeCodaVoices,
    mistv3: rimeMistV3Voices,
  },
  soniox: {
    "tts-rt-v2": sonioxVoices,
  },
  xai: {
    "tts-1": xaiVoices,
  },
}
