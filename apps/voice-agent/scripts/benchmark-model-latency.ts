import {
  ChatContext,
  hasResponse,
  initializeLogger,
  stt as sttNamespace,
  tts as ttsNamespace,
} from "@livekit/agents"
import * as silero from "@livekit/agents-plugin-silero"
import { AudioFrame } from "@livekit/rtc-node"

import { getModels, getVoices } from "@workspace/shared/models/helpers"
import { buildModelConfig } from "@workspace/shared/models/parameters"
import "@/lib/env"
import { LLM } from "@/providers/llm"
import { STT } from "@/providers/stt"
import { TTS } from "@/providers/tts"

const TIMEOUT_MS = 10_000
const CONN_OPTIONS = { maxRetry: 0, retryIntervalMs: 0, timeoutMs: TIMEOUT_MS }
const FILTERS = process.argv.slice(2)

initializeLogger({ pretty: false, level: "error" })

async function benchLlm(model: string) {
  const llm = LLM(buildModelConfig("llm", model, {}))
  const chatCtx = new ChatContext()
  chatCtx.addMessage({ role: "user", content: "Reply with one word: OK" })

  const start = performance.now()
  try {
    for await (const chunk of llm.chat({
      chatCtx,
      connOptions: CONN_OPTIONS,
    })) {
      if (hasResponse(chunk)) return performance.now() - start
    }
    throw new Error("empty response")
  } finally {
    await llm.aclose()
  }
}

async function benchTts(model: string) {
  const voice = getVoices(model).find((voice) =>
    voice.languages.some((language) => language.startsWith("en"))
  )?.id
  const tts = TTS(buildModelConfig("tts", model, { voice }))
  const text = "Hello, how can I help you today?"

  const start = performance.now()
  let latencyMs: number | undefined
  const frames: AudioFrame[] = []
  try {
    const stream = tts.capabilities.streaming
      ? tts.stream({ connOptions: CONN_OPTIONS })
      : tts.synthesize(text, CONN_OPTIONS)
    if (stream instanceof ttsNamespace.SynthesizeStream) {
      stream.pushText(text)
      stream.endInput()
    }
    for await (const event of stream) {
      if (event === ttsNamespace.SynthesizeStream.END_OF_STREAM) break
      latencyMs ??= performance.now() - start
      frames.push(event.frame)
    }
    if (latencyMs === undefined) throw new Error("empty audio")
    return { latencyMs, frames }
  } finally {
    await tts.close()
  }
}

async function benchStt(model: string, frames: AudioFrame[]) {
  const provider = STT(buildModelConfig("stt", model, {}))
  const stt = provider.capabilities.streaming
    ? provider
    : new sttNamespace.StreamAdapter(provider, await silero.VAD.load())
  const stream = stt.stream({ connOptions: CONN_OPTIONS })
  for (const frame of frames) stream.pushFrame(frame)
  stream.flush()

  const { sampleRate, channels } = frames[0]
  const samples = sampleRate / 50
  const silence = new AudioFrame(
    new Int16Array(samples * channels),
    sampleRate,
    channels,
    samples
  )
  const interval = setInterval(() => stream.pushFrame(silence), 20)

  const start = performance.now()
  try {
    for await (const event of stream) {
      if (
        event.type === sttNamespace.SpeechEventType.FINAL_TRANSCRIPT &&
        event.alternatives?.[0]?.text.trim()
      ) {
        return performance.now() - start
      }
    }
    throw new Error("no final transcript")
  } finally {
    clearInterval(interval)
    stream.close()
    await stt.close()
  }
}

function withTimeout<T>(promise: Promise<T>) {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS)
    ),
  ])
}

function selected(model: string) {
  return (
    FILTERS.length === 0 || FILTERS.some((filter) => model.includes(filter))
  )
}

async function report(model: string, latency: () => Promise<number>) {
  try {
    console.log(`${model}: ${Math.round(await withTimeout(latency()))}ms`)
  } catch (error) {
    console.log(`${model}: ${error instanceof Error ? error.message : error}`)
  }
}

console.log("=== LLM ===")
for (const { id } of getModels("llm").filter(({ id }) => selected(id))) {
  await report(id, () => benchLlm(id))
}

let sample: AudioFrame[] | undefined
console.log("\n=== TTS ===")
for (const { id } of getModels("tts")) {
  if (!selected(id) && sample) continue
  await report(id, async () => {
    const { latencyMs, frames } = await benchTts(id)
    sample ??= frames
    return latencyMs
  })
}

console.log("\n=== STT ===")
for (const { id } of getModels("stt").filter(({ id }) => selected(id))) {
  await report(id, () => {
    if (!sample) throw new Error("no sample audio")
    return benchStt(id, sample)
  })
}

process.exit(0)
