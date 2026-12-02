import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"

import type { PhoneNumberListResponse } from "@workspace/shared/api/phone-numbers/types"
import { PageHeader } from "@/components/page-header"
import { AddPhoneNumberForm } from "@/components/phone-numbers/add-phone-number-form"
import { PhoneNumberSheet } from "@/components/phone-numbers/phone-number-sheet"
import { PhoneNumbersDataTable } from "@/components/phone-numbers/phone-numbers-data-table"
import { TestCallButton } from "@/components/phone-numbers/test-call-button"
import { api } from "@/lib/api"
import { useTranslation } from "@/lib/i18n"

const phoneNumbersPageSearchSchema = z
  .object({
    phoneNumberId: z.uuid().optional(),
  })
  .strict()

function queryOptions() {
  return {
    queryKey: ["phone-numbers"],
    queryFn: () => api.get<PhoneNumberListResponse>("/phone-numbers"),
  }
}

export const Route = createFileRoute(
  "/(authorized)/(organization)/(sidebar)/phone-numbers/"
)({
  validateSearch: phoneNumbersPageSearchSchema,
  component: Page,
})

function Page() {
  const { t } = useTranslation()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const { data: phoneNumbers } = useSuspenseQuery(queryOptions())

  return (
    <>
      <title>{t("routes.phone_numbers.page_title")}</title>
      <PageHeader
        breadcrumbs={[{ label: t("routes.phone_numbers.breadcrumb") }]}
      >
        <TestCallButton />
        <AddPhoneNumberForm />
      </PageHeader>
      <div className="p-5 pt-0">
        <PhoneNumbersDataTable
          data={phoneNumbers}
          onPhoneNumberSelect={(phoneNumberId) => {
            navigate({ search: (prev) => ({ ...prev, phoneNumberId }) })
          }}
        />
        <PhoneNumberSheet
          phoneNumberId={search.phoneNumberId}
          open={Boolean(search.phoneNumberId)}
          onClose={() => {
            navigate({
              search: { ...search, phoneNumberId: undefined },
            })
          }}
        />
      </div>
    </>
  )
}
