import type { FlowPressDigitNode } from "@workspace/shared/api/agent-config/types"
import { Field, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { NumberField } from "@/components/flow/sidepanel/config/fields"
import { VariableTextField } from "@/components/flow/variables/variable-text-field"
import { useTranslation } from "@/lib/i18n"
import { useAgentStore } from "@/stores/agent"
import { FlowSidePanelBase } from "../base"

type PressDigitNodePanelProps = {
  node: FlowPressDigitNode
}

export function PressDigitNodePanel({ node }: PressDigitNodePanelProps) {
  const { t } = useTranslation()
  const readOnly = useAgentStore((state) => state.readOnly)
  const setNode = useAgentStore((state) => state.setNode)

  function updateData(data: FlowPressDigitNode["data"]) {
    setNode({ ...node, data })
  }

  return (
    <FlowSidePanelBase
      title={t("components.flow.sidepanel.nodes.press_digit.title")}
    >
      <ScrollArea className="min-h-0 flex-1">
        <div className="p-4">
          <FieldGroup>
            <Field>
              <FieldLabel>
                {t("components.flow.sidepanel.nodes.name.label")}
              </FieldLabel>
              <Input
                placeholder={t(
                  "components.flow.sidepanel.nodes.name.placeholder"
                )}
                value={node.data.name ?? ""}
                readOnly={readOnly}
                onChange={(event) =>
                  updateData({ ...node.data, name: event.target.value })
                }
              />
            </Field>

            <Field>
              <FieldLabel>
                {t("components.flow.sidepanel.nodes.press_digit.digits.label")}
              </FieldLabel>
              <VariableTextField
                placeholder={t(
                  "components.flow.sidepanel.nodes.press_digit.digits.placeholder",
                  { extension: "{{extension}}" }
                )}
                value={node.data.digits ?? ""}
                readOnly={readOnly}
                onChange={(digits) => updateData({ ...node.data, digits })}
              />
            </Field>

            <NumberField
              label={t(
                "components.flow.sidepanel.nodes.press_digit.delay.label"
              )}
              min={0}
              max={10000}
              step={100}
              value={node.data.delayMs}
              readOnly={readOnly}
              onChange={(delayMs) => updateData({ ...node.data, delayMs })}
            />
          </FieldGroup>
        </div>
      </ScrollArea>
    </FlowSidePanelBase>
  )
}
