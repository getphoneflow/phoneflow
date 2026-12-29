import { ArrowUpIcon, SquareIcon } from "lucide-react"
import { useRef, useState } from "react"

import { Button } from "@workspace/ui/components/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@workspace/ui/components/input-group"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { useTranslation } from "@/lib/i18n"

function CopilotSuggestions({
  disabled,
  onHover,
  onSelect,
}: {
  disabled: boolean
  onHover: (prompt: string | null) => void
  onSelect: (prompt: string) => void
}) {
  const { t } = useTranslation()

  const suggestions = [
    t("components.copilot.suggestions.list_agents"),
    t("components.copilot.suggestions.recent_calls"),
    t("components.copilot.suggestions.create_agent"),
    t("components.copilot.suggestions.phone_numbers"),
  ]

  return (
    <div className="flex scroll-fade-x no-scrollbar gap-1.5 overflow-x-auto overscroll-x-contain pb-0.5">
      {suggestions.map((suggestion) => (
        <Button
          key={suggestion}
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          className="shrink-0"
          onMouseEnter={() => onHover(suggestion)}
          onMouseLeave={() => onHover(null)}
          onClick={() => onSelect(suggestion)}
        >
          {suggestion}
        </Button>
      ))}
    </div>
  )
}

export function CopilotComposer({
  value,
  onChange,
  onSubmit,
  onStop,
  isStreaming,
  showSuggestions,
}: {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  onStop?: () => void
  isStreaming: boolean
  showSuggestions: boolean
}) {
  const { t } = useTranslation()
  const formRef = useRef<HTMLFormElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [hoveredSuggestion, setHoveredSuggestion] = useState<string | null>(
    null
  )

  const displayedValue = hoveredSuggestion ?? value
  const canSend = value.trim().length > 0 && !isStreaming

  return (
    <div className="flex shrink-0 flex-col gap-2 px-3 pt-1 pb-3">
      {showSuggestions ? (
        <CopilotSuggestions
          disabled={isStreaming}
          onHover={setHoveredSuggestion}
          onSelect={(suggestion) => {
            setHoveredSuggestion(null)
            onChange(suggestion)
            textareaRef.current?.focus()
          }}
        />
      ) : null}

      <form
        ref={formRef}
        onSubmit={(event) => {
          event.preventDefault()
          if (canSend) {
            setHoveredSuggestion(null)
            onSubmit()
          }
        }}
      >
        <InputGroup className="rounded-xl bg-card shadow-sm">
          <ScrollArea className="flex max-h-36 w-full flex-col overflow-hidden">
            <InputGroupTextarea
              ref={textareaRef}
              value={displayedValue}
              onChange={(event) => {
                setHoveredSuggestion(null)
                onChange(event.target.value)
              }}
              placeholder={t("components.copilot.placeholder")}
              aria-label={t("components.copilot.placeholder")}
              className="min-h-18 overflow-hidden p-3 text-sm"
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault()
                  formRef.current?.requestSubmit()
                }
              }}
            />
          </ScrollArea>

          <InputGroupAddon align="block-end" className="pt-1">
            {isStreaming && onStop ? (
              <InputGroupButton
                type="button"
                size="icon-sm"
                variant="secondary"
                className="ml-auto rounded-full"
                onClick={onStop}
                aria-label={t("components.copilot.stop")}
              >
                <SquareIcon className="size-3.5 fill-current" />
              </InputGroupButton>
            ) : (
              <InputGroupButton
                type="submit"
                size="icon-sm"
                variant="default"
                className="ml-auto rounded-full"
                disabled={!canSend}
                aria-label={t("components.copilot.send")}
              >
                <ArrowUpIcon />
              </InputGroupButton>
            )}
          </InputGroupAddon>
        </InputGroup>
      </form>
    </div>
  )
}
