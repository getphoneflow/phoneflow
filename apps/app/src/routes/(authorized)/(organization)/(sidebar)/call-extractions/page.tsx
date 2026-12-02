import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { PlusIcon } from "lucide-react"
import { useState } from "react"

import { Button } from "@workspace/ui/components/button"
import { CallExtractionForm } from "@/components/call-extractions/call-extraction-form"
import {
  CallExtractionsDataTable,
  callExtractionsQueryOptions,
} from "@/components/call-extractions/call-extractions-data-table"
import { PageHeader } from "@/components/page-header"
import { useCheckPermission } from "@/lib/auth/permissions"
import { useTranslation } from "@/lib/i18n"

export const Route = createFileRoute(
  "/(authorized)/(organization)/(sidebar)/call-extractions/"
)({
  component: Page,
})

function Page() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const canCreate = useCheckPermission({ callExtraction: ["create"] })
  const { data } = useSuspenseQuery(callExtractionsQueryOptions())

  return (
    <>
      <title>{t("routes.call_extractions.page_title")}</title>
      <PageHeader
        breadcrumbs={[{ label: t("routes.call_extractions.breadcrumb") }]}
      >
        <Button disabled={!canCreate} onClick={() => setOpen(true)}>
          <PlusIcon />
          {t("components.call_extractions.form.trigger")}
        </Button>
        <CallExtractionForm open={open} onOpenChange={setOpen} />
      </PageHeader>
      <div className="p-5 pt-0">
        <CallExtractionsDataTable data={data} />
      </div>
    </>
  )
}
