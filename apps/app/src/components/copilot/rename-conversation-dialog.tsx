import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Controller, useForm } from "react-hook-form"

import { updateCopilotConversationRequestSchema } from "@workspace/shared/api/copilot/schemas"
import type {
  CopilotConversationSummary,
  UpdateCopilotConversationRequest,
} from "@workspace/shared/api/copilot/types"
import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { toast } from "@workspace/ui/components/sonner"
import { api } from "@/lib/api"
import { useTranslation } from "@/lib/i18n"
import { zodResolverI18n } from "@/lib/zod-resolver"

type RenameConversationDialogProps = {
  conversation: Pick<CopilotConversationSummary, "id" | "title">
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function RenameConversationDialog({
  conversation,
  open,
  onOpenChange,
}: RenameConversationDialogProps) {
  const queryClient = useQueryClient()
  const { t } = useTranslation()

  const form = useForm<UpdateCopilotConversationRequest>({
    resolver: zodResolverI18n(updateCopilotConversationRequestSchema),
    defaultValues: {
      title: conversation.title ?? "",
    },
  })

  const renameMutation = useMutation({
    mutationFn: (values: UpdateCopilotConversationRequest) =>
      api.patch<CopilotConversationSummary, UpdateCopilotConversationRequest>(
        `/copilot/conversations/${conversation.id}`,
        { body: values }
      ),
    onSuccess: () => {
      onOpenChange(false)
      queryClient.invalidateQueries({
        queryKey: ["copilot", "conversations"],
      })
      queryClient.invalidateQueries({
        queryKey: ["copilot", "conversations", conversation.id],
      })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen)
        form.reset({ title: conversation.title ?? "" })
        renameMutation.reset()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t("components.copilot.rename_dialog.title")}
          </DialogTitle>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit((values) =>
            renameMutation.mutate(values)
          )}
          noValidate
        >
          <FieldGroup>
            <Controller
              name="title"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name}>
                    {t("components.copilot.rename_dialog.label")}
                  </FieldLabel>
                  <Input
                    {...field}
                    id={field.name}
                    aria-invalid={fieldState.invalid}
                    placeholder={t(
                      "components.copilot.rename_dialog.placeholder"
                    )}
                    autoComplete="off"
                    autoFocus
                    disabled={renameMutation.isPending}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </FieldGroup>

          <DialogFooter className="mt-8">
            <DialogClose
              render={
                <Button variant="outline" disabled={renameMutation.isPending} />
              }
            >
              {t("common.actions.cancel")}
            </DialogClose>
            <Button type="submit" loading={renameMutation.isPending}>
              {t("common.actions.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
