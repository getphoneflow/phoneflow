import {
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { Suspense } from "react"
import { Controller, useForm } from "react-hook-form"

import type {
  AgentsListResponse,
  AgentVersionsListResponse,
} from "@workspace/shared/api/agents/types"
import { updatePhoneNumberRequestSchema } from "@workspace/shared/api/phone-numbers/schemas"
import type {
  PhoneNumberListResponse,
  PhoneNumberResponse,
  UpdatePhoneNumberRequest,
} from "@workspace/shared/api/phone-numbers/types"
import { Button } from "@workspace/ui/components/button"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@workspace/ui/components/sheet"
import { toast } from "@workspace/ui/components/sonner"
import { formatAgentVersionLabel } from "@/components/helpers"
import { SearchSelect } from "@/components/search-select"
import { SheetSkeleton } from "@/components/sheet-skeleton"
import { api } from "@/lib/api"
import { useCheckPermission } from "@/lib/auth/permissions"
import { useTranslation } from "@/lib/i18n"
import { zodResolverI18n } from "@/lib/zod-resolver"

function PhoneNumberBody({
  phoneNumberId,
  onClose,
}: {
  phoneNumberId: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const canUpdate = useCheckPermission({ phoneNumber: ["update"] })

  const { data: phoneNumbers } = useSuspenseQuery({
    queryKey: ["phone-numbers"],
    queryFn: () => api.get<PhoneNumberListResponse>("/phone-numbers"),
  })

  const { data: agents } = useSuspenseQuery({
    queryKey: ["agents", "list"],
    queryFn: () => api.get<AgentsListResponse>("/agents"),
  })

  const phoneNumber = phoneNumbers.find((item) => item.id === phoneNumberId)

  const form = useForm<UpdatePhoneNumberRequest>({
    resolver: zodResolverI18n(updatePhoneNumberRequestSchema),
    defaultValues: {
      agentId: phoneNumber?.agentId ?? null,
      agentVersionId: phoneNumber?.agentVersionId ?? null,
    },
  })

  const selectedAgentId = form.watch("agentId") ?? undefined

  const { data: agentVersions = [] } = useQuery({
    queryKey: ["agents", "versions", selectedAgentId],
    queryFn: () =>
      api.get<AgentVersionsListResponse>(`/agents/${selectedAgentId}/versions`),
    enabled: Boolean(selectedAgentId),
  })

  const saveMutation = useMutation({
    mutationFn: (values: UpdatePhoneNumberRequest) =>
      api.patch<PhoneNumberResponse, UpdatePhoneNumberRequest>(
        `/phone-numbers/${phoneNumberId}`,
        { body: values }
      ),
    onSuccess: () => {
      onClose()
      queryClient.invalidateQueries({ queryKey: ["phone-numbers"] })
      queryClient.invalidateQueries({ queryKey: ["agents", "list"] })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  if (!phoneNumber) {
    return null
  }

  const readOnly = !canUpdate || saveMutation.isPending

  return (
    <>
      <SheetHeader>
        <SheetTitle>
          {t("components.phone_numbers.phone_number_sheet.title")}
        </SheetTitle>
      </SheetHeader>

      <form
        onSubmit={form.handleSubmit((values) => saveMutation.mutate(values))}
        noValidate
        className="flex min-h-0 flex-1 flex-col"
      >
        <ScrollArea className="min-h-0 flex-1">
          <div className="px-4">
            <FieldGroup>
              <Controller
                name="agentId"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={field.name}>
                      {t(
                        "components.phone_numbers.phone_number_sheet.agent.label"
                      )}
                    </FieldLabel>
                    <SearchSelect
                      placeholder={t("common.placeholders.select_agent")}
                      searchPlaceholder={t("common.search.agents")}
                      emptyText={t("common.empty.no_agents_found")}
                      id={field.name}
                      value={field.value ?? null}
                      onValueChange={(agentId) => {
                        field.onChange(agentId)
                        form.setValue("agentVersionId", null)
                      }}
                      options={[
                        {
                          value: null,
                          label: t(
                            "components.phone_numbers.phone_number_sheet.agent.none"
                          ),
                        },
                        ...agents.map((agent) => ({
                          value: agent.id,
                          label: agent.name,
                        })),
                      ]}
                      readOnly={readOnly}
                    />
                    {fieldState.invalid && (
                      <FieldError errors={[fieldState.error]} />
                    )}
                  </Field>
                )}
              />

              <Controller
                name="agentVersionId"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={field.name}>
                      {t(
                        "components.phone_numbers.phone_number_sheet.version.label"
                      )}
                    </FieldLabel>
                    <Select
                      value={
                        selectedAgentId
                          ? (field.value ?? "draft")
                          : "no-version"
                      }
                      onValueChange={(value) =>
                        field.onChange(value === "draft" ? null : value)
                      }
                      readOnly={!selectedAgentId || readOnly}
                    >
                      <SelectTrigger id={field.name}>
                        <SelectValue>
                          {!selectedAgentId
                            ? t("common.placeholders.select_agent_first")
                            : formatAgentVersionLabel(
                                field.value
                                  ? agentVersions.find(
                                      (version) => version.id === field.value
                                    )
                                  : null,
                                t
                              )}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="draft">
                          {t("components.helpers.agent_version_draft")}
                        </SelectItem>
                        {agentVersions.map((version) => (
                          <SelectItem key={version.id} value={version.id}>
                            {formatAgentVersionLabel(version, t)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {fieldState.invalid && (
                      <FieldError errors={[fieldState.error]} />
                    )}
                  </Field>
                )}
              />
            </FieldGroup>
          </div>
        </ScrollArea>

        <SheetFooter>
          <Button
            type="submit"
            disabled={readOnly}
            loading={saveMutation.isPending}
          >
            {t("common.actions.save")}
          </Button>
        </SheetFooter>
      </form>
    </>
  )
}

export function PhoneNumberSheet({
  phoneNumberId,
  open,
  onClose,
}: {
  phoneNumberId?: string
  open: boolean
  onClose: () => void
}) {
  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose()
      }}
    >
      <SheetContent className="sm:max-w-md">
        <Suspense fallback={<SheetSkeleton />}>
          {phoneNumberId ? (
            <PhoneNumberBody
              key={phoneNumberId}
              phoneNumberId={phoneNumberId}
              onClose={onClose}
            />
          ) : null}
        </Suspense>
      </SheetContent>
    </Sheet>
  )
}
