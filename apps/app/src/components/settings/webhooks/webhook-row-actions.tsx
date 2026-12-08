import { useMutation, useQueryClient } from "@tanstack/react-query"
import { MoreHorizontalIcon, PencilIcon, Trash2Icon } from "lucide-react"
import { useState } from "react"

import type {
  DeleteWebhookResponse,
  WebhookResponse,
} from "@workspace/shared/api/webhooks/types"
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
import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import { toast } from "@workspace/ui/components/sonner"
import { api } from "@/lib/api"
import { useCheckPermission } from "@/lib/auth/permissions"
import { useTranslation } from "@/lib/i18n"

type WebhookRowActionsProps = {
  webhook: WebhookResponse
  onEdit: () => void
}

export function WebhookRowActions({ webhook, onEdit }: WebhookRowActionsProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const canUpdate = useCheckPermission({ webhook: ["update"] })
  const canDelete = useCheckPermission({ webhook: ["delete"] })

  const deleteMutation = useMutation({
    mutationFn: () =>
      api.delete<DeleteWebhookResponse>(`/webhooks/${webhook.id}`),
    onSuccess: () => {
      toast.success(
        t("components.settings.webhooks.webhook_row_actions.toasts.deleted", {
          name: webhook.name,
        })
      )
      setDeleteOpen(false)
      queryClient.invalidateQueries({ queryKey: ["webhooks"] })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  return (
    <>
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t(
                "components.settings.webhooks.webhook_row_actions.delete_dialog.title"
              )}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "components.settings.webhooks.webhook_row_actions.delete_dialog.description",
                { name: webhook.name }
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              {t("common.actions.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              loading={deleteMutation.isPending}
              onClick={(event) => {
                event.preventDefault()
                deleteMutation.mutate()
              }}
            >
              {t("common.actions.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <DropdownMenu>
        <DropdownMenuTrigger>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t(
              "components.settings.webhooks.webhook_row_actions.open_actions",
              { name: webhook.name }
            )}
          >
            <MoreHorizontalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-48" align="end" sideOffset={4}>
          <DropdownMenuItem disabled={!canUpdate} onClick={onEdit}>
            <PencilIcon />
            {t("components.settings.webhooks.webhook_row_actions.edit")}
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            disabled={!canDelete}
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2Icon />
            {t("components.settings.webhooks.webhook_row_actions.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}
