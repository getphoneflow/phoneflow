import { getJobContext, tool } from "@livekit/agents"
import { z } from "zod"

import type { TransferCallTool } from "@workspace/shared/api/agent-config/types"
import type { CallSipConnection } from "@workspace/shared/api/calls/types"
import type { Variables } from "@/flow/variables"
import { transferCall } from "@/lib/transfer"

export function createTransferCallTool(
  config: TransferCallTool,
  variables: Variables,
  sip: CallSipConnection
) {
  const destinations = config.destinations
    .map(
      (destination) =>
        `- Phone number: ${destination.number} - Use when: ${variables.replace(destination.condition)}`
    )
    .join("\n")
  const [transferNumber, ...otherTransferNumbers] = config.destinations.map(
    (destination) => destination.number
  )

  return tool({
    name: "transfer_call",
    description: `Transfer the call to another phone number when one of the conditions below applies.
Tell the caller you are transferring them, then call this tool with that destination's phone number.

${destinations}`,
    parameters: z.object({
      transfer_number: z
        .enum([transferNumber, ...otherTransferNumbers])
        .describe("The phone number to transfer to"),
    }),
    execute: async ({ transfer_number }, { ctx }) => {
      const roomName = getJobContext().room.name!

      await ctx.waitForPlayout()
      await transferCall(sip, roomName, transfer_number)
      ctx.session.shutdown({ reason: "transferred" })
    },
  })
}
