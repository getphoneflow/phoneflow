import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"

import { analyticsGranularitySchema } from "@workspace/shared/api/analytics/schemas"
import { Dashboards } from "@/components/analytics/dashboards"
import { PageHeader } from "@/components/page-header"
import { useTranslation } from "@/lib/i18n"

const searchSchema = z.object({
  dashboardId: z.uuid().optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  granularity: analyticsGranularitySchema.optional(),
  agentIds: z.array(z.uuid()).optional(),
})

export const Route = createFileRoute(
  "/(authorized)/(organization)/(sidebar)/analytics/"
)({
  validateSearch: searchSchema,
  component: Page,
})

function Page() {
  const { t } = useTranslation()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()

  return (
    <>
      <title>{t("routes.analytics.page_title")}</title>
      <PageHeader breadcrumbs={[{ label: t("routes.analytics.breadcrumb") }]} />
      <div className="p-5 pt-0">
        <Dashboards
          search={search}
          onSearchChange={(changes) =>
            navigate({ search: { ...search, ...changes } })
          }
        />
      </div>
    </>
  )
}
