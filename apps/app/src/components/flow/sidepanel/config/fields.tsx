import { ChevronDownIcon } from "lucide-react"
import { Children, type ReactNode, useEffect, useState } from "react"

import { isValidParameter } from "@workspace/shared/models/parameters"
import type { Parameter } from "@workspace/shared/models/types"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { PasswordInput } from "@workspace/ui/components/password-input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Switch } from "@workspace/ui/components/switch"
import { Textarea } from "@workspace/ui/components/textarea"
import { useTranslation } from "@/lib/i18n"

export function ConfigSection({ children }: { children: ReactNode }) {
  return <FieldGroup className="gap-5">{children}</FieldGroup>
}

export function AdvancedFields({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const items = Children.toArray(children).filter(Boolean)
  if (items.length === 0) return null

  return (
    <Collapsible className="group/advanced">
      <CollapsibleTrigger className="flex w-full items-center justify-between py-1 text-sm font-medium text-muted-foreground hover:text-foreground">
        {t("components.flow.sidepanel.config.fields.advanced")}
        <ChevronDownIcon className="size-4 transition-transform group-data-open/advanced:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <FieldGroup className="gap-5 pt-4">{items}</FieldGroup>
      </CollapsibleContent>
    </Collapsible>
  )
}

export function NumberField({
  label,
  description,
  value,
  onChange,
  min,
  max,
  step = 1,
  readOnly,
}: {
  label: string
  description?: string
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  readOnly?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)

  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <Input
        type="number"
        min={min}
        max={max}
        step={step}
        readOnly={readOnly}
        disabled={readOnly}
        value={draft ?? String(value)}
        onBlur={() => setDraft(null)}
        onChange={(event) => {
          setDraft(event.target.value)
          const next = event.target.valueAsNumber
          if (Number.isFinite(next)) onChange(next)
        }}
      />
    </Field>
  )
}

export function SwitchField({
  label,
  description,
  checked,
  onCheckedChange,
  readOnly,
}: {
  label: string
  description?: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  readOnly?: boolean
}) {
  return (
    <Field orientation="horizontal">
      <FieldContent>
        <FieldLabel>{label}</FieldLabel>
        {description ? (
          <FieldDescription>{description}</FieldDescription>
        ) : null}
      </FieldContent>
      <Switch
        checked={checked}
        disabled={readOnly}
        onCheckedChange={onCheckedChange}
      />
    </Field>
  )
}

export function EnumField<T extends string>({
  label,
  description,
  value,
  options,
  onChange,
  readOnly,
  optionClassName,
}: {
  label: string
  description?: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  readOnly?: boolean
  optionClassName?: string
}) {
  const selected = options.find((option) => option.value === value)

  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <Select
        value={value}
        readOnly={readOnly}
        onValueChange={(next) => {
          if (next != null) onChange(next)
        }}
      >
        <SelectTrigger className="w-full">
          <SelectValue className={optionClassName}>
            {selected?.label ?? value}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem
              key={option.value}
              className={optionClassName}
              value={option.value}
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

export function StringListField({
  label,
  description,
  value,
  onChange,
  readOnly,
  placeholder,
}: {
  label: string
  description?: string
  value: string[]
  onChange: (value: string[]) => void
  readOnly?: boolean
  placeholder?: string
}) {
  const { t } = useTranslation()
  const serialized = value.join(", ")
  const [draft, setDraft] = useState(serialized)
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    if (!focused) setDraft(serialized)
  }, [focused, serialized])

  function commit(next: string) {
    const parts = next
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)
    onChange(parts)
  }

  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <Input
        readOnly={readOnly}
        disabled={readOnly}
        placeholder={
          placeholder ??
          t("components.flow.sidepanel.config.fields.string_list.placeholder")
        }
        value={draft}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false)
          commit(draft)
        }}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.currentTarget.blur()
          }
        }}
      />
    </Field>
  )
}

export function InputField({
  label,
  description,
  value,
  onChange,
  type = "text",
  placeholder,
  readOnly,
}: {
  label: string
  description?: string
  value: string
  onChange: (value: string) => void
  type?: "text" | "url"
  placeholder?: string
  readOnly?: boolean
}) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <Input
        type={type}
        autoComplete="off"
        placeholder={placeholder}
        readOnly={readOnly}
        disabled={readOnly}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  )
}

export function PasswordField({
  label,
  description,
  value,
  onChange,
  placeholder,
  readOnly,
}: {
  label: string
  description?: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  readOnly?: boolean
}) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <PasswordInput
        autoComplete="new-password"
        placeholder={placeholder}
        readOnly={readOnly}
        disabled={readOnly}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  )
}

export function TextField({
  label,
  description,
  value,
  onChange,
  readOnly,
}: {
  label: string
  description?: string
  value: string
  onChange: (value: string) => void
  readOnly?: boolean
}) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <Textarea
        readOnly={readOnly}
        disabled={readOnly}
        rows={3}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  )
}

export function ModelParameterField<
  Value extends string | number | boolean | string[],
>({
  parameter,
  value,
  onChange,
  label,
  description,
  readOnly,
  optionLabel,
  placeholder,
}: {
  parameter: Parameter | undefined
  value: Value | undefined
  onChange: (value: Value) => void
  label: string
  description?: string
  readOnly?: boolean
  optionLabel?: (value: string) => string
  placeholder?: string
}) {
  if (!parameter) return null

  if (parameter.type === "enum") {
    const options = parameter.options ?? []
    if (options.length === 0) return null
    return (
      <EnumField
        label={label}
        description={description}
        value={(value as string | undefined) ?? parameter.default}
        readOnly={readOnly}
        options={options.map((option) => ({
          value: option,
          label: optionLabel ? optionLabel(option) : option,
        }))}
        onChange={(next) => onChange(next as Value)}
      />
    )
  }

  if (parameter.type === "boolean") {
    return (
      <SwitchField
        label={label}
        description={description}
        checked={(value as boolean | undefined) ?? parameter.default}
        readOnly={readOnly}
        onCheckedChange={(next) => onChange(next as Value)}
      />
    )
  }

  if (parameter.type === "text" && parameter.input === "password") {
    return (
      <PasswordField
        label={label}
        description={description}
        value={(value as string | undefined) ?? parameter.default}
        placeholder={placeholder}
        readOnly={readOnly}
        onChange={(next) => onChange(next as Value)}
      />
    )
  }

  if (
    parameter.type === "text" &&
    (parameter.input === "text" || parameter.input === "url")
  ) {
    return (
      <InputField
        label={label}
        description={description}
        value={(value as string | undefined) ?? parameter.default}
        type={parameter.input}
        placeholder={placeholder}
        readOnly={readOnly}
        onChange={(next) => onChange(next as Value)}
      />
    )
  }

  if (parameter.type === "text") {
    return (
      <TextField
        label={label}
        description={description}
        value={(value as string | undefined) ?? parameter.default}
        readOnly={readOnly}
        onChange={(next) => onChange(next as Value)}
      />
    )
  }

  if (parameter.type === "strings") {
    return (
      <StringListField
        label={label}
        description={description}
        value={(value as string[] | undefined) ?? [...parameter.default]}
        readOnly={readOnly}
        placeholder={placeholder}
        onChange={(next) => onChange(next as Value)}
      />
    )
  }

  return (
    <NumberField
      label={label}
      description={description}
      value={(value as number | undefined) ?? parameter.default}
      min={parameter.min}
      max={parameter.max}
      step={parameter.step}
      readOnly={readOnly}
      onChange={(next) => {
        if (isValidParameter(parameter, next)) {
          onChange(next as Value)
        }
      }}
    />
  )
}
