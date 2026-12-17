import { useReactFlow } from "@xyflow/react"
import { Plus } from "lucide-react"
import { useState } from "react"

import { Button } from "@workspace/ui/components/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import {
  FOCUS_ZOOM,
  getNextNodePosition,
  SIDE_PANEL_OFFSET_PX,
} from "@/components/flow/node-position"
import {
  type CreatableNodeType,
  createFlowNode,
  NodePicker,
} from "@/components/flow/nodes/picker"
import { useTranslation } from "@/lib/i18n"
import { useAgentStore } from "@/stores/agent"

export function AddNodeButton() {
  const readOnly = useAgentStore((state) => state.readOnly)
  const addNode = useAgentStore((state) => state.addNode)
  const nodes = useAgentStore((state) => state.config.nodes)
  const tools = useAgentStore((state) => state.config.tools)
  const flow = useReactFlow()
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  function handleAdd(type: CreatableNodeType) {
    const position = getNextNodePosition(nodes)
    setOpen(false)
    addNode(createFlowNode(type, position, tools))

    flow.setCenter(position.x + SIDE_PANEL_OFFSET_PX, position.y, {
      zoom: FOCUS_ZOOM,
      duration: 800,
    })
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        disabled={readOnly}
        render={<Button disabled={readOnly} className="w-fit" />}
      >
        <Plus />
        {t("components.agents.add_node_button.trigger")}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="bottom"
        sideOffset={8}
        className="w-52 gap-0 p-0"
      >
        <NodePicker onSelect={handleAdd} />
      </PopoverContent>
    </Popover>
  )
}
