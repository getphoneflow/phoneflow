import type { FlowTransferCallNode } from "@workspace/shared/api/agent-config/types"
import { Field, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { NumberField } from "@/components/flow/sidepanel/config/fields"
import { VariableTextField } from "@/components/flow/variables/variable-text-field"
import { useTranslation } from "@/lib/i18n"
import { useAgentStore } from "@/stores/agent"
import { FlowSidePanelBase } from "../base"

type TransferCallNodePanelProps = {
  node: FlowTransferCallNode
}

export function TransferCallNodePanel({ node }: TransferCallNodePanelProps) {
  const { t } = useTranslation()
  const readOnly = useAgentStore((state) => state.readOnly)
  const setNode = useAgentStore((state) => state.setNode)

  function updateData(data: FlowTransferCallNode["data"]) {
    setNode({ ...node, data })
  }

  return (
    <FlowSidePanelBase
      title={t("components.flow.sidepanel.nodes.transfer_call.title")}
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
                {t(
                  "components.flow.sidepanel.nodes.transfer_call.destination.label"
                )}
              </FieldLabel>
              <VariableTextField
                placeholder={t(
                  "components.flow.sidepanel.nodes.transfer_call.destination.placeholder",
                  { transfer_number: "{{transfer_number}}" }
                )}
                value={node.data.destination ?? ""}
                readOnly={readOnly}
                onChange={(destination) =>
                  updateData({ ...node.data, destination })
                }
              />
            </Field>

            <NumberField
              label={t(
                "components.flow.sidepanel.nodes.transfer_call.timeout.label"
              )}
              min={1}
              max={120}
              value={node.data.timeoutSec}
              readOnly={readOnly}
              onChange={(timeoutSec) =>
                updateData({ ...node.data, timeoutSec })
              }
            />
          </FieldGroup>
        </div>
      </ScrollArea>
    </FlowSidePanelBase>
  )
}
