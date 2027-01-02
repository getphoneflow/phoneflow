import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
import { Field, FieldLabel } from "@workspace/ui/components/field"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { useTranslation } from "@/lib/i18n"

const resourceLabels = {
  organization: "components.settings.roles.role_dialog.resources.organization",
  member: "components.settings.roles.role_dialog.resources.member",
  invitation: "components.settings.roles.role_dialog.resources.invitation",
  team: "components.settings.roles.role_dialog.resources.team",
  ac: "components.settings.roles.role_dialog.resources.ac",
  agent: "components.settings.roles.role_dialog.resources.agent",
  phoneNumber: "components.settings.roles.role_dialog.resources.phone_number",
  calls: "components.settings.roles.role_dialog.resources.calls",
  billing: "components.settings.roles.role_dialog.resources.billing",
  knowledgeBase:
    "components.settings.roles.role_dialog.resources.knowledge_base",
  callExtraction:
    "components.settings.roles.role_dialog.resources.call_extraction",
  apiKey: "components.settings.roles.role_dialog.resources.api_key",
  contact: "components.settings.roles.role_dialog.resources.contact",
  analytics: "components.settings.roles.role_dialog.resources.analytics",
  webhook: "components.settings.roles.role_dialog.resources.webhook",
  copilot: "components.settings.roles.role_dialog.resources.copilot",
} satisfies Record<string, string>

const actionLabels = {
  create: "components.settings.roles.role_dialog.actions.create",
  read: "components.settings.roles.role_dialog.actions.read",
  update: "components.settings.roles.role_dialog.actions.update",
  delete: "components.settings.roles.role_dialog.actions.delete",
  cancel: "components.settings.roles.role_dialog.actions.cancel",
  purchase: "components.settings.roles.role_dialog.actions.purchase",
  use: "components.settings.roles.role_dialog.actions.use",
} satisfies Record<string, string>

export function usePermissionLabels() {
  const { t } = useTranslation()

  return {
    resourceLabel(resource: string): string {
      const key: string | undefined =
        resourceLabels[resource as keyof typeof resourceLabels]
      return key ? t(key) : resource
    },
    actionLabel(action: string): string {
      const key: string | undefined =
        actionLabels[action as keyof typeof actionLabels]
      return key ? t(key) : action
    },
  }
}

type PermissionFieldsProps = {
  statements: Record<string, readonly string[]>
  permission: Record<string, string[]>
  disabled?: boolean
  idPrefix: string
  onChange: (permission: Record<string, string[]>) => void
}

export function PermissionFields({
  statements,
  permission,
  disabled,
  idPrefix,
  onChange,
}: PermissionFieldsProps) {
  const { t } = useTranslation()
  const { resourceLabel, actionLabel } = usePermissionLabels()

  const entries = Object.entries(statements)
  const allSelected = entries.every(([resource, actions]) =>
    actions.every((action) => permission[resource]?.includes(action))
  )
  const noneSelected = entries.every(
    ([resource, actions]) =>
      !actions.some((action) => permission[resource]?.includes(action))
  )

  function toggle(resource: string, action: string, checked: boolean) {
    const actions = new Set(permission[resource] ?? [])
    if (checked) {
      actions.add(action)
    } else {
      actions.delete(action)
    }
    onChange({ ...permission, [resource]: [...actions] })
  }

  function selectAll() {
    onChange(
      Object.fromEntries(
        entries.map(([resource, actions]) => [resource, [...actions]])
      )
    )
  }

  function selectNone() {
    onChange({})
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <FieldLabel>
          {t("components.settings.permission_fields.label")}
        </FieldLabel>
        <div className="gap-1">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={disabled || allSelected}
            onClick={selectAll}
          >
            {t("common.actions.select_all")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={disabled || noneSelected}
            onClick={selectNone}
          >
            {t("common.actions.select_none")}
          </Button>
        </div>
      </div>
      <ScrollArea className="-mr-6 flex max-h-80 flex-col">
        <div className="space-y-4 pr-6 pl-1">
          {entries.map(([resource, actions]) => (
            <div key={resource} className="space-y-2">
              <div className="font-medium">{resourceLabel(resource)}</div>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {actions.map((action) => {
                  const id = `${idPrefix}-${resource}-${action}`
                  return (
                    <Field
                      key={action}
                      orientation="horizontal"
                      className="w-auto"
                    >
                      <Checkbox
                        id={id}
                        checked={
                          permission[resource]?.includes(action) ?? false
                        }
                        disabled={disabled}
                        onCheckedChange={(checked) =>
                          toggle(resource, action, checked === true)
                        }
                      />
                      <FieldLabel htmlFor={id} className="capitalize">
                        {actionLabel(action)}
                      </FieldLabel>
                    </Field>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  )
}
