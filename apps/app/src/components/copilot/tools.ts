import type { QueryClient } from "@tanstack/react-query"
import type { AnyRouter } from "@tanstack/react-router"

import { createDefaultAgentConfig } from "@workspace/shared/agents/templates/defaults"
import { agentConfigSchema } from "@workspace/shared/api/agent-config/schemas"
import type {
  AgentConfig,
  FlowNodeConfig,
} from "@workspace/shared/api/agent-config/types"
import type {
  AgentConfigResponse,
  AgentDetailResponse,
  UpdateAgentConfigRequest,
} from "@workspace/shared/api/agents/types"
import {
  areAgentConfigsEqual,
  type EditorAgentConfig,
  validateAgentConfig,
} from "@/components/flow/agent-config"
import { api } from "@/lib/api"
import { useAgentStore } from "@/stores/agent"

type ClientToolContext = {
  router: AnyRouter
  queryClient: QueryClient
}

type ClientTool = {
  requiresApproval?: boolean
  execute: (
    input: Record<string, unknown>,
    ctx: ClientToolContext
  ) => Promise<unknown> | unknown
}

type NodePromptUpdate = {
  nodeId: string
  name?: string
  prompt?: string
  text?: string
}

function patchNodes<TNode extends FlowNodeConfig>(
  nodes: TNode[],
  updatesByNodeId: Map<string, NodePromptUpdate>
): TNode[] {
  return nodes.map((node) => {
    const patch = updatesByNodeId.get(node.id)
    if (!patch) return node

    if (node.type === "conversation") {
      return {
        ...node,
        data: {
          ...node.data,
          ...(patch.name ? { name: patch.name } : {}),
          ...(patch.prompt ? { prompt: patch.prompt } : {}),
        },
      }
    }

    if (node.type === "say") {
      return {
        ...node,
        data: {
          ...node.data,
          ...(patch.name ? { name: patch.name } : {}),
          ...(patch.text ? { text: patch.text } : {}),
        },
      }
    }

    if (patch.name) {
      return {
        ...node,
        data: {
          ...node.data,
          name: patch.name,
        },
      }
    }

    return node
  })
}

export const copilotTools: Record<string, ClientTool> = {
  list_agents: {
    execute: () => api.get("/agents"),
  },

  get_agent: {
    execute: async ({ agentId }, { router }) => {
      const store = useAgentStore.getState()
      const routeAgentId =
        router.state.location.pathname.match(/^\/agents\/([^/]+)/)?.[1]

      if (routeAgentId === agentId && store.agent.id === agentId) {
        const isValid = store.validation.success
        return {
          agent: store.agent,
          config: isValid ? store.validation.data : store.config,
          isPublished: store.agent.versions.length > 0,
          latestVersionNumber: store.agent.versions[0]?.number ?? null,
          isValid,
          validationErrors: store.flowErrors,
          editorState: {
            viewingVersionNumber: store.activeVersionNumber,
            readOnly: store.readOnly,
            hasUnsavedChanges:
              isValid &&
              !areAgentConfigsEqual(store.savedConfig, store.validation.data),
            selected:
              store.sidePanel.kind === "node"
                ? { type: "node", id: store.sidePanel.node.id }
                : store.sidePanel.kind === "edge"
                  ? { type: "edge", id: store.sidePanel.edge.id }
                  : null,
          },
        }
      }

      const [agent, config] = await Promise.all([
        api.get<AgentDetailResponse>(`/agents/${agentId}`),
        api.get<AgentConfigResponse>(`/agents/${agentId}/config`),
      ])
      const { validation, flowErrors } = validateAgentConfig(
        config as EditorAgentConfig
      )
      return {
        agent,
        config,
        isPublished: agent.versions.length > 0,
        latestVersionNumber: agent.versions[0]?.number ?? null,
        isValid: validation.success,
        validationErrors: flowErrors,
      }
    },
  },

  get_agent_version: {
    execute: ({ agentId, versionNumber }) =>
      api.get(`/agents/${agentId}/versions/${versionNumber}/config`),
  },

  create_agent: {
    requiresApproval: true,
    execute: async (
      { name, globalPrompt, conversationPrompt },
      { queryClient }
    ) => {
      const config = createDefaultAgentConfig()
      if (typeof globalPrompt === "string") {
        config.globalPrompt = globalPrompt
      }
      if (typeof conversationPrompt === "string") {
        const node = config.nodes.find((n) => n.type === "conversation")
        if (node) {
          node.data.prompt = conversationPrompt
        }
      }
      const result = await api.post("/agents", { body: { name, config } })
      queryClient.invalidateQueries({ queryKey: ["agents"] })
      return result
    },
  },

  duplicate_agent: {
    requiresApproval: true,
    execute: async ({ agentId }, { queryClient }) => {
      const result = await api.post(`/agents/${agentId}/duplicate`, {})
      queryClient.invalidateQueries({ queryKey: ["agents"] })
      return result
    },
  },

  update_agent_name: {
    requiresApproval: true,
    execute: async ({ agentId, name }, { queryClient }) => {
      const result = await api.patch(`/agents/${agentId}/name`, {
        body: { name },
      })
      queryClient.invalidateQueries({ queryKey: ["agents"] })
      return result
    },
  },

  update_agent_prompts: {
    requiresApproval: true,
    execute: async (input, { router, queryClient }) => {
      const agentId = input.agentId as string
      const globalPrompt = input.globalPrompt as string | undefined
      const nodeUpdates =
        (input.nodeUpdates as NodePromptUpdate[] | undefined) ?? []
      const updatesByNodeId = new Map(
        nodeUpdates.map((item) => [item.nodeId, item])
      )

      const store = useAgentStore.getState()
      const routeAgentId =
        router.state.location.pathname.match(/^\/agents\/([^/]+)/)?.[1]
      if (
        routeAgentId === agentId &&
        store.agent.id === agentId &&
        !store.readOnly
      ) {
        const missingNodeIds = [...updatesByNodeId.keys()].filter(
          (nodeId) => !store.config.nodes.some((n) => n.id === nodeId)
        )
        if (missingNodeIds.length > 0) {
          throw new Error(
            `Node(s) not found in agent flow: ${missingNodeIds.join(", ")}`
          )
        }

        store.setConfig({
          ...store.config,
          ...(globalPrompt !== undefined ? { globalPrompt } : {}),
          nodes: patchNodes(store.config.nodes, updatesByNodeId),
        })

        return {
          updated: true,
          agentId,
          updatedGlobalPrompt: globalPrompt !== undefined,
          updatedNodeIds: [...updatesByNodeId.keys()],
        }
      }

      const currentConfig = await api.get<AgentConfigResponse>(
        `/agents/${agentId}/config`
      )
      const missingNodeIds = [...updatesByNodeId.keys()].filter(
        (nodeId) => !currentConfig.nodes.some((n) => n.id === nodeId)
      )
      if (missingNodeIds.length > 0) {
        throw new Error(
          `Node(s) not found in agent flow: ${missingNodeIds.join(", ")}`
        )
      }

      const nextConfig: AgentConfig = {
        ...currentConfig,
        ...(globalPrompt !== undefined ? { globalPrompt } : {}),
        nodes: patchNodes(currentConfig.nodes, updatesByNodeId),
      }
      const validated = agentConfigSchema.parse(nextConfig)

      await api.patch<AgentConfigResponse, UpdateAgentConfigRequest>(
        `/agents/${agentId}/config`,
        { body: { config: validated } }
      )
      queryClient.invalidateQueries({ queryKey: ["agents"] })

      return {
        updated: true,
        agentId,
        updatedGlobalPrompt: globalPrompt !== undefined,
        updatedNodeIds: [...updatesByNodeId.keys()],
      }
    },
  },

  publish_agent: {
    requiresApproval: true,
    execute: async ({ agentId, name, description }, { queryClient }) => {
      const result = await api.post(`/agents/${agentId}/publish`, {
        body: { name, description },
      })
      queryClient.invalidateQueries({ queryKey: ["agents"] })
      return result
    },
  },

  list_knowledge_base_documents: {
    execute: () => api.get("/knowledge-base"),
  },

  list_call_extractions: {
    execute: () => api.get("/call-extractions"),
  },

  create_call_extraction: {
    requiresApproval: true,
    execute: async (input, { queryClient }) => {
      const result = await api.post("/call-extractions", { body: input })
      queryClient.invalidateQueries({ queryKey: ["call-extractions"] })
      return result
    },
  },

  update_call_extraction: {
    requiresApproval: true,
    execute: async ({ callExtractionId, ...body }, { queryClient }) => {
      const result = await api.patch(`/call-extractions/${callExtractionId}`, {
        body,
      })
      queryClient.invalidateQueries({ queryKey: ["call-extractions"] })
      return result
    },
  },

  rerun_call_extraction: {
    requiresApproval: true,
    execute: async ({ callId }, { queryClient }) => {
      const result = await api.post(`/calls/${callId}/extraction-runs`, {})
      queryClient.invalidateQueries({ queryKey: ["calls"] })
      return result
    },
  },

  list_phone_numbers: {
    execute: () => api.get("/phone-numbers"),
  },

  update_phone_number: {
    requiresApproval: true,
    execute: async (
      { phoneNumberId, agentId, agentVersionId },
      { queryClient }
    ) => {
      const result = await api.patch(`/phone-numbers/${phoneNumberId}`, {
        body: { agentId, agentVersionId: agentVersionId ?? null },
      })
      queryClient.invalidateQueries({ queryKey: ["phone-numbers"] })
      queryClient.invalidateQueries({ queryKey: ["agents"] })
      return result
    },
  },

  list_batch_calls: {
    execute: () => api.get("/batch-calls"),
  },

  create_batch_call: {
    requiresApproval: true,
    execute: async (input, { queryClient }) => {
      const result = await api.post("/batch-calls", { body: input })
      queryClient.invalidateQueries({ queryKey: ["batch-calls"] })
      return result
    },
  },

  list_analytics_dashboards: {
    execute: () => api.get("/analytics/dashboards"),
  },

  run_analytics_query: {
    execute: (input) => api.post("/analytics/query", { body: input }),
  },

  list_calls: {
    execute: ({ agentId, fromNumber, toNumber, ...rest }) => {
      const params = new URLSearchParams()
      if (agentId !== undefined) params.set("agentIds", String(agentId))
      if (fromNumber !== undefined)
        params.set("fromNumbers", String(fromNumber))
      if (toNumber !== undefined) params.set("toNumbers", String(toNumber))
      for (const [key, value] of Object.entries(rest)) {
        if (value !== undefined) params.set(key, String(value))
      }
      return api.get(`/calls?${params}`)
    },
  },

  get_call: {
    execute: ({ callId }) => api.get(`/calls/${callId}`),
  },

  list_contacts: {
    execute: ({ page, q }) => {
      const params = new URLSearchParams()
      if (page !== undefined) params.set("page", String(page))
      if (q !== undefined) params.set("q", String(q))
      return api.get(`/contacts?${params}`)
    },
  },

  get_contact: {
    execute: ({ contactId }) => api.get(`/contacts/${contactId}`),
  },

  list_webhooks: {
    execute: () => api.get("/webhooks"),
  },

  navigate_to: {
    execute: async ({ path }, { router }) => {
      await router.navigate({ to: path as never })
      return { navigatedTo: path }
    },
  },

  focus_flow_node: {
    execute: ({ nodeId }) => {
      const store = useAgentStore.getState()
      const targetNode = store.config.nodes.find((n) => n.id === nodeId)
      if (!targetNode) {
        throw new Error("Node is not present on the currently open canvas")
      }
      store.selectNode(targetNode)
      return { focused: true, nodeId }
    },
  },
}
