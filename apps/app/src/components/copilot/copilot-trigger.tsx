import { BotIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { useCheckPermission } from "@/lib/auth/permissions"
import { useTranslation } from "@/lib/i18n"
import { useCopilotStore } from "@/stores/copilot"

export function CopilotTrigger() {
  const { t } = useTranslation()
  const canUse = useCheckPermission({ copilot: ["use"] })
  const open = useCopilotStore((state) => state.open)
  const toggle = useCopilotStore((state) => state.toggle)

  if (open) {
    return null
  }

  return (
    <Button
      type="button"
      variant="outline"
      disabled={!canUse}
      onClick={toggle}
      aria-label={t("components.copilot.toggle")}
    >
      <BotIcon />
      {t("components.copilot.title")}
    </Button>
  )
}
