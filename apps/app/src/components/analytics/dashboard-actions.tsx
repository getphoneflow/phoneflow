import { MoreHorizontalIcon, PencilIcon, Trash2Icon } from "lucide-react"
import { useState } from "react"

import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import { DeleteDashboardDialog } from "@/components/analytics/delete-dashboard-dialog"
import { RenameDashboardDialog } from "@/components/analytics/rename-dashboard-dialog"
import { useCheckPermission } from "@/lib/auth/permissions"
import { useTranslation } from "@/lib/i18n"

export function DashboardActions({
  dashboard,
}: {
  dashboard: { id: string; name: string }
}) {
  const [renameOpen, setRenameOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const { t } = useTranslation()
  const canUpdate = useCheckPermission({ analytics: ["update"] })
  const canDelete = useCheckPermission({ analytics: ["delete"] })

  return (
    <>
      <RenameDashboardDialog
        key={dashboard.id}
        dashboard={dashboard}
        open={renameOpen}
        onOpenChange={setRenameOpen}
      />
      <DeleteDashboardDialog
        dashboard={dashboard}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
      />
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              size="icon"
              aria-label={t("components.analytics.dashboard_actions.open")}
            />
          }
        >
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-40" align="end">
          <DropdownMenuItem
            disabled={!canUpdate}
            onClick={() => setRenameOpen(true)}
          >
            <PencilIcon />
            {t("common.actions.rename")}
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            disabled={!canDelete}
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2Icon />
            {t("common.actions.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}
