import { XIcon } from "lucide-react"
import { Suspense } from "react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { useTranslation } from "@/lib/i18n"
import { useAgentStore } from "@/stores/agent"

type FlowSidePanelBaseProps = {
  title: string
  children: React.ReactNode
}

export function FlowSidePanelBase({ title, children }: FlowSidePanelBaseProps) {
  const { t } = useTranslation()
  const setSidePanel = useAgentStore((state) => state.setSidePanel)

  return (
    <aside className="absolute top-3 right-3 bottom-3 z-40 flex w-95 max-w-full flex-col rounded-lg border bg-popover text-popover-foreground shadow-lg">
      <div className="flex flex-col gap-1.5 border-b p-4">
        <h2 className="font-heading text-lg font-medium text-foreground">
          {title}
        </h2>
      </div>
      <Suspense fallback={<Skeleton className="m-4 flex-1" />}>
        {children}
      </Suspense>
      <Button
        variant="ghost"
        size="icon-sm"
        className="absolute top-4 right-4"
        onClick={() => setSidePanel({ kind: "closed" })}
      >
        <XIcon />
        <span className="sr-only">
          {t("components.flow.sidepanel.base.close")}
        </span>
      </Button>
    </aside>
  )
}
