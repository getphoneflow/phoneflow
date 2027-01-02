import type { ReactNode } from "react"

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@workspace/ui/components/resizable"
import { CopilotChat } from "@/components/copilot/copilot-chat"
import { CopilotHistory } from "@/components/copilot/copilot-history"
import { useCheckPermission } from "@/lib/auth/permissions"
import { useTranslation } from "@/lib/i18n"
import { useCopilotStore } from "@/stores/copilot"

export function CopilotLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const canUse = useCheckPermission({ copilot: ["use"] })
  const open = useCopilotStore((state) => state.open)
  const view = useCopilotStore((state) => state.view)
  const getWidth = useCopilotStore((state) => state.getWidth)
  const setWidth = useCopilotStore((state) => state.setWidth)

  return (
    <ResizablePanelGroup orientation="horizontal" className="min-w-0 flex-1">
      <ResizablePanel>{children}</ResizablePanel>

      {canUse && open && (
        <>
          <ResizableHandle withHandle />
          <ResizablePanel
            defaultSize={getWidth()}
            minSize={320}
            maxSize={600}
            groupResizeBehavior="preserve-pixel-size"
            onResize={(size) => setWidth(size.inPixels)}
          >
            <aside
              aria-label={t("components.copilot.title")}
              className="flex h-full flex-col"
            >
              {view === "history" ? <CopilotHistory /> : <CopilotChat />}
            </aside>
          </ResizablePanel>
        </>
      )}
    </ResizablePanelGroup>
  )
}
