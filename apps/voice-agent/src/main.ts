import { fileURLToPath } from "node:url"
import {
  cli,
  defineAgent,
  type JobContext,
  type JobProcess,
  ServerOptions,
  voice,
  waitForParticipantAttribute,
} from "@livekit/agents"
import * as silero from "@livekit/agents-plugin-silero"

import { completeCallRequestSchema } from "@workspace/shared/api/calls/schemas"
import { BACKGROUND_AUDIO } from "@workspace/shared/constants/background-audio"
import { FlowAgent } from "@/flow/agent"
import { buildFlowGraph } from "@/flow/builder"
import { createVariables } from "@/flow/variables"
import {
  completeCall,
  parseDispatchMetadata,
  recordUnansweredCall,
  startCall,
} from "@/lib/calls"
import { env } from "@/lib/env"
import { setupTracing } from "@/lib/tracing"
import { Transcript } from "@/lib/transcript"
import { LLM } from "@/providers/llm"
import { STT } from "@/providers/stt"
import { TTS } from "@/providers/tts"

const RING_DURATION_MS = 45_000

export default defineAgent({
  prewarm: async (proc: JobProcess) => {
    proc.userData.vad = await silero.VAD.load()
  },
  entry: async (ctx: JobContext) => {
    await ctx.connect()

    const metadata = parseDispatchMetadata(ctx.job.metadata)
    const participant = await ctx.waitForParticipant()
    const livekitRoomName = ctx.room.name ?? ""

    if (metadata.direction === "outbound") {
      try {
        await waitForParticipantAttribute({
          room: ctx.room,
          identity: participant.identity,
          attribute: "sip.callStatus",
          value: "active",
          signal: AbortSignal.timeout(
            metadata.ringDurationMs ?? RING_DURATION_MS
          ),
        })
      } catch {
        await ctx.deleteRoom()
        await recordUnansweredCall(metadata, livekitRoomName)
        return
      }
    }

    const { callId, config, sip, organizationId } = await startCall(
      participant.attributes,
      metadata,
      livekitRoomName
    )

    const traceProvider = setupTracing({
      "gen_ai.conversation.id": callId,
      "app.call_id": callId,
      "app.call_direction": metadata.direction ?? "web",
      "app.organization_id": organizationId,
      "app.agent_id": metadata.agentId ?? participant.attributes.agent_id,
    })

    if (traceProvider) {
      ctx.addShutdownCallback(async () => {
        await traceProvider.shutdown()
      })
    }

    const flowGraph = buildFlowGraph(config)
    const variables = createVariables({
      timezone: config.timezone,
      direction: metadata.direction,
      fromNumber: metadata.fromNumber,
      toNumber: metadata.toNumber,
      sipPhoneNumber: participant.attributes["sip.phoneNumber"],
      trunkPhoneNumber: participant.attributes["sip.trunkPhoneNumber"],
      variableValues: participant.attributes.variable_values,
      defaults: config.dynamicVariables,
    })

    const turn = config.turnHandling
    const session = new voice.AgentSession({
      vad: ctx.proc.userData.vad as silero.VAD,
      stt: STT(config.stt),
      llm: LLM(config.llm),
      tts: TTS(config.tts),
      userAwayTimeout: config.call.idleTimeoutSec,
      turnHandling: {
        turnDetection: turn.turnDetection,
        endpointing: turn.endpointing,
        preemptiveGeneration: turn.preemptiveGeneration,
        interruption: {
          ...turn.interruption,
          mode: "vad",
        },
      },
    })

    setTimeout(
      () => session.shutdown({ reason: "max_duration" }),
      config.call.maxDurationSec * 1000
    )

    let idleCount = 0
    let silenceTimer = setTimeout(
      () => session.shutdown({ reason: "silence_timeout" }),
      config.call.endOnSilenceSec * 1000
    )
    const transcript = new Transcript(ctx.room)

    session.on(voice.AgentSessionEventTypes.UserStateChanged, async (event) => {
      if (event.newState === "speaking") {
        idleCount = 0
        clearTimeout(silenceTimer)
        silenceTimer = setTimeout(
          () => session.shutdown({ reason: "silence_timeout" }),
          config.call.endOnSilenceSec * 1000
        )
        return
      }

      if (event.newState !== "away") return
      if (idleCount >= config.call.maxIdleMessages) return

      idleCount += 1
      await session.generateReply({ userInput: "..." }).waitForPlayout()
      session._updateUserState("listening")
    })

    session.on(voice.AgentSessionEventTypes.FunctionToolsExecuted, (event) =>
      transcript.onToolsExecuted(event)
    )

    ctx.room.on("participantDisconnected", (remoteParticipant) => {
      if (remoteParticipant.identity === participant.identity) {
        session.shutdown({ reason: "user_hangup", drain: false })
      }
    })

    session.on(voice.AgentSessionEventTypes.Close, async (event) => {
      const reason = completeCallRequestSchema.shape.endReason.safeParse(
        event.reason
      )
      const endReason = reason.success ? reason.data : "error"

      await completeCall({
        callId,
        endReason,
        transcript: transcript.build(session.history),
        variables: variables.snapshot(),
      })

      if (endReason === "transferred") {
        ctx.shutdown()
      } else {
        await ctx.deleteRoom()
      }
    })

    await session.start({
      agent: new FlowAgent(
        flowGraph,
        variables,
        sip,
        ctx.room,
        organizationId,
        transcript
      ),
      room: ctx.room,
      inputOptions: { closeOnDisconnect: false },
      record: false,
    })

    if (config.backgroundAudio) {
      const backgroundAudio = new voice.BackgroundAudioPlayer({
        ambientSound: {
          source: BACKGROUND_AUDIO[config.backgroundAudio.sound].source,
          volume: config.backgroundAudio.volume,
        },
      })

      await backgroundAudio.start({ room: ctx.room, agentSession: session })
    }
  },
})

cli.runApp(
  new ServerOptions({
    agent: fileURLToPath(import.meta.url),
    agentName: env.LIVEKIT_AGENT_NAME,
    apiKey: env.LIVEKIT_API_KEY,
    apiSecret: env.LIVEKIT_API_SECRET,
    wsURL: env.LIVEKIT_URL,
  })
)
