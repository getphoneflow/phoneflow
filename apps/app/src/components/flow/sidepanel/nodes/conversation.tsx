import type { FlowConversationNode } from "@workspace/shared/api/agent-config/types"
import { Field, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { NodeKnowledgeBase } from "@/components/flow/sidepanel/nodes/knowledge-base"
import { ConversationTools } from "@/components/flow/sidepanel/tools/conversation-tools"
import { VariableTextField } from "@/components/flow/variables/variable-text-field"
import { useTranslation } from "@/lib/i18n"
import { useAgentStore } from "@/stores/agent"
import { FlowSidePanelBase } from "../base"

type ConversationNodePanelProps = {
  node: FlowConversationNode
}

export function ConversationNodePanel({ node }: ConversationNodePanelProps) {
  const { t } = useTranslation()
  const readOnly = useAgentStore((state) => state.readOnly)
  const setNode = useAgentStore((state) => state.setNode)

  return (
    <FlowSidePanelBase
      title={t("components.flow.sidepanel.nodes.conversation.title")}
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
                  setNode({
                    ...node,
                    data: { ...node.data, name: event.target.value },
                  })
                }
              />
            </Field>

            <Field>
              <FieldLabel>
                {t("components.flow.sidepanel.nodes.conversation.prompt.label")}
              </FieldLabel>
              <VariableTextField
                multiline
                rows={8}
                placeholder={t(
                  "components.flow.sidepanel.nodes.conversation.prompt.placeholder"
                )}
                value={node.data.prompt ?? ""}
                readOnly={readOnly}
                onChange={(prompt) =>
                  setNode({
                    ...node,
                    data: {
                      ...node.data,
                      prompt,
                    },
                  })
                }
              />
            </Field>

            <NodeKnowledgeBase node={node} />
            <ConversationTools node={node} />
          </FieldGroup>
        </div>
      </ScrollArea>
    </FlowSidePanelBase>
  )
}
