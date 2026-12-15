import { useReactFlow } from "@xyflow/react"
import {
  Keyboard,
  MessageSquare,
  Phone,
  PhoneForwarded,
  PhoneOff,
  Plus,
  Webhook,
} from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import {
  FOCUS_ZOOM,
  getNextNodePosition,
  SIDE_PANEL_OFFSET_PX,
} from "@/components/flow/node-position"
import { useTranslation } from "@/lib/i18n"
import { useAgentStore } from "@/stores/agent"

export function AddNodeButton() {
  const readOnly = useAgentStore((state) => state.readOnly)
  const addNode = useAgentStore((state) => state.addNode)
  const nodes = useAgentStore((state) => state.config.nodes)
  const tools = useAgentStore((state) => state.config.tools)
  const flow = useReactFlow()
  const { t } = useTranslation()

  function handleAdd(
    type:
      | "conversation"
      | "say"
      | "tool"
      | "transfer_call"
      | "press_digit"
      | "end"
  ) {
    const id = `${type}-${Date.now()}`
    const position = getNextNodePosition(nodes)

    if (type === "conversation") {
      addNode({
        id,
        type: "conversation",
        position,
        data: {
          name: "Conversation",
          prompt: "Enter instructions here",
        },
      })
    } else if (type === "say") {
      addNode({
        id,
        type: "say",
        position,
        data: {
          name: "Say",
          text: "Enter message here",
        },
      })
    } else if (type === "tool") {
      addNode({
        id,
        type: "tool",
        position,
        data: {
          name: "Tool",
          toolId: tools[0]?.id ?? "",
        },
      })
    } else if (type === "transfer_call") {
      addNode({
        id,
        type: "transfer_call",
        position,
        data: {
          name: "Transfer call",
          destination: "",
          timeoutSec: 30,
        },
      })
    } else if (type === "press_digit") {
      addNode({
        id,
        type: "press_digit",
        position,
        data: {
          name: "Press digit",
          digits: "1",
          delayMs: 0,
        },
      })
    } else if (type === "end") {
      addNode({
        id,
        type: "end",
        position,
        data: {
          name: "End",
        },
      })
    }

    flow.setCenter(position.x + SIDE_PANEL_OFFSET_PX, position.y, {
      zoom: FOCUS_ZOOM,
      duration: 800,
    })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger disabled={readOnly} className="w-fit">
        <Button disabled={readOnly}>
          <Plus />
          {t("components.agents.add_node_button.trigger")}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-52 font-medium" sideOffset={8}>
        <DropdownMenuItem onClick={() => handleAdd("conversation")}>
          <span className="flex h-6 w-6 items-center justify-center rounded border border-border">
            <Phone className="h-4 w-4 text-blue-600" />
          </span>
          {t("components.agents.add_node_button.conversation")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleAdd("say")}>
          <span className="flex h-6 w-6 items-center justify-center rounded border border-border">
            <MessageSquare className="h-4 w-4 text-yellow-500" />
          </span>
          {t("components.agents.add_node_button.say")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleAdd("tool")}>
          <span className="flex h-6 w-6 items-center justify-center rounded border border-border">
            <Webhook className="h-4 w-4 text-violet-600" />
          </span>
          {t("components.agents.add_node_button.tool")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleAdd("transfer_call")}>
          <span className="flex h-6 w-6 items-center justify-center rounded border border-border">
            <PhoneForwarded className="h-4 w-4 text-pink-500" />
          </span>
          {t("components.agents.add_node_button.transfer_call")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleAdd("press_digit")}>
          <span className="flex h-6 w-6 items-center justify-center rounded border border-border">
            <Keyboard className="h-4 w-4 text-orange-500" />
          </span>
          {t("components.agents.add_node_button.press_digit")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleAdd("end")}>
          <span className="flex h-6 w-6 items-center justify-center rounded border border-border">
            <PhoneOff className="h-4 w-4 text-red-600" />
          </span>
          {t("components.agents.add_node_button.end")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
