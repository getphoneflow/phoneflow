import { cn } from "cn"
import { ServerIcon } from "lucide-react"
import type { ComponentType, SVGProps } from "react"

import { AnthropicIcon } from "@/components/logos/anthropic"
import { AssemblyIcon } from "@/components/logos/assembly"
import { BasetenIcon } from "@/components/logos/baseten"
import { CartesiaIcon } from "@/components/logos/cartesia"
import { CerebrasIcon } from "@/components/logos/cerebras"
import { CloudflareIcon } from "@/components/logos/cloudflare"
import { DeepgramIcon } from "@/components/logos/deepgram"
import { DeepinfraIcon } from "@/components/logos/deepinfra"
import { DeepSeekIcon } from "@/components/logos/deepseek"
import { ElevenLabsIcon } from "@/components/logos/elevenlabs"
import { FireworksIcon } from "@/components/logos/fireworks"
import { FishAudioIcon } from "@/components/logos/fishaudio"
import { GeminiIcon } from "@/components/logos/gemini"
import { GroqIcon } from "@/components/logos/groq"
import { HopperIcon } from "@/components/logos/hopper"
import { InworldIcon } from "@/components/logos/inworld"
import { MetaIcon } from "@/components/logos/meta"
import { MistralIcon } from "@/components/logos/mistral"
import { OpenAIIcon } from "@/components/logos/openai"
import { RimeIcon } from "@/components/logos/rime"
import { SonioxIcon } from "@/components/logos/sonoix"
import { TogetherIcon } from "@/components/logos/together"
import { WaferIcon } from "@/components/logos/wafer"
import { XaiIcon } from "@/components/logos/xai"

const PROVIDER_ICONS: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
  anthropic: AnthropicIcon,
  assemblyai: AssemblyIcon,
  baseten: BasetenIcon,
  cartesia: CartesiaIcon,
  cerebras: CerebrasIcon,
  cloudflare: CloudflareIcon,
  custom: ServerIcon,
  deepgram: DeepgramIcon,
  deepinfra: DeepinfraIcon,
  deepseek: DeepSeekIcon,
  elevenlabs: ElevenLabsIcon,
  fireworks: FireworksIcon,
  fishaudio: FishAudioIcon,
  google: GeminiIcon,
  groq: GroqIcon,
  hopper: HopperIcon,
  inworld: InworldIcon,
  meta: MetaIcon,
  mistral: MistralIcon,
  openai: OpenAIIcon,
  rime: RimeIcon,
  soniox: SonioxIcon,
  together: TogetherIcon,
  wafer: WaferIcon,
  xai: XaiIcon,
}

export function ProviderIcon({
  providerId,
  className,
}: {
  providerId: string
  className?: string
}) {
  const Icon = PROVIDER_ICONS[providerId]

  return (
    <Icon aria-hidden className={cn("size-5 text-foreground", className)} />
  )
}
