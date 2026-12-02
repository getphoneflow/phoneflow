import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { PlusIcon } from "lucide-react"
import { useState } from "react"

import { Button } from "@workspace/ui/components/button"
import { AddKnowledgeBaseDocumentForm } from "@/components/knowledge-base/add-document-form"
import { knowledgeBaseDocumentsQueryOptions } from "@/components/knowledge-base/documents"
import { KnowledgeBaseDocumentsDataTable } from "@/components/knowledge-base/documents-data-table"
import { PageHeader } from "@/components/page-header"
import { useCheckPermission } from "@/lib/auth/permissions"
import { useTranslation } from "@/lib/i18n"

export const Route = createFileRoute(
  "/(authorized)/(organization)/(sidebar)/knowledge-base/"
)({
  component: Page,
})

function Page() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const canCreate = useCheckPermission({ knowledgeBase: ["create"] })
  const { data: documents } = useSuspenseQuery(
    knowledgeBaseDocumentsQueryOptions()
  )

  return (
    <>
      <title>{t("routes.knowledge_base.page_title")}</title>
      <PageHeader
        breadcrumbs={[{ label: t("routes.knowledge_base.breadcrumb") }]}
      >
        <Button disabled={!canCreate} onClick={() => setOpen(true)}>
          <PlusIcon />
          {t("components.knowledge_base.add_form.trigger")}
        </Button>
        <AddKnowledgeBaseDocumentForm open={open} onOpenChange={setOpen} />
      </PageHeader>
      <div className="p-5 pt-0">
        <KnowledgeBaseDocumentsDataTable data={documents} />
      </div>
    </>
  )
}
