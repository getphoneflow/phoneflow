import { getJobContext, tool } from "@livekit/agents"
import { z } from "zod"

import type { IvrNavigationTool } from "@workspace/shared/api/agent-config/types"
import type { Variables } from "@/flow/variables"
import { sendDtmf } from "@/lib/dtmf"

export function createSendDtmfTool(
  config: IvrNavigationTool,
  variables: Variables
) {
  return tool({
    name: "send_dtmf",
    description: variables.replace(config.description),
    parameters: z.object({
      digits: z
        .string()
        .regex(/^[0-9*#]+$/)
        .describe("The keypad digits to send, such as 1 or 123#"),
    }),
    execute: async ({ digits }) => {
      await sendDtmf(getJobContext().room, digits)
      return "Sent the keypad tones"
    },
  })
}
