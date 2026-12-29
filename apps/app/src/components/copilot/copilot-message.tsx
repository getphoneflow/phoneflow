import {
  getToolName,
  isReasoningUIPart,
  isTextUIPart,
  isToolUIPart,
  type UIMessage,
} from "ai"
import { cn } from "cn"
import {
  CircleCheckIcon,
  LoaderCircleIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  WrenchIcon,
  XIcon,
} from "lucide-react"
import { useState } from "react"
import { Streamdown } from "streamdown/core"

import type { CopilotMessageFeedback } from "@workspace/shared/api/copilot/types"
import { Bubble, BubbleContent } from "@workspace/ui/components/bubble"
import { Button } from "@workspace/ui/components/button"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@workspace/ui/components/item"
import {
  Message,
  MessageContent,
  MessageFooter,
} from "@workspace/ui/components/message"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@workspace/ui/components/trace"
import { copilotTools } from "@/components/copilot/tools"
import { useTranslation } from "@/lib/i18n"

export type CopilotToolPart = Extract<
  UIMessage["parts"][number],
  { toolCallId: string; state: string }
>

type MessageSegment =
  | { kind: "trace"; parts: UIMessage["parts"] }
  | { kind: "approval"; part: CopilotToolPart }
  | { kind: "text"; text: string }

function getMessageText(message: UIMessage): string {
  return message.parts
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join("")
}

function formatJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

function summarizeToolInput(input: unknown): string | undefined {
  if (!input || typeof input !== "object") return undefined
  const record = input as Record<string, unknown>
  for (const key of [
    "name",
    "path",
    "nodeId",
    "query",
    "modelId",
    "agentId",
    "callId",
    "phoneNumberId",
    "callExtractionId",
    "contactId",
  ]) {
    if (typeof record[key] === "string" && record[key]) {
      return record[key]
    }
  }
  return undefined
}

function buildMessageSegments(parts: UIMessage["parts"]): MessageSegment[] {
  const segments: MessageSegment[] = []

  for (const part of parts) {
    const prev = segments.at(-1)

    if (isTextUIPart(part) && part.text) {
      if (prev?.kind === "text") {
        prev.text += part.text
      } else {
        segments.push({ kind: "text", text: part.text })
      }
      continue
    }

    if (
      isToolUIPart(part) &&
      part.state === "input-available" &&
      copilotTools[getToolName(part)]?.requiresApproval
    ) {
      segments.push({
        kind: "approval",
        part: part as unknown as CopilotToolPart,
      })
      continue
    }

    if (
      isToolUIPart(part) ||
      (isReasoningUIPart(part) && part.text.trim().length > 0)
    ) {
      if (prev?.kind === "trace") {
        prev.parts.push(part)
      } else {
        segments.push({ kind: "trace", parts: [part] })
      }
    }
  }

  return segments
}

function ReasoningRow({ text, running }: { text: string; running: boolean }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<boolean>()

  return (
    <TraceCollapsible open={open ?? running} onOpenChange={setOpen}>
      <TraceCollapsibleTrigger>
        <TraceLine status={running ? "running" : undefined}>
          <TraceIcon>
            {running ? (
              <LoaderCircleIcon className="animate-spin" />
            ) : (
              <CircleCheckIcon />
            )}
          </TraceIcon>
          <TraceTitle>
            {running
              ? t("components.copilot.reasoning.thinking")
              : t("components.copilot.reasoning.thought")}
          </TraceTitle>
        </TraceLine>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent className="whitespace-pre-wrap text-xs">
        {text}
      </TraceCollapsibleContent>
    </TraceCollapsible>
  )
}

function ToolRow({
  part,
  streaming,
  defaultOpen,
}: {
  part: CopilotToolPart
  streaming: boolean
  defaultOpen?: boolean
}) {
  const { t } = useTranslation()
  const toolName = getToolName(part as Parameters<typeof getToolName>[0])
  const localizedName = t(`components.copilot.tools.names.${toolName}` as never)
  const detail = summarizeToolInput("input" in part ? part.input : undefined)
  const suffix = detail ? ` · ${detail}` : ""

  const denied =
    part.state === "output-denied" ||
    (part.state === "output-error" && part.errorText === "Denied by user")

  if (denied) {
    return (
      <TraceLine>
        <TraceIcon>
          <XIcon />
        </TraceIcon>
        <TraceTitle>
          {t("components.copilot.tools.denied", { name: localizedName })}
          {suffix}
        </TraceTitle>
      </TraceLine>
    )
  }

  if (part.state === "output-available" || part.state === "output-error") {
    const outputError =
      part.state === "output-available" &&
      typeof part.output === "object" &&
      part.output !== null &&
      "error" in part.output
    const failed = part.state === "output-error" || outputError
    const content =
      part.state === "output-error"
        ? (part.errorText ?? "Error")
        : formatJson(part.output)

    return (
      <TraceCollapsible defaultOpen={defaultOpen}>
        <TraceCollapsibleTrigger>
          <TraceLine status={failed ? "error" : undefined}>
            <TraceIcon>
              <WrenchIcon />
            </TraceIcon>
            <TraceTitle>
              {failed
                ? t("components.copilot.tools.failed", { name: localizedName })
                : t("components.copilot.tools.completed", {
                    name: localizedName,
                  })}
              {suffix}
            </TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <ScrollArea
            className={cn(
              "flex max-h-64 flex-col overflow-hidden rounded-lg border bg-muted/40",
              failed && "border-destructive/30 text-destructive"
            )}
          >
            <pre className="p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
              {content}
            </pre>
          </ScrollArea>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    )
  }

  return (
    <TraceLine status={streaming ? "running" : "error"}>
      <TraceIcon>
        {streaming ? (
          <LoaderCircleIcon className="animate-spin" />
        ) : (
          <WrenchIcon />
        )}
      </TraceIcon>
      <TraceTitle>
        {streaming
          ? t("components.copilot.tools.running", { name: localizedName })
          : t("components.copilot.tools.failed", { name: localizedName })}
        {suffix}
      </TraceTitle>
    </TraceLine>
  )
}

function ApprovalPrompt({
  part,
  onRespond,
}: {
  part: CopilotToolPart
  onRespond: (approved: boolean) => void
}) {
  const { t } = useTranslation()
  const toolName = getToolName(part as Parameters<typeof getToolName>[0])
  const localizedName = t(`components.copilot.tools.names.${toolName}` as never)
  const summary = summarizeToolInput("input" in part ? part.input : undefined)

  return (
    <Item variant="outline" size="sm">
      <ItemContent>
        <ItemTitle>
          {t("components.copilot.approval.title", { name: localizedName })}
        </ItemTitle>
        <ItemDescription>{summary}</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onRespond(false)}
        >
          {t("components.copilot.approval.deny")}
        </Button>
        <Button type="button" size="sm" onClick={() => onRespond(true)}>
          {t("components.copilot.approval.approve")}
        </Button>
      </ItemActions>
    </Item>
  )
}

export function CopilotMessage({
  message,
  streaming,
  busy,
  feedback,
  onApproveTool,
  onFeedback,
}: {
  message: UIMessage
  streaming: boolean
  busy: boolean
  feedback?: CopilotMessageFeedback | null
  onApproveTool: (part: CopilotToolPart, approved: boolean) => void
  onFeedback?: (messageId: string, next: CopilotMessageFeedback | null) => void
}) {
  const { t } = useTranslation()

  if (message.role === "user") {
    return (
      <Message align="end">
        <MessageContent>
          <Bubble align="end" variant="muted">
            <BubbleContent className="text-[13px] whitespace-pre-wrap">
              {getMessageText(message)}
            </BubbleContent>
          </Bubble>
        </MessageContent>
      </Message>
    )
  }

  const replyText = getMessageText(message)
  const segments = buildMessageSegments(message.parts)

  if (segments.length === 0) {
    if (!streaming) return null

    return (
      <Message align="start">
        <MessageContent>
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
        </MessageContent>
      </Message>
    )
  }

  return (
    <Message align="start">
      <MessageContent className="gap-3">
        {segments.map((segment, index) => {
          if (segment.kind === "trace") {
            return (
              <Trace key={`trace-${index}`}>
                {segment.parts.map((part, partIndex) => {
                  if (isReasoningUIPart(part)) {
                    return (
                      <ReasoningRow
                        key={`reasoning-${partIndex}`}
                        text={part.text}
                        running={part.state === "streaming"}
                      />
                    )
                  }
                  if (isToolUIPart(part)) {
                    const toolPart = part as unknown as CopilotToolPart
                    const failed =
                      toolPart.state === "output-error" ||
                      (toolPart.state === "output-available" &&
                        typeof toolPart.output === "object" &&
                        toolPart.output !== null &&
                        "error" in toolPart.output)
                    return (
                      <ToolRow
                        key={`tool-${toolPart.toolCallId}`}
                        part={toolPart}
                        streaming={streaming}
                        defaultOpen={busy ? undefined : failed}
                      />
                    )
                  }
                  return null
                })}
              </Trace>
            )
          }

          if (segment.kind === "approval") {
            return (
              <ApprovalPrompt
                key={`approval-${segment.part.toolCallId}`}
                part={segment.part}
                onRespond={(approved) => onApproveTool(segment.part, approved)}
              />
            )
          }

          return (
            <Streamdown
              key={`text-${index}`}
              isAnimating={streaming}
              controls={false}
              linkSafety={{ enabled: false }}
              className="size-full text-[13px] leading-relaxed *:first:mt-0 *:last:mb-0 **:data-[streamdown=blockquote]:my-2 **:data-[streamdown=blockquote]:border-s-2 **:data-[streamdown=blockquote]:ps-3 **:data-[streamdown=code-block-body]:p-2.5 **:data-[streamdown=code-block-body]:text-xs **:data-[streamdown=code-block-body]:leading-relaxed **:data-[streamdown=code-block-header]:h-6 **:data-[streamdown=code-block-header]:px-1.5 **:data-[streamdown=code-block-header]:text-[11px] **:data-[streamdown=code-block]:my-2.5 **:data-[streamdown=code-block]:gap-1 **:data-[streamdown=code-block]:rounded-lg **:data-[streamdown=code-block]:p-1.5 **:data-[streamdown=heading-1]:mt-4 **:data-[streamdown=heading-1]:mb-1.5 **:data-[streamdown=heading-1]:text-base **:data-[streamdown=heading-2]:mt-3.5 **:data-[streamdown=heading-2]:mb-1.5 **:data-[streamdown=heading-2]:text-[15px] **:data-[streamdown=heading-3]:mt-3 **:data-[streamdown=heading-3]:mb-1 **:data-[streamdown=heading-3]:text-sm **:data-[streamdown=heading-4]:mt-2.5 **:data-[streamdown=heading-4]:mb-1 **:data-[streamdown=heading-4]:text-[13px] **:data-[streamdown=heading-5]:mt-2 **:data-[streamdown=heading-5]:mb-1 **:data-[streamdown=heading-5]:text-xs **:data-[streamdown=heading-6]:mt-2 **:data-[streamdown=heading-6]:mb-1 **:data-[streamdown=heading-6]:text-xs **:data-[streamdown=heading-6]:font-medium **:data-[streamdown=heading-6]:text-muted-foreground **:data-[streamdown=inline-code]:px-1 **:data-[streamdown=inline-code]:py-0.5 **:data-[streamdown=inline-code]:text-xs **:data-[streamdown=ordered-list]:my-1.5 **:data-[streamdown=ordered-list]:list-outside **:data-[streamdown=ordered-list]:pl-4 **:data-[streamdown=table-cell]:px-2.5 **:data-[streamdown=table-cell]:py-1.5 **:data-[streamdown=table-cell]:text-xs **:data-[streamdown=table-header-cell]:px-2.5 **:data-[streamdown=table-header-cell]:py-1.5 **:data-[streamdown=table-header-cell]:text-xs **:data-[streamdown=table-wrapper]:my-2.5 **:data-[streamdown=table-wrapper]:border-0 **:data-[streamdown=table-wrapper]:bg-transparent **:data-[streamdown=table-wrapper]:p-0 **:data-[streamdown=unordered-list]:my-1.5 **:data-[streamdown=unordered-list]:list-outside **:data-[streamdown=unordered-list]:pl-4"
            >
              {segment.text}
            </Streamdown>
          )
        })}

        {replyText && !streaming && onFeedback ? (
          <MessageFooter className="gap-1 px-0">
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t("components.copilot.feedback.up")}
                    aria-pressed={feedback === "up"}
                    className={cn(
                      "text-muted-foreground hover:text-foreground",
                      feedback === "up" && "text-foreground"
                    )}
                    onClick={() =>
                      onFeedback(message.id, feedback === "up" ? null : "up")
                    }
                  >
                    <ThumbsUpIcon
                      className={cn(
                        "size-3.5",
                        feedback === "up" && "fill-current"
                      )}
                    />
                  </Button>
                }
              />
              <TooltipContent>
                {t("components.copilot.feedback.up")}
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t("components.copilot.feedback.down")}
                    aria-pressed={feedback === "down"}
                    className={cn(
                      "text-muted-foreground hover:text-foreground",
                      feedback === "down" && "text-foreground"
                    )}
                    onClick={() =>
                      onFeedback(
                        message.id,
                        feedback === "down" ? null : "down"
                      )
                    }
                  >
                    <ThumbsDownIcon
                      className={cn(
                        "size-3.5",
                        feedback === "down" && "fill-current"
                      )}
                    />
                  </Button>
                }
              />
              <TooltipContent>
                {t("components.copilot.feedback.down")}
              </TooltipContent>
            </Tooltip>
          </MessageFooter>
        ) : null}
      </MessageContent>
    </Message>
  )
}
