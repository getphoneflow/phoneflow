import type { FlowStartNode } from "@workspace/shared/api/agent-config/types"
import { Field, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { Tabs, TabsList, TabsTrigger } from "@workspace/ui/components/tabs"
import { useTranslation } from "@/lib/i18n"
import { useAgentStore } from "@/stores/agent"
import { FlowSidePanelBase } from "../base"

type StartNodePanelProps = {
  node: FlowStartNode
}

export function StartNodePanel({ node }: StartNodePanelProps) {
  const { t } = useTranslation()
  const readOnly = useAgentStore((state) => state.readOnly)
  const setNode = useAgentStore((state) => state.setNode)

  return (
    <FlowSidePanelBase title={t("components.flow.sidepanel.nodes.start.title")}>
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
                {t("components.flow.sidepanel.nodes.start.first_speaker.label")}
              </FieldLabel>
              <Tabs
                value={node.data.startSpeaker ?? "agent"}
                onValueChange={(value) => {
                  if (value === "agent" || value === "user") {
                    setNode({
                      ...node,
                      data: { ...node.data, startSpeaker: value },
                    })
                  }
                }}
              >
                <TabsList>
                  <TabsTrigger value="agent" disabled={readOnly}>
                    {t(
                      "components.flow.sidepanel.nodes.start.first_speaker.agent"
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="user" disabled={readOnly}>
                    {t(
                      "components.flow.sidepanel.nodes.start.first_speaker.user"
                    )}
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </Field>
          </FieldGroup>
        </div>
      </ScrollArea>
    </FlowSidePanelBase>
  )
}
