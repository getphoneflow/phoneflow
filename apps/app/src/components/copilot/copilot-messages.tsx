import type { UIMessage } from "ai"
import { ArrowDownIcon, LoaderCircleIcon } from "lucide-react"
import type { ReactNode } from "react"
import { StickToBottom, useStickToBottomContext } from "use-stick-to-bottom"

import type { CopilotMessageFeedback } from "@workspace/shared/api/copilot/types"
import { Button } from "@workspace/ui/components/button"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import {
  Trace,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@workspace/ui/components/trace"
import {
  CopilotMessage,
  type CopilotToolPart,
} from "@/components/copilot/copilot-message"
import { useTranslation } from "@/lib/i18n"

function CopilotScrollContent({ children }: { children: ReactNode }) {
  const { scrollRef, contentRef } = useStickToBottomContext()

  return (
    <ScrollArea
      ref={(root) => {
        const viewport = root?.querySelector<HTMLElement>(
          '[data-slot="scroll-area-viewport"]'
        )
        if (viewport !== scrollRef.current) {
          scrollRef(viewport ?? null)
        }
      }}
      className="min-h-0 flex-1 overflow-hidden **:data-[slot=scroll-area-viewport]:scroll-fade-y"
    >
      <div ref={contentRef} className="flex flex-col gap-4 px-3.5 py-3">
        {children}
      </div>
    </ScrollArea>
  )
}

function CopilotScrollToBottomButton() {
  const { isAtBottom, scrollToBottom } = useStickToBottomContext()

  if (isAtBottom) return null

  return (
    <Button
      className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-background"
      onClick={() => scrollToBottom()}
      size="icon"
      type="button"
      variant="outline"
    >
      <ArrowDownIcon className="size-4" />
    </Button>
  )
}

export function CopilotMessages({
  messages,
  busy,
  showSubmittedThinking,
  feedbackByMessageId,
  onApproveTool,
  onFeedback,
}: {
  messages: UIMessage[]
  busy: boolean
  showSubmittedThinking: boolean
  feedbackByMessageId: Record<string, CopilotMessageFeedback | null>
  onApproveTool: (part: CopilotToolPart, approved: boolean) => void
  onFeedback: (messageId: string, next: CopilotMessageFeedback | null) => void
}) {
  const { t } = useTranslation()

  if (messages.length === 0) {
    return <div className="flex-1" />
  }

  const lastMessage = messages.at(-1)

  return (
    <StickToBottom
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
      initial="instant"
      resize="smooth"
      role="log"
    >
      <CopilotScrollContent>
        {messages.map((message) => {
          const isLast = message === lastMessage
          const streaming = busy && isLast

          return (
            <CopilotMessage
              key={message.id}
              message={message}
              streaming={streaming}
              busy={busy}
              feedback={
                message.role === "assistant"
                  ? (feedbackByMessageId[message.id] ?? null)
                  : undefined
              }
              onApproveTool={onApproveTool}
              onFeedback={message.role === "assistant" ? onFeedback : undefined}
            />
          )
        })}

        {showSubmittedThinking ? (
          <Trace>
            <TraceLine status="running">
              <TraceIcon>
                <LoaderCircleIcon className="animate-spin" />
              </TraceIcon>
              <TraceTitle>
                {t("components.copilot.reasoning.thinking")}
              </TraceTitle>
            </TraceLine>
          </Trace>
        ) : null}
      </CopilotScrollContent>
      <CopilotScrollToBottomButton />
    </StickToBottom>
  )
}
