import { Search } from "lucide-react"

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from "@workspace/ui/components/combobox"
import { InputGroupAddon } from "@workspace/ui/components/input-group"
import { useTranslation } from "@/lib/i18n"

export type SearchSelectOption = {
  value: string | null
  label: string
  description?: string
}

export function SearchSelect({
  id,
  options,
  value,
  onValueChange,
  placeholder,
  searchPlaceholder,
  emptyText,
  readOnly,
}: {
  id?: string
  options: SearchSelectOption[]
  value: string | null
  onValueChange: (value: string | null) => void
  placeholder?: string
  searchPlaceholder: string
  emptyText?: string
  readOnly?: boolean
}) {
  const { t } = useTranslation()

  return (
    <Combobox
      autoHighlight
      items={options}
      value={
        value === null
          ? null
          : (options.find((option) => option.value === value) ?? null)
      }
      onValueChange={(next) => {
        if (next) onValueChange(next.value)
      }}
      itemToStringLabel={(option) => option.label}
      isItemEqualToValue={(a, b) => a.value === b.value}
      readOnly={readOnly}
    >
      <ComboboxTrigger id={id} className="h-8">
        <ComboboxValue
          placeholder={
            <span className="text-muted-foreground">{placeholder}</span>
          }
        />
      </ComboboxTrigger>
      <ComboboxContent className="min-w-(--anchor-width)">
        <div className="p-1.5">
          <ComboboxInput showTrigger={false} placeholder={searchPlaceholder}>
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
          </ComboboxInput>
        </div>
        <ComboboxEmpty>
          {emptyText ?? t("common.table.no_results")}
        </ComboboxEmpty>
        <ComboboxList className="pt-0">
          {(option: SearchSelectOption) => (
            <ComboboxItem key={option.value ?? ""} value={option}>
              <span className="flex min-w-0 flex-col">
                <span className="truncate">{option.label}</span>
                {option.description && (
                  <span className="truncate text-xs text-muted-foreground">
                    {option.description}
                  </span>
                )}
              </span>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
