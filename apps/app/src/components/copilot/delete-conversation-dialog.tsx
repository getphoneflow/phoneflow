import { useMutation, useQueryClient } from "@tanstack/react-query"

import type {
  CopilotConversationSummary,
  DeleteCopilotConversationResponse,
} from "@workspace/shared/api/copilot/types"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog"
import { toast } from "@workspace/ui/components/sonner"
import { api } from "@/lib/api"
import { useTranslation } from "@/lib/i18n"

type DeleteConversationDialogProps = {
  conversation: Pick<CopilotConversationSummary, "id" | "title">
  open: boolean
  onOpenChange: (open: boolean) => void
  onDeleted?: () => void
}

export function DeleteConversationDialog({
  conversation,
  open,
  onOpenChange,
  onDeleted,
}: DeleteConversationDialogProps) {
  const queryClient = useQueryClient()
  const { t } = useTranslation()

  const deleteMutation = useMutation({
    mutationFn: () =>
      api.delete<DeleteCopilotConversationResponse>(
        `/copilot/conversations/${conversation.id}`
      ),
    onSuccess: () => {
      onOpenChange(false)
      queryClient.removeQueries({
        queryKey: ["copilot", "conversations", conversation.id],
      })
      queryClient.invalidateQueries({
        queryKey: ["copilot", "conversations"],
      })
      onDeleted?.()
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const name = conversation.title ?? t("components.copilot.untitled")

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen)
        deleteMutation.reset()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t("components.copilot.delete_dialog.title")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t("components.copilot.delete_dialog.description", { name })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="mt-8">
          <AlertDialogCancel disabled={deleteMutation.isPending}>
            {t("common.actions.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            loading={deleteMutation.isPending}
            onClick={() => deleteMutation.mutate()}
          >
            {t("common.actions.delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
