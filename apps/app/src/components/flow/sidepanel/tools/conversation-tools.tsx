import {
  Braces,
  Keyboard,
  type LucideIcon,
  Pause,
  PhoneForwarded,
  PhoneOff,
  Plus,
  Search,
  Webhook,
} from "lucide-react"
import { useState } from "react"

import type {
  AgentTool,
  EndCallTool,
  ExtractVariablesTool,
  FlowConversationNode,
  IvrNavigationTool,
  SkipTurnTool,
  TransferCallTool,
  WebhookTool,
} from "@workspace/shared/api/agent-config/types"
import { Button } from "@workspace/ui/components/button"
import { Field, FieldLabel } from "@workspace/ui/components/field"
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
import { useTranslation } from "@/lib/i18n"
import { useAgentStore } from "@/stores/agent"
import { createEndCallDraft, EndCallDialog } from "./end-call-dialog"
import {
  createExtractVariablesDraft,
  ExtractVariablesDialog,
} from "./extract-variables-dialog"
import {
  createIvrNavigationDraft,
  IvrNavigationDialog,
} from "./ivr-navigation-dialog"
import { createSkipTurnDraft, SkipTurnDialog } from "./skip-turn-dialog"
import { ToolPickerItem, ToolRow } from "./tool-row"
import {
  createTransferCallDraft,
  TransferCallDialog,
} from "./transfer-call-dialog"
import { createWebhookToolDraft, WebhookToolDialog } from "./webhook-dialog"

type BuiltInKind =
  | "endCall"
  | "extractVariables"
  | "ivrNavigation"
  | "skipTurn"
  | "transferCall"

const builtInTools: {
  kind: BuiltInKind
  label: string
  description: string
  icon: LucideIcon
  iconClassName: string
  summary: (node: FlowConversationNode) => string | undefined
}[] = [
  {
    kind: "extractVariables",
    label:
      "components.flow.sidepanel.tools.conversation_tools.built_in.extract_variables.label",
    description:
      "components.flow.sidepanel.tools.conversation_tools.built_in.extract_variables.description",
    icon: Braces,
    iconClassName: "text-amber-600",
    summary: (node) =>
      node.data.extractVariables?.variables
        .map((variable) => `{{${variable.key}}}`)
        .join(", "),
  },
  {
    kind: "skipTurn",
    label:
      "components.flow.sidepanel.tools.conversation_tools.built_in.skip_turn.label",
    description:
      "components.flow.sidepanel.tools.conversation_tools.built_in.skip_turn.description",
    icon: Pause,
    iconClassName: "text-muted-foreground",
    summary: (node) => node.data.skipTurn?.description,
  },
  {
    kind: "transferCall",
    label:
      "components.flow.sidepanel.tools.conversation_tools.built_in.transfer_call.label",
    description:
      "components.flow.sidepanel.tools.conversation_tools.built_in.transfer_call.description",
    icon: PhoneForwarded,
    iconClassName: "text-pink-500",
    summary: (node) =>
      node.data.transferCall?.destinations
        .map((destination) => destination.number)
        .join(", "),
  },
  {
    kind: "ivrNavigation",
    label:
      "components.flow.sidepanel.tools.conversation_tools.built_in.ivr_navigation.label",
    description:
      "components.flow.sidepanel.tools.conversation_tools.built_in.ivr_navigation.description",
    icon: Keyboard,
    iconClassName: "text-orange-500",
    summary: (node) => node.data.ivrNavigation?.description,
  },
  {
    kind: "endCall",
    label:
      "components.flow.sidepanel.tools.conversation_tools.built_in.end_call.label",
    description:
      "components.flow.sidepanel.tools.conversation_tools.built_in.end_call.description",
    icon: PhoneOff,
    iconClassName: "text-red-600",
    summary: (node) => node.data.endCall?.description,
  },
]

const additionalTools: {
  type: AgentTool["type"]
  newLabel: string
  icon: LucideIcon
  iconClassName: string
  createDraft: () => AgentTool
}[] = [
  {
    type: "webhook",
    newLabel:
      "components.flow.sidepanel.tools.conversation_tools.additional.new_webhook",
    icon: Webhook,
    iconClassName: "text-violet-600",
    createDraft: createWebhookToolDraft,
  },
]

function additionalToolByType(type: AgentTool["type"]) {
  return additionalTools.find((entry) => entry.type === type)
}

function omitBuiltIn(
  data: FlowConversationNode["data"],
  kind: BuiltInKind
): FlowConversationNode["data"] {
  const { [kind]: _removed, ...rest } = data
  return rest
}

type ConversationToolsProps = {
  node: FlowConversationNode
}

export function ConversationTools({ node }: ConversationToolsProps) {
  const { t } = useTranslation()
  const readOnly = useAgentStore((state) => state.readOnly)
  const tools = useAgentStore((state) => state.config.tools)
  const setNode = useAgentStore((state) => state.setNode)
  const createTool = useAgentStore((state) => state.createTool)
  const editTool = useAgentStore((state) => state.editTool)
  const removeTool = useAgentStore((state) => state.removeTool)

  const [builtInPickerOpen, setBuiltInPickerOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [query, setQuery] = useState("")

  const [endCallDialog, setEndCallDialog] = useState<EndCallTool | null>(null)
  const [extractVariablesDialog, setExtractVariablesDialog] =
    useState<ExtractVariablesTool | null>(null)
  const [ivrNavigationDialog, setIvrNavigationDialog] =
    useState<IvrNavigationTool | null>(null)
  const [skipTurnDialog, setSkipTurnDialog] = useState<SkipTurnTool | null>(
    null
  )
  const [transferCallDialog, setTransferCallDialog] =
    useState<TransferCallTool | null>(null)
  const [webhookDialog, setWebhookDialog] = useState<{
    tool: WebhookTool
    mode: "create" | "edit"
  } | null>(null)

  const toolIds = node.data.toolIds ?? []
  const attachedTools = toolIds.map((id) => ({
    id,
    tool: tools.find((entry) => entry.id === id),
  }))
  const needle = query.trim().toLowerCase()
  const availableTools = tools.filter((tool) => {
    if (toolIds.includes(tool.id)) {
      return false
    }
    return needle.length === 0 || tool.name.toLowerCase().includes(needle)
  })

  const attachedBuiltIns = builtInTools.filter((entry) => node.data[entry.kind])
  const availableBuiltIns = builtInTools.filter(
    (entry) => !node.data[entry.kind]
  )

  function updateData(data: FlowConversationNode["data"]) {
    setNode({ ...node, data })
  }

  function openBuiltIn(kind: BuiltInKind) {
    if (kind === "endCall") {
      setEndCallDialog(node.data.endCall ?? createEndCallDraft())
      return
    }
    if (kind === "extractVariables") {
      setExtractVariablesDialog(
        node.data.extractVariables ?? createExtractVariablesDraft()
      )
      return
    }
    if (kind === "ivrNavigation") {
      setIvrNavigationDialog(
        node.data.ivrNavigation ?? createIvrNavigationDraft()
      )
      return
    }
    if (kind === "skipTurn") {
      setSkipTurnDialog(node.data.skipTurn ?? createSkipTurnDraft())
      return
    }
    setTransferCallDialog(node.data.transferCall ?? createTransferCallDraft())
  }

  return (
    <>
      <Field>
        <FieldLabel>
          {t(
            "components.flow.sidepanel.tools.conversation_tools.built_in.label"
          )}
        </FieldLabel>
        {attachedBuiltIns.map((entry) => (
          <ToolRow
            key={entry.kind}
            icon={entry.icon}
            iconClassName={entry.iconClassName}
            title={t(entry.label)}
            summary={entry.summary(node)}
            editLabel={t(
              "components.flow.sidepanel.tools.conversation_tools.built_in.edit",
              { tool: t(entry.label) }
            )}
            removeLabel={t(
              "components.flow.sidepanel.tools.conversation_tools.built_in.remove",
              { tool: t(entry.label) }
            )}
            readOnly={readOnly}
            onEdit={() => openBuiltIn(entry.kind)}
            onRemove={() => updateData(omitBuiltIn(node.data, entry.kind))}
          />
        ))}
        <Popover open={builtInPickerOpen} onOpenChange={setBuiltInPickerOpen}>
          <PopoverTrigger
            render={
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                disabled={readOnly || availableBuiltIns.length === 0}
              />
            }
          >
            <Plus />
            {t("components.flow.sidepanel.tools.conversation_tools.add_tool")}
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="w-(--anchor-width)! gap-1 p-1"
          >
            {availableBuiltIns.map((entry) => (
              <ToolPickerItem
                key={entry.kind}
                icon={entry.icon}
                iconClassName={entry.iconClassName}
                title={t(entry.label)}
                description={t(entry.description)}
                onSelect={() => {
                  setBuiltInPickerOpen(false)
                  openBuiltIn(entry.kind)
                }}
              />
            ))}
          </PopoverContent>
        </Popover>
      </Field>

      <Field>
        <FieldLabel>
          {t(
            "components.flow.sidepanel.tools.conversation_tools.additional.label"
          )}
        </FieldLabel>
        {attachedTools.map(({ id, tool }) => {
          const definition = tool ? additionalToolByType(tool.type) : undefined
          return (
            <ToolRow
              key={id}
              icon={definition?.icon ?? additionalTools[0].icon}
              iconClassName={
                definition?.iconClassName ?? additionalTools[0].iconClassName
              }
              title={tool?.name ?? id}
              summary={tool?.description}
              editLabel={t(
                "components.flow.sidepanel.tools.conversation_tools.additional.edit"
              )}
              removeLabel={t(
                "components.flow.sidepanel.tools.conversation_tools.additional.remove"
              )}
              readOnly={readOnly}
              onEdit={() => {
                if (tool?.type === "webhook") {
                  setWebhookDialog({ tool, mode: "edit" })
                }
              }}
              onRemove={() => removeTool(node.id, id)}
            />
          )
        })}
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
            {t("components.flow.sidepanel.tools.conversation_tools.add_tool")}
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
                    {tools.length === 0 || needle.length > 0
                      ? t(
                          "components.flow.sidepanel.tools.conversation_tools.additional.no_matches"
                        )
                      : t(
                          "components.flow.sidepanel.tools.conversation_tools.additional.all_attached"
                        )}
                  </p>
                ) : (
                  availableTools.map((tool) => (
                    <ToolPickerItem
                      key={tool.id}
                      icon={
                        additionalToolByType(tool.type)?.icon ??
                        additionalTools[0].icon
                      }
                      iconClassName={
                        additionalToolByType(tool.type)?.iconClassName ??
                        additionalTools[0].iconClassName
                      }
                      title={tool.name}
                      description={tool.description}
                      onSelect={() => {
                        updateData({
                          ...node.data,
                          toolIds: [...toolIds, tool.id],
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
              {additionalTools.map((entry) => (
                <Button
                  key={entry.type}
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    setPickerOpen(false)
                    setQuery("")
                    const draft = entry.createDraft()
                    if (draft.type === "webhook") {
                      setWebhookDialog({ tool: draft, mode: "create" })
                    }
                  }}
                >
                  <Plus />
                  {t(entry.newLabel)}
                </Button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      </Field>

      {endCallDialog ? (
        <EndCallDialog
          open
          tool={endCallDialog}
          readOnly={readOnly}
          onOpenChange={(open) => {
            if (!open) {
              setEndCallDialog(null)
            }
          }}
          onSave={(tool) => {
            updateData({ ...node.data, endCall: tool })
            setEndCallDialog(null)
          }}
        />
      ) : null}

      {extractVariablesDialog ? (
        <ExtractVariablesDialog
          open
          tool={extractVariablesDialog}
          readOnly={readOnly}
          onOpenChange={(open) => {
            if (!open) {
              setExtractVariablesDialog(null)
            }
          }}
          onSave={(tool) => {
            updateData({ ...node.data, extractVariables: tool })
            setExtractVariablesDialog(null)
          }}
        />
      ) : null}

      {ivrNavigationDialog ? (
        <IvrNavigationDialog
          open
          tool={ivrNavigationDialog}
          readOnly={readOnly}
          onOpenChange={(open) => {
            if (!open) {
              setIvrNavigationDialog(null)
            }
          }}
          onSave={(tool) => {
            updateData({ ...node.data, ivrNavigation: tool })
            setIvrNavigationDialog(null)
          }}
        />
      ) : null}

      {skipTurnDialog ? (
        <SkipTurnDialog
          open
          tool={skipTurnDialog}
          readOnly={readOnly}
          onOpenChange={(open) => {
            if (!open) {
              setSkipTurnDialog(null)
            }
          }}
          onSave={(tool) => {
            updateData({ ...node.data, skipTurn: tool })
            setSkipTurnDialog(null)
          }}
        />
      ) : null}

      {transferCallDialog ? (
        <TransferCallDialog
          open
          tool={transferCallDialog}
          readOnly={readOnly}
          onOpenChange={(open) => {
            if (!open) {
              setTransferCallDialog(null)
            }
          }}
          onSave={(tool) => {
            updateData({ ...node.data, transferCall: tool })
            setTransferCallDialog(null)
          }}
        />
      ) : null}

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
    </>
  )
}
