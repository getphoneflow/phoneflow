import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { PlusIcon } from "lucide-react"

import type { BatchCallListResponse } from "@workspace/shared/api/batch-calls/types"
import { Button } from "@workspace/ui/components/button"
import { BatchCallsDataTable } from "@/components/batch-calls/batch-calls-data-table"
import { PageHeader } from "@/components/page-header"
import { api } from "@/lib/api"
import { useCheckPermission } from "@/lib/auth/permissions"
import { useTranslation } from "@/lib/i18n"

function batchCallsQueryOptions() {
  return {
    queryKey: ["batch-calls"],
    queryFn: () => api.get<BatchCallListResponse>("/batch-calls"),
  }
}

export const Route = createFileRoute(
  "/(authorized)/(organization)/(sidebar)/batch-calls/"
)({
  component: Page,
})

function Page() {
  const { t } = useTranslation()
  const canCreate = useCheckPermission({ calls: ["create"] })
  const { data: batchCalls } = useSuspenseQuery(batchCallsQueryOptions())

  return (
    <>
      <title>{t("routes.batch_calls.page_title")}</title>
      <PageHeader breadcrumbs={[{ label: t("routes.batch_calls.breadcrumb") }]}>
        <Button
          render={<Link to="/batch-calls/create" />}
          disabled={!canCreate}
        >
          <PlusIcon />
          {t("routes.batch_calls.create_batch_call")}
        </Button>
      </PageHeader>
      <div className="p-5 pt-0">
        <BatchCallsDataTable data={batchCalls} />
      </div>
    </>
  )
}
