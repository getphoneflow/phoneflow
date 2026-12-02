import { createFileRoute } from "@tanstack/react-router"

import { CreateBatchCallForm } from "@/components/batch-calls/create-batch-call-form"
import { PageHeader } from "@/components/page-header"
import { useTranslation } from "@/lib/i18n"

export const Route = createFileRoute(
  "/(authorized)/(organization)/(sidebar)/batch-calls/create/"
)({
  component: Page,
})

function Page() {
  const { t } = useTranslation()

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <title>{t("routes.batch_calls_create.page_title")}</title>
      <PageHeader
        breadcrumbs={[
          {
            label: t("routes.batch_calls_create.breadcrumb_parent"),
            to: "/batch-calls",
          },
          { label: t("routes.batch_calls_create.breadcrumb") },
        ]}
      />
      <CreateBatchCallForm />
    </div>
  )
}
