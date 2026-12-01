import { Search } from "lucide-react"

import {
  CALL_EXTRACTION_MODEL_IDS,
  CALL_EXTRACTION_MODELS,
  type CallExtractionModel,
} from "@workspace/shared/call-extraction/models"
import {
  formatUsdPerMinute,
  splitModelId,
} from "@workspace/shared/models/helpers"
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
import { ProviderIcon } from "@/components/flow/sidepanel/provider-icon"
import { env } from "@/lib/env"
import { useTranslation } from "@/lib/i18n"

type ModelOption = {
  id: CallExtractionModel
  name: string
  providerId: string
  usdPerMinute: number
}

const models: ModelOption[] = CALL_EXTRACTION_MODEL_IDS.map((id) => ({
  id,
  name: CALL_EXTRACTION_MODELS[id].name,
  providerId: splitModelId(id).providerId,
  usdPerMinute: CALL_EXTRACTION_MODELS[id].usdPerMinute,
}))

function ModelRow({ model }: { model: ModelOption }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2 text-left">
      <ProviderIcon providerId={model.providerId} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{model.name}</div>
        {env.IS_CLOUD ? (
          <div className="truncate text-xs text-muted-foreground tabular-nums">
            {formatUsdPerMinute(model.usdPerMinute)}
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function CallExtractionModelSelect({
  value,
  onValueChange,
  disabled,
}: {
  value: CallExtractionModel | undefined
  onValueChange: (value: CallExtractionModel) => void
  disabled?: boolean
}) {
  const { t } = useTranslation()

  return (
    <Combobox
      autoHighlight
      items={models}
      value={models.find((model) => model.id === value)}
      disabled={disabled}
      onValueChange={(next) => {
        if (next) onValueChange(next.id)
      }}
      itemToStringLabel={(model) => model.name}
      isItemEqualToValue={(a, b) => a.id === b.id}
    >
      <ComboboxTrigger>
        <ComboboxValue>
          {(model: ModelOption) => <ModelRow model={model} />}
        </ComboboxValue>
      </ComboboxTrigger>
      <ComboboxContent className="w-(--anchor-width) max-w-(--anchor-width) min-w-(--anchor-width)">
        <div className="p-1.5">
          <ComboboxInput
            showTrigger={false}
            placeholder={t("components.call_extractions.form.model.search")}
          >
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
          </ComboboxInput>
        </div>
        <ComboboxEmpty>
          {t("components.call_extractions.form.model.empty")}
        </ComboboxEmpty>
        <ComboboxList className="pt-0">
          {(model: ModelOption) => (
            <ComboboxItem key={model.id} value={model}>
              <ModelRow model={model} />
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
