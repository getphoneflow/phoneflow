import { useSuspenseQuery } from "@tanstack/react-query"
import { PencilLineIcon, Trash2Icon } from "lucide-react"
import { Suspense, useState } from "react"

import type {
  CopilotConversationSummary,
  CopilotConversationsListResponse,
} from "@workspace/shared/api/copilot/types"
import { Button } from "@workspace/ui/components/button"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { Skeleton } from "@workspace/ui/components/skeleton"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import { CopilotHeader } from "@/components/copilot/copilot-header"
import { DeleteConversationDialog } from "@/components/copilot/delete-conversation-dialog"
import { RenameConversationDialog } from "@/components/copilot/rename-conversation-dialog"
import { UserDateTime } from "@/components/user-timezone-provider"
import { api } from "@/lib/api"
import { useTranslation } from "@/lib/i18n"
import { useCopilotStore } from "@/stores/copilot"

function ConversationRow({
  conversation,
}: {
  conversation: CopilotConversationSummary
}) {
  const { t } = useTranslation()
  const activeConversationId = useCopilotStore((state) => state.conversationId)
  const openConversation = useCopilotStore((state) => state.openConversation)
  const startNewConversation = useCopilotStore(
    (state) => state.startNewConversation
  )
  const [renameOpen, setRenameOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  return (
    <>
      <RenameConversationDialog
        conversation={conversation}
        open={renameOpen}
        onOpenChange={setRenameOpen}
      />
      <DeleteConversationDialog
        conversation={conversation}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onDeleted={() => {
          if (activeConversationId === conversation.id) {
            startNewConversation()
          }
        }}
      />

      <div className="group flex items-center gap-1 rounded-lg p-2.5 transition-colors hover:bg-muted/70">
        <button
          type="button"
          className="flex min-w-0 flex-1 flex-col gap-0.5 text-left"
          onClick={() => openConversation(conversation.id)}
        >
          <span className="truncate text-sm font-medium">
            {conversation.title ?? t("components.copilot.untitled")}
          </span>
          <span className="text-xs text-muted-foreground">
            <UserDateTime value={conversation.updatedAt} />
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("components.copilot.rename_conversation")}
                  onClick={(event) => {
                    event.stopPropagation()
                    setRenameOpen(true)
                  }}
                >
                  <PencilLineIcon className="size-3.5" />
                </Button>
              }
            />
            <TooltipContent>
              {t("components.copilot.rename_conversation")}
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("components.copilot.delete_conversation")}
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={(event) => {
                    event.stopPropagation()
                    setDeleteOpen(true)
                  }}
                >
                  <Trash2Icon className="size-3.5" />
                </Button>
              }
            />
            <TooltipContent>
              {t("components.copilot.delete_conversation")}
            </TooltipContent>
          </Tooltip>
        </div>
      </div>
    </>
  )
}

function CopilotHistoryList() {
  const { t } = useTranslation()

  const { data: conversations } = useSuspenseQuery({
    queryKey: ["copilot", "conversations"],
    queryFn: () =>
      api.get<CopilotConversationsListResponse>("/copilot/conversations"),
  })

  if (conversations.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center px-4 text-center text-sm text-muted-foreground">
        {t("components.copilot.history_empty")}
      </div>
    )
  }

  return (
    <ScrollArea className="min-h-0 flex-1 overflow-hidden">
      <div className="flex flex-col gap-1 p-2">
        {conversations.map((conversation) => (
          <ConversationRow key={conversation.id} conversation={conversation} />
        ))}
      </div>
    </ScrollArea>
  )
}

export function CopilotHistory() {
  const { t } = useTranslation()

  return (
    <>
      <CopilotHeader
        title={
          <span className="truncate">{t("components.copilot.history")}</span>
        }
      />
      <Suspense fallback={<Skeleton className="mx-3 mb-3 flex-1 rounded-xl" />}>
        <CopilotHistoryList />
      </Suspense>
    </>
  )
}
