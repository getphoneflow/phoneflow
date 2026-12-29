import { HistoryIcon, PlusIcon, XIcon } from "lucide-react"
import type { ReactNode } from "react"

import { Button } from "@workspace/ui/components/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import { useTranslation } from "@/lib/i18n"
import { useCopilotStore } from "@/stores/copilot"

export function CopilotHeader({ title }: { title: ReactNode }) {
  const { t } = useTranslation()
  const view = useCopilotStore((state) => state.view)
  const toggle = useCopilotStore((state) => state.toggle)
  const openHistory = useCopilotStore((state) => state.openHistory)
  const startNewConversation = useCopilotStore(
    (state) => state.startNewConversation
  )

  return (
    <header className="flex h-18 shrink-0 items-center justify-between gap-2 px-3.5">
      <div className="flex min-w-0 flex-1 items-center text-sm font-medium">
        {title}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t("components.copilot.new_conversation")}
                onClick={startNewConversation}
              >
                <PlusIcon />
              </Button>
            }
          />
          <TooltipContent>
            {t("components.copilot.new_conversation")}
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant={view === "history" ? "secondary" : "ghost"}
                size="icon"
                aria-label={t("components.copilot.history")}
                aria-current={view === "history" ? "page" : undefined}
                onClick={openHistory}
              >
                <HistoryIcon />
              </Button>
            }
          />
          <TooltipContent>{t("components.copilot.history")}</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t("components.copilot.close")}
                onClick={toggle}
              >
                <XIcon />
              </Button>
            }
          />
          <TooltipContent>{t("components.copilot.close")}</TooltipContent>
        </Tooltip>
      </div>
    </header>
  )
}
