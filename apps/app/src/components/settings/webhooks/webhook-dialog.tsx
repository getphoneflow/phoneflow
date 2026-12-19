import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  EyeIcon,
  EyeOffIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  Trash2Icon,
} from "lucide-react"
import { useState } from "react"
import { Controller, useFieldArray, useForm } from "react-hook-form"

import { webhookRequestSchema } from "@workspace/shared/api/webhooks/schemas"
import {
  type CreateWebhookResponse,
  type WebhookRequest,
  type WebhookResponse,
  type WebhookSecretResponse,
  webhookEventTypes,
} from "@workspace/shared/api/webhooks/types"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog"
import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "@workspace/ui/components/combobox"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSet,
} from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@workspace/ui/components/input-group"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { toast } from "@workspace/ui/components/sonner"
import { CopyButton } from "@/components/copy-button"
import { agentsListQueryOptions } from "@/lib/agents"
import { api } from "@/lib/api"
import { useTranslation } from "@/lib/i18n"
import { zodResolverI18n } from "@/lib/zod-resolver"

const prefix = "components.settings.webhooks.webhook_dialog"

type AgentOption = {
  value: string
  label: string
}

function SigningSecretField({ webhookId }: { webhookId: string }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [revealed, setRevealed] = useState(false)
  const [rotateOpen, setRotateOpen] = useState(false)
  const secretQueryKey = ["webhook-secret", webhookId]
  const secret = useQuery({
    queryKey: secretQueryKey,
    queryFn: () =>
      api.get<WebhookSecretResponse>(`/webhooks/${webhookId}/secret`),
    enabled: revealed,
    staleTime: Number.POSITIVE_INFINITY,
  })

  const rotate = useMutation({
    mutationFn: () =>
      api.post<WebhookSecretResponse, never>(
        `/webhooks/${webhookId}/secret`,
        {}
      ),
    onSuccess: (result) => {
      queryClient.setQueryData(secretQueryKey, result)
      setRevealed(true)
      setRotateOpen(false)
      toast.success(t(`${prefix}.secret.toasts.rotated`))
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const value =
    revealed && secret.data ? secret.data.secret : `whsec_${"•".repeat(32)}`

  return (
    <Field>
      <FieldLabel>{t(`${prefix}.secret.label`)}</FieldLabel>
      <div className="flex gap-2">
        <InputGroup className="min-w-0 flex-1">
          <InputGroupInput readOnly value={value} className="font-mono" />
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              type="button"
              size="icon-xs"
              aria-label={
                revealed
                  ? t(`${prefix}.secret.hide`)
                  : t(`${prefix}.secret.show`)
              }
              onClick={() => setRevealed((current) => !current)}
            >
              {revealed ? <EyeOffIcon /> : <EyeIcon />}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
        {revealed && secret.data ? (
          <CopyButton value={secret.data.secret} />
        ) : null}
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={t(`${prefix}.secret.rotate`)}
          onClick={() => setRotateOpen(true)}
        >
          <RefreshCwIcon />
        </Button>
      </div>
      <AlertDialog open={rotateOpen} onOpenChange={setRotateOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t(`${prefix}.secret.rotate_dialog.title`)}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(`${prefix}.secret.rotate_dialog.description`)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={rotate.isPending}>
              {t("common.actions.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              loading={rotate.isPending}
              onClick={(event) => {
                event.preventDefault()
                rotate.mutate()
              }}
            >
              {t(`${prefix}.secret.rotate`)}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Field>
  )
}

function HeaderFields({
  control,
  disabled,
}: {
  control: ReturnType<typeof useForm<WebhookRequest>>["control"]
  disabled: boolean
}) {
  const { t } = useTranslation()
  const { fields, append, remove } = useFieldArray({
    control,
    name: "headers",
  })

  return (
    <Field>
      <FieldLabel>{t(`${prefix}.headers.label`)}</FieldLabel>
      {fields.map((row, index) => (
        <div key={row.id} className="flex gap-2">
          <Controller
            name={`headers.${index}.key`}
            control={control}
            render={({ field, fieldState }) => (
              <div className="flex flex-1 flex-col gap-1">
                <Input
                  {...field}
                  placeholder={t(`${prefix}.headers.key_placeholder`)}
                  className="font-mono"
                  aria-invalid={fieldState.invalid}
                  disabled={disabled}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </div>
            )}
          />
          <Controller
            name={`headers.${index}.value`}
            control={control}
            render={({ field, fieldState }) => (
              <div className="flex flex-1 flex-col gap-1">
                <Input
                  {...field}
                  placeholder={t(`${prefix}.headers.value_placeholder`)}
                  className="font-mono"
                  aria-invalid={fieldState.invalid}
                  disabled={disabled}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </div>
            )}
          />
          <Button
            type="button"
            variant="ghost"
            className="text-destructive!"
            size="icon"
            aria-label={t(`${prefix}.headers.remove`)}
            disabled={disabled}
            onClick={() => remove(index)}
          >
            <Trash2Icon />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => append({ key: "", value: "" })}
      >
        <PlusIcon />
        {t(`${prefix}.headers.add`)}
      </Button>
    </Field>
  )
}

type WebhookDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  webhook?: WebhookResponse
}

export function WebhookDialog({
  open,
  onOpenChange,
  webhook,
}: WebhookDialogProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const anchor = useComboboxAnchor()
  const [createdSecret, setCreatedSecret] = useState<string | null>(null)
  const form = useForm<WebhookRequest>({
    resolver: zodResolverI18n(webhookRequestSchema),
    defaultValues: {
      name: webhook?.name ?? "",
      url: webhook?.url ?? "",
      events: webhook?.events ?? [],
      agentIds: webhook?.agentIds ?? [],
      headers: webhook?.headers ?? [],
    },
  })

  const agents = useQuery({ ...agentsListQueryOptions(), enabled: open })
  const agentItems: AgentOption[] = (agents.data ?? []).map((agent) => ({
    value: agent.id,
    label: agent.name,
  }))

  const save = useMutation({
    mutationFn: (
      body: WebhookRequest
    ): Promise<WebhookResponse | CreateWebhookResponse> =>
      webhook
        ? api.patch<WebhookResponse, WebhookRequest>(
            `/webhooks/${webhook.id}`,
            {
              body,
            }
          )
        : api.post<CreateWebhookResponse, WebhookRequest>("/webhooks", {
            body,
          }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["webhooks"] })
      if ("secret" in result) {
        setCreatedSecret(result.secret)
        toast.success(t(`${prefix}.toasts.created`, { name: result.name }))
        return
      }
      toast.success(t(`${prefix}.toasts.updated`, { name: result.name }))
      onOpenChange(false)
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  function handleOpenChange(next: boolean) {
    if (!next) {
      if (!webhook) form.reset()
      setCreatedSecret(null)
      save.reset()
    }
    onOpenChange(next)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col p-0">
        <ScrollArea className="flex min-h-0 flex-col">
          <div className="grid gap-6 p-6">
            {createdSecret ? (
              <>
                <DialogHeader>
                  <DialogTitle>{t(`${prefix}.created.title`)}</DialogTitle>
                  <DialogDescription>
                    {t(`${prefix}.created.description`)}
                  </DialogDescription>
                </DialogHeader>
                <div className="flex gap-2">
                  <Input readOnly value={createdSecret} className="font-mono" />
                  <CopyButton value={createdSecret} />
                </div>
                <DialogFooter>
                  <DialogClose render={<Button type="button" />}>
                    {t(`${prefix}.created.done`)}
                  </DialogClose>
                </DialogFooter>
              </>
            ) : (
              <>
                <DialogHeader>
                  <DialogTitle>
                    {webhook
                      ? t(`${prefix}.edit_title`)
                      : t(`${prefix}.create_title`)}
                  </DialogTitle>
                  <DialogDescription>
                    {webhook
                      ? t(`${prefix}.edit_description`, { name: webhook.name })
                      : t(`${prefix}.create_description`)}
                  </DialogDescription>
                </DialogHeader>
                <form
                  noValidate
                  onSubmit={form.handleSubmit((body) => save.mutate(body))}
                >
                  <FieldGroup>
                    <Controller
                      name="name"
                      control={form.control}
                      render={({ field, fieldState }) => (
                        <Field data-invalid={fieldState.invalid}>
                          <FieldLabel htmlFor="webhook-name">
                            {t(`${prefix}.name.label`)}
                          </FieldLabel>
                          <Input
                            {...field}
                            id="webhook-name"
                            placeholder={t(`${prefix}.name.placeholder`)}
                            autoFocus={!webhook}
                            aria-invalid={fieldState.invalid}
                            disabled={save.isPending}
                          />
                          {fieldState.invalid && (
                            <FieldError errors={[fieldState.error]} />
                          )}
                        </Field>
                      )}
                    />
                    <Controller
                      name="url"
                      control={form.control}
                      render={({ field, fieldState }) => (
                        <Field data-invalid={fieldState.invalid}>
                          <FieldLabel htmlFor="webhook-url">
                            {t(`${prefix}.url.label`)}
                          </FieldLabel>
                          <Input
                            {...field}
                            id="webhook-url"
                            type="url"
                            placeholder="https://example.com/webhook"
                            className="font-mono"
                            aria-invalid={fieldState.invalid}
                            disabled={save.isPending}
                          />
                          {fieldState.invalid && (
                            <FieldError errors={[fieldState.error]} />
                          )}
                        </Field>
                      )}
                    />
                    {webhook && <SigningSecretField webhookId={webhook.id} />}
                    <HeaderFields
                      control={form.control}
                      disabled={save.isPending}
                    />
                    <Controller
                      name="events"
                      control={form.control}
                      render={({ field, fieldState }) => (
                        <FieldSet
                          data-invalid={fieldState.invalid}
                          className="gap-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <FieldLabel>
                              {t(`${prefix}.events.label`)}
                            </FieldLabel>
                            <div className="gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="xs"
                                disabled={
                                  save.isPending ||
                                  field.value.length ===
                                    webhookEventTypes.length
                                }
                                onClick={() =>
                                  field.onChange([...webhookEventTypes])
                                }
                              >
                                {t("common.actions.select_all")}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="xs"
                                disabled={
                                  save.isPending || field.value.length === 0
                                }
                                onClick={() => field.onChange([])}
                              >
                                {t("common.actions.select_none")}
                              </Button>
                            </div>
                          </div>
                          <FieldGroup className="gap-3">
                            {webhookEventTypes.map((event) => (
                              <Field key={event} orientation="horizontal">
                                <Checkbox
                                  id={`webhook-event-${event}`}
                                  checked={field.value.includes(event)}
                                  disabled={save.isPending}
                                  onCheckedChange={(checked) =>
                                    field.onChange(
                                      checked
                                        ? [...field.value, event]
                                        : field.value.filter(
                                            (value) => value !== event
                                          )
                                    )
                                  }
                                />
                                <FieldLabel
                                  htmlFor={`webhook-event-${event}`}
                                  className="font-mono"
                                >
                                  {event}
                                </FieldLabel>
                              </Field>
                            ))}
                          </FieldGroup>
                          {fieldState.invalid && (
                            <FieldError errors={[fieldState.error]} />
                          )}
                        </FieldSet>
                      )}
                    />
                    <Controller
                      name="agentIds"
                      control={form.control}
                      render={({ field, fieldState }) => {
                        const selected = agentItems.filter((agent) =>
                          field.value.includes(agent.value)
                        )
                        return (
                          <Field data-invalid={fieldState.invalid}>
                            <FieldLabel>
                              {t(`${prefix}.agents.label`)}
                            </FieldLabel>
                            <Combobox
                              multiple
                              autoHighlight
                              items={agentItems}
                              value={selected}
                              onValueChange={(next: AgentOption[] | null) => {
                                field.onChange(
                                  (next ?? []).map((agent) => agent.value)
                                )
                              }}
                              itemToStringValue={(agent) => agent.label}
                              isItemEqualToValue={(item, value) =>
                                item.value === value.value
                              }
                            >
                              <ComboboxChips ref={anchor}>
                                <ComboboxValue>
                                  {(
                                    selectedAgents: AgentOption[] | undefined
                                  ) => {
                                    const chosen = selectedAgents ?? []
                                    return (
                                      <>
                                        {chosen.map((agent) => (
                                          <ComboboxChip key={agent.value}>
                                            {agent.label}
                                          </ComboboxChip>
                                        ))}
                                        <ComboboxChipsInput
                                          placeholder={
                                            chosen.length === 0
                                              ? t(
                                                  `${prefix}.agents.placeholder`
                                                )
                                              : undefined
                                          }
                                        />
                                      </>
                                    )
                                  }}
                                </ComboboxValue>
                              </ComboboxChips>
                              <ComboboxContent
                                anchor={anchor}
                                className="z-[60]"
                              >
                                <div className="p-1.5">
                                  <ComboboxInput
                                    showTrigger={false}
                                    placeholder={t("common.actions.search")}
                                  >
                                    <InputGroupAddon>
                                      <SearchIcon />
                                    </InputGroupAddon>
                                  </ComboboxInput>
                                </div>
                                <ComboboxEmpty>
                                  {t(`${prefix}.agents.empty`)}
                                </ComboboxEmpty>
                                <ComboboxList className="pt-0">
                                  {(agent: AgentOption) => (
                                    <ComboboxItem
                                      key={agent.value}
                                      value={agent}
                                    >
                                      {agent.label}
                                    </ComboboxItem>
                                  )}
                                </ComboboxList>
                              </ComboboxContent>
                            </Combobox>
                            {fieldState.invalid && (
                              <FieldError errors={[fieldState.error]} />
                            )}
                          </Field>
                        )
                      }}
                    />
                  </FieldGroup>
                  <DialogFooter className="mt-8">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => handleOpenChange(false)}
                      disabled={save.isPending}
                    >
                      {t("common.actions.cancel")}
                    </Button>
                    <Button type="submit" loading={save.isPending}>
                      {webhook
                        ? t("common.actions.save")
                        : t(`${prefix}.create_submit`)}
                    </Button>
                  </DialogFooter>
                </form>
              </>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
