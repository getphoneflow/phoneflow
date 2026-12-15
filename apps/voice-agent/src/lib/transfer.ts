import { SIPOutboundConfig } from "@livekit/protocol"
import { SipClient } from "livekit-server-sdk"

import type { CallSipConnection } from "@workspace/shared/api/calls/types"
import { env } from "@/lib/env"

export async function transferCall(
  sip: CallSipConnection,
  roomName: string,
  destination: string,
  timeoutSec = 30
) {
  const sipClient = new SipClient(
    env.LIVEKIT_URL,
    env.LIVEKIT_API_KEY,
    env.LIVEKIT_API_SECRET
  )

  await sipClient.createSipParticipant(
    "",
    destination,
    roomName,
    {
      fromNumber: sip.number,
      participantIdentity: destination,
      waitUntilAnswered: true,
      playDialtone: true,
      ringingTimeout: timeoutSec,
    },
    new SIPOutboundConfig({
      hostname: sip.address,
      authUsername: sip.username,
      authPassword: sip.password,
    })
  )
}
