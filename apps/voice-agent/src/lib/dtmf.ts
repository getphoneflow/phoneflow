import type { JobContext } from "@livekit/agents"

const DTMF_GAP_MS = 300

function codeFor(digit: string) {
  if (digit === "*") return 10
  if (digit === "#") return 11
  return Number(digit)
}

export async function sendDtmf(room: JobContext["room"], digits: string) {
  const participant = room.localParticipant

  for (const digit of digits) {
    await participant?.publishDtmf(codeFor(digit), digit)
    await new Promise((resolve) => setTimeout(resolve, DTMF_GAP_MS))
  }
}
