import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"

import { AgentsDataTable } from "@/components/agents/agents-data-table"
import { CreateAgentForm } from "@/components/agents/create-agent-form"
import { ImportAgentForm } from "@/components/agents/import-agent-form"
import { PageHeader } from "@/components/page-header"
import { agentsListQueryOptions } from "@/lib/agents"
import { useTranslation } from "@/lib/i18n"

export const Route = createFileRoute(
  "/(authorized)/(organization)/(sidebar)/agents/"
)({
  component: Page,
})

function Page() {
  const { t } = useTranslation()
  const { data: agents } = useSuspenseQuery(agentsListQueryOptions())

  return (
    <>
      <title>{t("routes.agents.page_title")}</title>
      <PageHeader breadcrumbs={[{ label: t("routes.agents.breadcrumb") }]}>
        <ImportAgentForm />
        <CreateAgentForm />
      </PageHeader>
      <div className="p-5 pt-0">
        <AgentsDataTable data={agents} />
      </div>
    </>
  )
}
