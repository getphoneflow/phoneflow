import { Search } from "lucide-react"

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
import { InputGroupAddon } from "@workspace/ui/components/input-group"
import { useTranslation } from "@/lib/i18n"

export type SearchMultiSelectOption = {
  value: string
  label: string
  description?: string
}

export function SearchMultiSelect({
  options,
  value,
  onValueChange,
  placeholder,
  searchPlaceholder,
  emptyText,
  readOnly,
}: {
  options: SearchMultiSelectOption[]
  value: string[]
  onValueChange: (value: string[]) => void
  placeholder?: string
  searchPlaceholder: string
  emptyText?: string
  readOnly?: boolean
}) {
  const { t } = useTranslation()
  const anchor = useComboboxAnchor()

  return (
    <Combobox
      multiple
      autoHighlight
      items={options}
      value={options.filter((option) => value.includes(option.value))}
      onValueChange={(next) =>
        onValueChange(next.map((option) => option.value))
      }
      itemToStringLabel={(option) => option.label}
      isItemEqualToValue={(a, b) => a.value === b.value}
      readOnly={readOnly}
    >
      <ComboboxChips ref={anchor} className="w-full py-1">
        <ComboboxValue>
          {(selected: SearchMultiSelectOption[]) => (
            <>
              {selected.map((option) => (
                <ComboboxChip key={option.value}>{option.label}</ComboboxChip>
              ))}
              <ComboboxChipsInput
                value=""
                readOnly
                placeholder={selected.length === 0 ? placeholder : undefined}
              />
            </>
          )}
        </ComboboxValue>
      </ComboboxChips>
      <ComboboxContent anchor={anchor}>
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
          {(option: SearchMultiSelectOption) => (
            <ComboboxItem key={option.value} value={option}>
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
