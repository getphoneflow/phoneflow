import type { FlowSayNode } from "@workspace/shared/api/agent-config/types"
import { Field, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { VariableTextField } from "@/components/flow/variables/variable-text-field"
import { useTranslation } from "@/lib/i18n"
import { useAgentStore } from "@/stores/agent"
import { FlowSidePanelBase } from "../base"

type SayNodePanelProps = {
  node: FlowSayNode
}

export function SayNodePanel({ node }: SayNodePanelProps) {
  const { t } = useTranslation()
  const readOnly = useAgentStore((state) => state.readOnly)
  const setNode = useAgentStore((state) => state.setNode)

  return (
    <FlowSidePanelBase title={t("components.flow.sidepanel.nodes.say.title")}>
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
                  setNode({
                    ...node,
                    data: { ...node.data, name: event.target.value },
                  })
                }
              />
            </Field>

            <Field>
              <FieldLabel>
                {t("components.flow.sidepanel.nodes.say.text.label")}
              </FieldLabel>
              <VariableTextField
                multiline
                rows={6}
                placeholder={t(
                  "components.flow.sidepanel.nodes.say.text.placeholder"
                )}
                value={node.data.text ?? ""}
                readOnly={readOnly}
                onChange={(text) =>
                  setNode({
                    ...node,
                    data: { ...node.data, text },
                  })
                }
              />
            </Field>
          </FieldGroup>
        </div>
      </ScrollArea>
    </FlowSidePanelBase>
  )
}
