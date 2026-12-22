import { Plus, Search, Webhook } from "lucide-react"
import { useState } from "react"

import type {
  FlowToolNode,
  WebhookTool,
} from "@workspace/shared/api/agent-config/types"
import { Button } from "@workspace/ui/components/button"
import { Field, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@workspace/ui/components/input-group"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import {
  ToolPickerItem,
  ToolRow,
} from "@/components/flow/sidepanel/tools/tool-row"
import {
  createWebhookToolDraft,
  WebhookToolDialog,
} from "@/components/flow/sidepanel/tools/webhook-dialog"
import { useTranslation } from "@/lib/i18n"
import { useAgentStore } from "@/stores/agent"
import { FlowSidePanelBase } from "../base"

type ToolNodePanelProps = {
  node: FlowToolNode
}

export function ToolNodePanel({ node }: ToolNodePanelProps) {
  const { t } = useTranslation()
  const readOnly = useAgentStore((state) => state.readOnly)
  const tools = useAgentStore((state) => state.config.tools)
  const setNode = useAgentStore((state) => state.setNode)
  const createTool = useAgentStore((state) => state.createTool)
  const editTool = useAgentStore((state) => state.editTool)
  const removeTool = useAgentStore((state) => state.removeTool)

  const [pickerOpen, setPickerOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [webhookDialog, setWebhookDialog] = useState<{
    tool: WebhookTool
    mode: "create" | "edit"
  } | null>(null)

  const selectedTool = tools.find((entry) => entry.id === node.data.toolId)
  const needle = query.trim().toLowerCase()
  const availableTools = tools.filter(
    (tool) => needle.length === 0 || tool.name.toLowerCase().includes(needle)
  )

  return (
    <FlowSidePanelBase title={t("components.flow.sidepanel.nodes.tool.title")}>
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
                {t("components.flow.sidepanel.nodes.tool.tool.label")}
              </FieldLabel>
              {node.data.toolId ? (
                <ToolRow
                  icon={Webhook}
                  iconClassName="text-violet-600"
                  title={selectedTool?.name ?? node.data.toolId}
                  summary={selectedTool?.description}
                  editLabel={t(
                    "components.flow.sidepanel.tools.conversation_tools.additional.edit"
                  )}
                  removeLabel={t(
                    "components.flow.sidepanel.tools.conversation_tools.additional.remove"
                  )}
                  readOnly={readOnly}
                  onEdit={() => {
                    if (selectedTool?.type === "webhook") {
                      setWebhookDialog({ tool: selectedTool, mode: "edit" })
                    }
                  }}
                  onRemove={() => removeTool(node.id, node.data.toolId)}
                />
              ) : (
                <Popover
                  open={pickerOpen}
                  onOpenChange={(open) => {
                    setPickerOpen(open)
                    if (!open) {
                      setQuery("")
                    }
                  }}
                >
                  <PopoverTrigger
                    render={
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        disabled={readOnly}
                      />
                    }
                  >
                    <Plus />
                    {t(
                      "components.flow.sidepanel.tools.conversation_tools.add_tool"
                    )}
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-(--anchor-width)!">
                    <div className="p-1.5">
                      <InputGroup>
                        <InputGroupInput
                          placeholder={t(
                            "components.flow.sidepanel.tools.conversation_tools.additional.search"
                          )}
                          value={query}
                          onChange={(event) => setQuery(event.target.value)}
                        />
                        <InputGroupAddon>
                          <Search />
                        </InputGroupAddon>
                      </InputGroup>
                    </div>
                    <ScrollArea className="flex max-h-48 flex-col">
                      <div className="flex flex-col gap-1 p-1 pt-0">
                        {availableTools.length === 0 ? (
                          <p className="py-5 text-center text-sm text-muted-foreground">
                            {t(
                              "components.flow.sidepanel.tools.conversation_tools.additional.no_matches"
                            )}
                          </p>
                        ) : (
                          availableTools.map((tool) => (
                            <ToolPickerItem
                              key={tool.id}
                              icon={Webhook}
                              iconClassName="text-violet-600"
                              title={tool.name}
                              description={tool.description}
                              onSelect={() => {
                                setNode({
                                  ...node,
                                  data: { ...node.data, toolId: tool.id },
                                })
                                setPickerOpen(false)
                                setQuery("")
                              }}
                            />
                          ))
                        )}
                      </div>
                    </ScrollArea>
                    <div className="border-t p-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() => {
                          setPickerOpen(false)
                          setQuery("")
                          setWebhookDialog({
                            tool: createWebhookToolDraft(),
                            mode: "create",
                          })
                        }}
                      >
                        <Plus />
                        {t(
                          "components.flow.sidepanel.tools.conversation_tools.additional.new_webhook"
                        )}
                      </Button>
                    </div>
                  </PopoverContent>
                </Popover>
              )}
            </Field>
          </FieldGroup>

          {webhookDialog ? (
            <WebhookToolDialog
              open
              tool={webhookDialog.tool}
              readOnly={readOnly}
              onOpenChange={(open) => {
                if (!open) {
                  setWebhookDialog(null)
                }
              }}
              onSave={(tool) => {
                if (webhookDialog.mode === "create") {
                  createTool(tool, node.id)
                } else {
                  editTool(tool)
                }
                setWebhookDialog(null)
              }}
            />
          ) : null}
        </div>
      </ScrollArea>
    </FlowSidePanelBase>
  )
}
