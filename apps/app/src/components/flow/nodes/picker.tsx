import { cn } from "cn"
import {
  Keyboard,
  type LucideIcon,
  MessageSquare,
  Phone,
  PhoneForwarded,
  PhoneOff,
  Search,
  Webhook,
} from "lucide-react"
import { useState } from "react"

import type {
  AgentTool,
  FlowNodeConfig,
} from "@workspace/shared/api/agent-config/types"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@workspace/ui/components/input-group"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { createHighlightRef } from "@workspace/ui/lib/highlight-indicator"
import { useTranslation } from "@/lib/i18n"

const pickerHighlightRef = createHighlightRef({
  attribute: "data-highlighted",
  selector: "[data-highlighted]",
  className: "rounded-sm bg-accent",
})

export type CreatableNodeType =
  | "conversation"
  | "say"
  | "tool"
  | "transfer_call"
  | "press_digit"
  | "end"

type NodeOption = {
  type: CreatableNodeType
  icon: LucideIcon
  iconClassName: string
  labelKey: `components.agents.add_node_button.${CreatableNodeType}`
}

const NODE_OPTIONS: NodeOption[] = [
  {
    type: "conversation",
    icon: Phone,
    iconClassName: "text-blue-600",
    labelKey: "components.agents.add_node_button.conversation",
  },
  {
    type: "say",
    icon: MessageSquare,
    iconClassName: "text-yellow-500",
    labelKey: "components.agents.add_node_button.say",
  },
  {
    type: "tool",
    icon: Webhook,
    iconClassName: "text-violet-600",
    labelKey: "components.agents.add_node_button.tool",
  },
  {
    type: "transfer_call",
    icon: PhoneForwarded,
    iconClassName: "text-pink-500",
    labelKey: "components.agents.add_node_button.transfer_call",
  },
  {
    type: "press_digit",
    icon: Keyboard,
    iconClassName: "text-orange-500",
    labelKey: "components.agents.add_node_button.press_digit",
  },
  {
    type: "end",
    icon: PhoneOff,
    iconClassName: "text-red-600",
    labelKey: "components.agents.add_node_button.end",
  },
]

export function createFlowNode(
  type: CreatableNodeType,
  position: { x: number; y: number },
  tools: AgentTool[]
): FlowNodeConfig {
  const id = `${type}-${crypto.randomUUID()}`

  if (type === "conversation") {
    return {
      id,
      type: "conversation",
      position,
      data: {
        name: "Conversation",
        prompt: "Enter instructions here",
      },
    }
  }

  if (type === "say") {
    return {
      id,
      type: "say",
      position,
      data: {
        name: "Say",
        text: "Enter message here",
      },
    }
  }

  if (type === "tool") {
    return {
      id,
      type: "tool",
      position,
      data: {
        name: "Tool",
        toolId: tools[0]?.id ?? "",
      },
    }
  }

  if (type === "transfer_call") {
    return {
      id,
      type: "transfer_call",
      position,
      data: {
        name: "Transfer call",
        destination: "",
        timeoutSec: 30,
      },
    }
  }

  if (type === "press_digit") {
    return {
      id,
      type: "press_digit",
      position,
      data: {
        name: "Press digit",
        digits: "1",
        delayMs: 0,
      },
    }
  }

  return {
    id,
    type: "end",
    position,
    data: {
      name: "End",
    },
  }
}

type NodePickerProps = {
  onSelect: (type: CreatableNodeType) => void
}

export function NodePicker({ onSelect }: NodePickerProps) {
  const { t } = useTranslation()
  const [query, setQuery] = useState("")
  const [highlightedType, setHighlightedType] =
    useState<CreatableNodeType | null>(null)
  const normalizedQuery = query.trim().toLowerCase()

  const options = NODE_OPTIONS.map((option) => ({
    ...option,
    label: t(option.labelKey),
  })).filter(
    (option) =>
      !normalizedQuery || option.label.toLowerCase().includes(normalizedQuery)
  )

  return (
    <>
      <div className="border-b border-border p-1">
        <InputGroup className="h-7 border-0 shadow-none dark:bg-transparent has-[[data-slot=input-group-control]:focus-visible]:ring-0">
          <InputGroupInput
            placeholder={t("components.agents.add_node_button.search")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && options.length > 0) {
                event.preventDefault()
                onSelect(options[0].type)
              }
            }}
            className="h-7 text-xs"
            autoFocus
          />
          <InputGroupAddon className="pl-1.5">
            <Search />
          </InputGroupAddon>
        </InputGroup>
      </div>
      <ScrollArea className="flex max-h-64 flex-col">
        <div
          ref={pickerHighlightRef}
          onPointerLeave={() => setHighlightedType(null)}
          className="relative isolate flex flex-col gap-0.5 p-1"
        >
          {options.length === 0 ? (
            <p className="px-2 py-3 text-center text-xs text-muted-foreground">
              {t("components.agents.add_node_button.no_matches")}
            </p>
          ) : (
            options.map((option) => {
              const Icon = option.icon
              const isHighlighted = highlightedType === option.type
              return (
                <button
                  key={option.type}
                  type="button"
                  data-highlighted={isHighlighted ? "" : undefined}
                  onPointerEnter={() => setHighlightedType(option.type)}
                  onFocus={() => setHighlightedType(option.type)}
                  onBlur={() =>
                    setHighlightedType((current) =>
                      current === option.type ? null : current
                    )
                  }
                  onClick={() => onSelect(option.type)}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm font-medium text-popover-foreground transition-colors outline-none data-highlighted:text-accent-foreground"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border bg-popover">
                    <Icon className={cn("h-4 w-4", option.iconClassName)} />
                  </span>
                  <span className="truncate">{option.label}</span>
                </button>
              )
            })
          )}
        </div>
      </ScrollArea>
    </>
  )
}
