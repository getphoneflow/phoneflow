import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { type ReactElement, useState } from "react"
import { Controller, useForm } from "react-hook-form"

import { createAnalyticsDashboardRequestSchema } from "@workspace/shared/api/analytics/schemas"
import type {
  AnalyticsDashboardResponse,
  CreateAnalyticsDashboardRequest,
} from "@workspace/shared/api/analytics/types"
import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { useCheckPermission } from "@/lib/auth/permissions"
import { useTranslation } from "@/lib/i18n"
import { zodResolverI18n } from "@/lib/zod-resolver"

export function CreateDashboardDialog({ trigger }: { trigger: ReactElement }) {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate({ from: "/analytics/" })
  const queryClient = useQueryClient()
  const { t } = useTranslation()
  const canCreate = useCheckPermission({ analytics: ["create"] })

  const form = useForm<CreateAnalyticsDashboardRequest>({
    resolver: zodResolverI18n(createAnalyticsDashboardRequestSchema),
    defaultValues: { name: "" },
  })

  const createDashboardMutation = useMutation({
    mutationFn: (values: CreateAnalyticsDashboardRequest) =>
      api.post<AnalyticsDashboardResponse, CreateAnalyticsDashboardRequest>(
        "/analytics/dashboards",
        { body: values }
      ),
    onSuccess: async (dashboard) => {
      await queryClient.invalidateQueries({
        queryKey: ["analytics-dashboards"],
      })
      setOpen(false)
      form.reset()
      navigate({
        search: (prev) => ({ ...prev, dashboardId: dashboard.id }),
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
        setOpen(nextOpen)
        form.reset()
        createDashboardMutation.reset()
      }}
    >
      <DialogTrigger disabled={!canCreate} render={trigger} />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t("components.analytics.create_dashboard_dialog.title")}
          </DialogTitle>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit((values) =>
            createDashboardMutation.mutate(values)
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
                    {t("components.analytics.create_dashboard_dialog.name")}
                  </FieldLabel>
                  <Input
                    {...field}
                    id={field.name}
                    aria-invalid={fieldState.invalid}
                    autoComplete="off"
                    disabled={createDashboardMutation.isPending}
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
                  disabled={createDashboardMutation.isPending}
                />
              }
            >
              {t("common.actions.cancel")}
            </DialogClose>
            <Button type="submit" loading={createDashboardMutation.isPending}>
              {t("common.actions.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
