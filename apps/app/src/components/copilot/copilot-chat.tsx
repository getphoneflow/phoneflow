import { useChat } from "@ai-sdk/react"
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { useRouter } from "@tanstack/react-router"
import {
  DefaultChatTransport,
  getToolName,
  lastAssistantMessageIsCompleteWithToolCalls,
  type UIMessage,
} from "ai"
import { Suspense, useState } from "react"

import type {
  CopilotConversationDetailResponse,
  CopilotConversationSummary,
  CopilotMessageFeedback,
  CreateCopilotConversationRequest,
  UpdateCopilotConversationRequest,
  UpdateCopilotMessageFeedbackRequest,
  UpdateCopilotMessageFeedbackResponse,
} from "@workspace/shared/api/copilot/types"
import { InlineEditableField } from "@workspace/ui/components/inline-editable-field"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { toast } from "@workspace/ui/components/sonner"
import { CopilotComposer } from "@/components/copilot/copilot-composer"
import { CopilotHeader } from "@/components/copilot/copilot-header"
import type { CopilotToolPart } from "@/components/copilot/copilot-message"
import { CopilotMessages } from "@/components/copilot/copilot-messages"
import { copilotTools } from "@/components/copilot/tools"
import { api } from "@/lib/api"
import { env } from "@/lib/env"
import i18n, { useTranslation } from "@/lib/i18n"
import { useCopilotStore } from "@/stores/copilot"

function CopilotSession({
  initialConversation,
  onConversationCreated,
}: {
  initialConversation: CopilotConversationDetailResponse | null
  onConversationCreated?: (conversationId: string) => void
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const queryClient = useQueryClient()
  const getConversationId = useCopilotStore((state) => state.getConversationId)
  const activeConversationId = useCopilotStore((state) => state.conversationId)

  const [input, setInput] = useState("")
  const [title, setTitle] = useState(initialConversation?.title ?? "")
  const [feedbackByMessageId, setFeedbackByMessageId] = useState<
    Record<string, CopilotMessageFeedback | null>
  >(() =>
    Object.fromEntries(
      (initialConversation?.messages ?? []).map((message) => [
        message.id,
        message.feedback ?? null,
      ])
    )
  )

  const [transport] = useState(
    () =>
      new DefaultChatTransport({
        api: `${env.API_URL}/api/copilot/conversations`,
        credentials: "include",
        headers: () => ({
          "Accept-Language": i18n.language,
        }),
        body: () => {
          const pathname = router.state.location.pathname
          const agentId = pathname.match(/^\/agents\/([^/]+)/)?.[1]
          return {
            context: { pathname, ...(agentId ? { agentId } : {}) },
          }
        },
        fetch: (_url, init) =>
          window.fetch(
            `${env.API_URL}/api/copilot/conversations/${getConversationId()}/chat`,
            init
          ),
      })
  )

  const createConversationMutation = useMutation({
    mutationFn: (initialTitle: string) =>
      api.post<CopilotConversationSummary, CreateCopilotConversationRequest>(
        "/copilot/conversations",
        { body: { title: initialTitle } }
      ),
    onSuccess: (created) => {
      setTitle(created.title ?? "")
      queryClient.setQueryData<CopilotConversationDetailResponse>(
        ["copilot", "conversations", created.id],
        { ...created, messages: [] }
      )
      onConversationCreated?.(created.id)
      queryClient.invalidateQueries({ queryKey: ["copilot", "conversations"] })
    },
    onError: (err) => {
      toast.error(
        err.message || t("components.copilot.errors.create_conversation")
      )
    },
  })

  const renameMutation = useMutation({
    mutationFn: (nextTitle: string) =>
      api.patch<CopilotConversationSummary, UpdateCopilotConversationRequest>(
        `/copilot/conversations/${activeConversationId}`,
        { body: { title: nextTitle } }
      ),
    onSuccess: (updated) => {
      setTitle(updated.title ?? "")
      queryClient.invalidateQueries({ queryKey: ["copilot", "conversations"] })
    },
    onError: (err) => {
      toast.error(
        err.message || t("components.copilot.errors.rename_conversation")
      )
    },
  })

  const feedbackMutation = useMutation({
    mutationFn: ({
      messageId,
      feedback,
    }: {
      messageId: string
      feedback: CopilotMessageFeedback | null
    }) =>
      api.patch<
        UpdateCopilotMessageFeedbackResponse,
        UpdateCopilotMessageFeedbackRequest
      >(
        `/copilot/conversations/${activeConversationId}/messages/${messageId}/feedback`,
        { body: { feedback } }
      ),
    onError: (err) => {
      toast.error(err.message || t("components.copilot.errors.feedback_failed"))
    },
  })

  const runTool = (
    toolName: string,
    toolCallId: string,
    toolInput: Record<string, unknown>
  ) => {
    const tool = copilotTools[toolName]
    if (!tool) return

    // Do not await addToolOutput inside onToolCall: AI SDK runs both on the same serial job queue.
    Promise.resolve()
      .then(() => tool.execute(toolInput, { router, queryClient }))
      .then((output) => {
        addToolOutput({ tool: toolName, toolCallId, output })
      })
      .catch((err) => {
        addToolOutput({
          state: "output-error",
          tool: toolName,
          toolCallId,
          errorText: err instanceof Error ? err.message : "Tool failed",
        })
      })
  }

  const { messages, sendMessage, addToolOutput, status, stop } = useChat({
    generateId: () => crypto.randomUUID(),
    messages:
      initialConversation?.messages.map((message) => ({
        id: message.id,
        role: message.role,
        parts: message.parts as unknown as UIMessage["parts"],
      })) ?? [],
    transport,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
    onToolCall: ({ toolCall }) => {
      if (
        toolCall.dynamic ||
        copilotTools[toolCall.toolName]?.requiresApproval
      ) {
        return
      }

      runTool(
        toolCall.toolName,
        toolCall.toolCallId,
        (toolCall.input ?? {}) as Record<string, unknown>
      )
    },
    onFinish: () => {
      queryClient.invalidateQueries({ queryKey: ["copilot", "conversations"] })
      if (env.IS_CLOUD) {
        queryClient.invalidateQueries({ queryKey: ["billing"] })
      }
    },
    onError: (err) => {
      toast.error(err.message || t("components.copilot.errors.send_failed"))
    },
  })

  const busy =
    status === "submitted" ||
    status === "streaming" ||
    createConversationMutation.isPending

  const handleSubmit = async () => {
    const text = input.trim()
    if (!text || busy) return

    if (!activeConversationId) {
      try {
        await createConversationMutation.mutateAsync(text.slice(0, 80))
      } catch {
        return
      }
    }

    setInput("")
    sendMessage({ text })
  }

  const handleApproveTool = (part: CopilotToolPart, approved: boolean) => {
    const toolName = getToolName(part as Parameters<typeof getToolName>[0])
    if (!approved) {
      addToolOutput({
        state: "output-error",
        tool: toolName,
        toolCallId: part.toolCallId,
        errorText: "Denied by user",
      })
      return
    }

    runTool(
      toolName,
      part.toolCallId,
      ("input" in part && part.input ? part.input : {}) as Record<
        string,
        unknown
      >
    )
  }

  const handleFeedback = (
    messageId: string,
    next: CopilotMessageFeedback | null
  ) => {
    const previous = feedbackByMessageId[messageId] ?? null
    setFeedbackByMessageId((prev) => ({ ...prev, [messageId]: next }))
    feedbackMutation.mutate(
      { messageId, feedback: next },
      {
        onError: () => {
          setFeedbackByMessageId((prev) => ({ ...prev, [messageId]: previous }))
        },
      }
    )
  }

  const showSubmittedThinking =
    status === "submitted" && messages.at(-1)?.role === "user"

  return (
    <>
      <CopilotHeader
        title={
          activeConversationId ? (
            <InlineEditableField
              value={title}
              placeholder={t("components.copilot.untitled")}
              onChange={(nextTitle) => renameMutation.mutate(nextTitle)}
            />
          ) : (
            <span className="truncate">{t("components.copilot.untitled")}</span>
          )
        }
      />

      <CopilotMessages
        messages={messages}
        busy={busy}
        showSubmittedThinking={showSubmittedThinking}
        feedbackByMessageId={feedbackByMessageId}
        onApproveTool={handleApproveTool}
        onFeedback={handleFeedback}
      />

      <CopilotComposer
        value={input}
        onChange={setInput}
        onSubmit={handleSubmit}
        onStop={stop}
        isStreaming={busy}
        showSuggestions={messages.length === 0}
      />
    </>
  )
}

function CopilotConversation({ conversationId }: { conversationId: string }) {
  const startNewConversation = useCopilotStore(
    (state) => state.startNewConversation
  )

  const { data: conversation } = useSuspenseQuery({
    queryKey: ["copilot", "conversations", conversationId],
    queryFn: () =>
      api
        .get<CopilotConversationDetailResponse>(
          `/copilot/conversations/${conversationId}`
        )
        .catch(() => {
          startNewConversation()
          return null
        }),
    retry: false,
    gcTime: 0,
  })

  if (!conversation) return null

  return (
    <CopilotSession key={conversation.id} initialConversation={conversation} />
  )
}

export function CopilotChat() {
  const conversationId = useCopilotStore((state) => state.conversationId)
  const openConversation = useCopilotStore((state) => state.openConversation)

  const [draft, setDraft] = useState<{ key: number; id: string | null }>({
    key: 0,
    id: null,
  })

  if (conversationId === null && draft.id !== null) {
    setDraft({ key: draft.key + 1, id: null })
  }

  const isLiveDraft = conversationId !== null && conversationId === draft.id

  if (!conversationId || isLiveDraft) {
    return (
      <CopilotSession
        key={`draft-${draft.key}`}
        initialConversation={null}
        onConversationCreated={(id) => {
          setDraft((prev) => ({ ...prev, id }))
          openConversation(id)
        }}
      />
    )
  }

  return (
    <Suspense
      fallback={
        <>
          <CopilotHeader title={<Skeleton className="h-4 w-36" />} />
          <div className="flex flex-1 flex-col gap-3 px-3 pb-3">
            <Skeleton className="flex-1 rounded-xl" />
            <Skeleton className="h-28 shrink-0 rounded-xl" />
          </div>
        </>
      }
    >
      <CopilotConversation conversationId={conversationId} />
    </Suspense>
  )
}
