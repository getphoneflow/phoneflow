import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"

import type { DeleteAnalyticsDashboardResponse } from "@workspace/shared/api/analytics/types"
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

type DeleteDashboardDialogProps = {
  dashboard: { id: string; name: string }
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function DeleteDashboardDialog({
  dashboard,
  open,
  onOpenChange,
}: DeleteDashboardDialogProps) {
  const navigate = useNavigate({ from: "/analytics/" })
  const queryClient = useQueryClient()
  const { t } = useTranslation()

  const deleteDashboardMutation = useMutation({
    mutationFn: () =>
      api.delete<DeleteAnalyticsDashboardResponse>(
        `/analytics/dashboards/${dashboard.id}`
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["analytics-dashboards"],
      })
      onOpenChange(false)
      navigate({
        search: (prev) => ({ ...prev, dashboardId: undefined }),
      })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen)
        deleteDashboardMutation.reset()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t("components.analytics.delete_dashboard_dialog.title")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t("components.analytics.delete_dashboard_dialog.description", {
              name: dashboard.name,
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteDashboardMutation.isPending}>
            {t("common.actions.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            loading={deleteDashboardMutation.isPending}
            onClick={() => deleteDashboardMutation.mutate()}
          >
            {t("common.actions.delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
