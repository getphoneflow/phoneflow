import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Controller, useForm } from "react-hook-form"

import { updateAnalyticsDashboardRequestSchema } from "@workspace/shared/api/analytics/schemas"
import type {
  AnalyticsDashboardResponse,
  UpdateAnalyticsDashboardRequest,
} from "@workspace/shared/api/analytics/types"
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

type RenameDashboardDialogProps = {
  dashboard: { id: string; name: string }
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function RenameDashboardDialog({
  dashboard,
  open,
  onOpenChange,
}: RenameDashboardDialogProps) {
  const queryClient = useQueryClient()
  const { t } = useTranslation()

  const form = useForm<UpdateAnalyticsDashboardRequest>({
    resolver: zodResolverI18n(updateAnalyticsDashboardRequestSchema),
    defaultValues: { name: dashboard.name },
  })

  const renameDashboardMutation = useMutation({
    mutationFn: (values: UpdateAnalyticsDashboardRequest) =>
      api.patch<AnalyticsDashboardResponse, UpdateAnalyticsDashboardRequest>(
        `/analytics/dashboards/${dashboard.id}`,
        { body: values }
      ),
    onSuccess: () => {
      onOpenChange(false)
      queryClient.invalidateQueries({ queryKey: ["analytics-dashboards"] })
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
        form.reset({ name: dashboard.name })
        renameDashboardMutation.reset()
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t("components.analytics.rename_dashboard_dialog.title")}
          </DialogTitle>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit((values) =>
            renameDashboardMutation.mutate(values)
          )}
          noValidate
        >
          <FieldGroup>
            <Controller
              name="name"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name}>
                    {t("components.analytics.rename_dashboard_dialog.name")}
                  </FieldLabel>
                  <Input
                    {...field}
                    id={field.name}
                    aria-invalid={fieldState.invalid}
                    autoComplete="off"
                    disabled={renameDashboardMutation.isPending}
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
                <Button
                  variant="outline"
                  disabled={renameDashboardMutation.isPending}
                />
              }
            >
              {t("common.actions.cancel")}
            </DialogClose>
            <Button type="submit" loading={renameDashboardMutation.isPending}>
              {t("common.actions.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
