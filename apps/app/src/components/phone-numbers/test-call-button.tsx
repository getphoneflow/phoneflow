import { useMutation, useQuery } from "@tanstack/react-query"
import { PhoneOutgoingIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { Controller, useForm } from "react-hook-form"

import type {
  AgentConfigResponse,
  AgentsListResponse,
  AgentVersionConfigResponse,
  AgentVersionsListResponse,
} from "@workspace/shared/api/agents/types"
import { triggerOutboundCallRequestSchema } from "@workspace/shared/api/calls/schemas"
import type {
  CallVariableValues,
  TriggerOutboundCallRequest,
  TriggerOutboundCallResponse,
} from "@workspace/shared/api/calls/types"
import type { PhoneNumberListResponse } from "@workspace/shared/api/phone-numbers/types"
import { Button } from "@workspace/ui/components/button"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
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
  SheetTrigger,
} from "@workspace/ui/components/sheet"
import { toast } from "@workspace/ui/components/sonner"
import { formatAgentVersionLabel } from "@/components/helpers"
import {
  callVariableRecord,
  VariableValuesFields,
} from "@/components/variable-values-fields"
import { captureEvent } from "@/lib/analytics"
import { api } from "@/lib/api"
import { useCheckPermission } from "@/lib/auth/permissions"
import { useTranslation } from "@/lib/i18n"
import { zodResolverI18n } from "@/lib/zod-resolver"

type OutboundFormValues = Omit<TriggerOutboundCallRequest, "variables">

function hasSipConnection(phoneNumber: PhoneNumberListResponse[number]) {
  return Boolean(phoneNumber.sipAddress)
}

export function TestCallButton() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const canCreate = useCheckPermission({ calls: ["create"] })

  const form = useForm<OutboundFormValues>({
    resolver: zodResolverI18n(
      triggerOutboundCallRequestSchema.omit({ variables: true })
    ),
    defaultValues: {
      phoneNumberId: "",
      toNumber: "",
      agentId: "",
      agentVersionId: null,
    },
  })

  const selectedAgentId = form.watch("agentId") || undefined
  const selectedVersionId = form.watch("agentVersionId") ?? null

  const { data: phoneNumbers = [] } = useQuery({
    queryKey: ["phone-numbers"],
    queryFn: () => api.get<PhoneNumberListResponse>("/phone-numbers"),
    enabled: open,
  })

  const callablePhoneNumbers = useMemo(
    () => phoneNumbers.filter(hasSipConnection),
    [phoneNumbers]
  )

  const { data: agents = [] } = useQuery({
    queryKey: ["agents", "list"],
    queryFn: () => api.get<AgentsListResponse>("/agents"),
    enabled: open,
  })

  const { data: agentVersions = [] } = useQuery({
    queryKey: ["agents", "versions", selectedAgentId],
    queryFn: () =>
      api.get<AgentVersionsListResponse>(`/agents/${selectedAgentId}/versions`),
    enabled: open && Boolean(selectedAgentId),
  })

  const selectedVersionNumber = selectedVersionId
    ? agentVersions.find((version) => version.id === selectedVersionId)?.number
    : undefined

  const { data: config } = useQuery({
    queryKey: ["agent-config", selectedAgentId, selectedVersionId],
    queryFn: () =>
      selectedVersionId
        ? api.get<AgentVersionConfigResponse>(
            `/agents/${selectedAgentId}/versions/${selectedVersionNumber}/config`
          )
        : api.get<AgentConfigResponse>(`/agents/${selectedAgentId}/config`),
    enabled:
      open &&
      Boolean(selectedAgentId) &&
      (!selectedVersionId || selectedVersionNumber !== undefined),
  })

  const dynamicVariables = config?.dynamicVariables ?? []
  const [variableValues, setVariableValues] = useState<CallVariableValues>({})

  const callMutation = useMutation({
    mutationFn: (values: TriggerOutboundCallRequest) =>
      api.post<TriggerOutboundCallResponse, TriggerOutboundCallRequest>(
        "/calls/outbound",
        { body: values }
      ),
    onSuccess: (_, values) => {
      captureEvent("call_started", {
        channel: "phone_call",
        agent_id: values.agentId,
        agent_version_id: values.agentVersionId ?? null,
        phone_number_id: values.phoneNumberId,
      })
      toast.success(
        t("components.phone_numbers.test_call_button.toasts.started")
      )
      form.reset()
      setOpen(false)
      setVariableValues({})
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const onSubmit = (formValues: OutboundFormValues) => {
    callMutation.mutate({
      ...formValues,
      variables: callVariableRecord(dynamicVariables, variableValues),
    })
  }

  const readOnly = !canCreate || callMutation.isPending

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        form.reset()
        setVariableValues({})
        callMutation.reset()
      }}
    >
      <SheetTrigger>
        <Button variant="outline">
          <PhoneOutgoingIcon />
          {t("components.phone_numbers.test_call_button.trigger")}
        </Button>
      </SheetTrigger>
      <SheetContent className="sm:max-w-md">
        <SheetHeader>
          <SheetTitle>
            {t("components.phone_numbers.test_call_button.title")}
          </SheetTitle>
        </SheetHeader>

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <ScrollArea className="min-h-0 flex-1">
            <div className="px-4">
              <FieldGroup>
                <Controller
                  name="phoneNumberId"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={field.name}>
                        {t(
                          "components.phone_numbers.test_call_button.phone_number.label"
                        )}
                      </FieldLabel>
                      <Select
                        value={field.value || undefined}
                        onValueChange={field.onChange}
                        readOnly={readOnly}
                      >
                        <SelectTrigger id={field.name}>
                          <SelectValue
                            placeholder={t(
                              "components.phone_numbers.test_call_button.phone_number.placeholder"
                            )}
                          >
                            {field.value
                              ? callablePhoneNumbers.find(
                                  (phoneNumber) =>
                                    phoneNumber.id === field.value
                                )?.number
                              : t(
                                  "components.phone_numbers.test_call_button.phone_number.placeholder"
                                )}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {callablePhoneNumbers.map((phoneNumber) => (
                            <SelectItem
                              key={phoneNumber.id}
                              value={phoneNumber.id}
                            >
                              {phoneNumber.number}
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

                <Controller
                  name="toNumber"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={field.name}>
                        {t(
                          "components.phone_numbers.test_call_button.to_number.label"
                        )}
                      </FieldLabel>
                      <Input
                        {...field}
                        id={field.name}
                        aria-invalid={fieldState.invalid}
                        placeholder="+14155551234"
                        autoComplete="off"
                        readOnly={readOnly}
                      />
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />

                <Controller
                  name="agentId"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={field.name}>
                        {t(
                          "components.phone_numbers.test_call_button.agent.label"
                        )}
                      </FieldLabel>
                      <Select
                        value={field.value || undefined}
                        onValueChange={(value) => {
                          field.onChange(value)
                          form.setValue("agentVersionId", null)
                        }}
                        readOnly={readOnly}
                      >
                        <SelectTrigger id={field.name}>
                          <SelectValue
                            placeholder={t(
                              "components.phone_numbers.test_call_button.agent.placeholder"
                            )}
                          >
                            {field.value
                              ? agents.find((agent) => agent.id === field.value)
                                  ?.name
                              : t(
                                  "components.phone_numbers.test_call_button.agent.placeholder"
                                )}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {agents.map((agent) => (
                            <SelectItem key={agent.id} value={agent.id}>
                              {agent.name}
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

                <Controller
                  name="agentVersionId"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={field.name}>
                        {t(
                          "components.phone_numbers.test_call_button.version.label"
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
                              ? t(
                                  "components.phone_numbers.test_call_button.version.none"
                                )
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

                <VariableValuesFields
                  variables={dynamicVariables}
                  values={variableValues}
                  onValueChange={(key, value) =>
                    setVariableValues((current) => ({
                      ...current,
                      [key]: value,
                    }))
                  }
                  readOnly={readOnly}
                />
              </FieldGroup>
            </div>
          </ScrollArea>

          <SheetFooter>
            <Button
              type="submit"
              disabled={readOnly}
              loading={callMutation.isPending}
            >
              <PhoneOutgoingIcon />
              {t("components.phone_numbers.test_call_button.submit")}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}
