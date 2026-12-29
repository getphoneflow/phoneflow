import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Suspense, useLayoutEffect } from "react"
import { z } from "zod"

import type {
  AgentConfigResponse,
  AgentDetailResponse,
  AgentVersionConfigResponse,
} from "@workspace/shared/api/agents/types"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { AgentAutoSave } from "@/components/agents/agent-auto-save"
import { AgentConfigButton } from "@/components/agents/agent-config-button"
import { AgentEditorActions } from "@/components/agents/agent-editor-actions"
import { AgentNameField } from "@/components/agents/agent-name-field"
import { AgentVersionSelector } from "@/components/agents/agent-version-selector"
import { PublishAgentForm } from "@/components/agents/publish-agent-form"
import { TestAgentButton } from "@/components/agents/test-agent-button"
import Canvas from "@/components/flow/canvas"
import { FlowSidePanel } from "@/components/flow/sidepanel"
import { PageHeader } from "@/components/page-header"
import { api } from "@/lib/api"
import { useCheckPermission } from "@/lib/auth/permissions"
import { useTranslation } from "@/lib/i18n"
import { useAgentStore } from "@/stores/agent"

const agentPageSearchSchema = z
  .object({
    agentVersionId: z.uuid().optional(),
  })
  .strict()

function agentQueryOptions(agentId: string) {
  return {
    queryKey: ["agents", "detail", agentId],
    queryFn: () => api.get<AgentDetailResponse>(`/agents/${agentId}`),
  }
}

function agentConfigQueryOptions(agentId: string) {
  return {
    queryKey: ["agents", "config", agentId],
    queryFn: () => api.get<AgentConfigResponse>(`/agents/${agentId}/config`),
  }
}

function agentVersionConfigQueryOptions(
  agentId: string,
  versionNumber: number
) {
  return {
    queryKey: ["agents", "version-config", agentId, versionNumber],
    queryFn: () =>
      api.get<AgentVersionConfigResponse>(
        `/agents/${agentId}/versions/${versionNumber}/config`
      ),
  }
}

export const Route = createFileRoute(
  "/(authorized)/(organization)/(sidebar)/agents/$agentId/"
)({
  validateSearch: agentPageSearchSchema,
  component: Page,
})

function AgentEditorSkeleton() {
  return (
    <>
      <header className="flex h-18 shrink-0 items-center gap-3 px-5">
        <Skeleton className="size-6" />
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-4 w-40" />
        <div className="ml-auto flex space-x-3">
          <Skeleton className="h-8 w-18" />
          <Skeleton className="h-8 w-23" />
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-8 w-23" />
          <Skeleton className="size-8" />
        </div>
      </header>
      <Skeleton className="size-full rounded-none" />
    </>
  )
}

function Page() {
  return (
    <Suspense fallback={<AgentEditorSkeleton />}>
      <AgentEditor />
    </Suspense>
  )
}

function AgentEditor() {
  const { t } = useTranslation()
  const { agentId } = Route.useParams()
  const { agentVersionId } = Route.useSearch()
  const navigate = Route.useNavigate()
  const { data: agent } = useSuspenseQuery(agentQueryOptions(agentId))
  const canUpdateAgent = useCheckPermission({ agent: ["update"] })
  const setAgent = useAgentStore((state) => state.setAgent)
  const loadAgentConfig = useAgentStore((state) => state.loadAgentConfig)
  const loadAgentVersionConfig = useAgentStore(
    (state) => state.loadAgentVersionConfig
  )
  const name = useAgentStore((state) => state.agent.name)

  const version = agentVersionId
    ? agent.versions.find((entry) => entry.id === agentVersionId)
    : undefined

  const { data: config } = useSuspenseQuery(
    version
      ? agentVersionConfigQueryOptions(agentId, version.number)
      : agentConfigQueryOptions(agentId)
  )

  useLayoutEffect(() => {
    setAgent(agent)
  }, [agent, setAgent])

  useLayoutEffect(() => {
    if (version) {
      loadAgentVersionConfig(config, version)
      return
    }

    // Version ID not found, clear it
    if (agentVersionId) {
      navigate({
        search: (prev) => ({ ...prev, agentVersionId: undefined }),
        replace: true,
      })
    }

    loadAgentConfig(config, !canUpdateAgent)
  }, [
    agentVersionId,
    version,
    config,
    canUpdateAgent,
    navigate,
    loadAgentConfig,
    loadAgentVersionConfig,
  ])

  return (
    <>
      <title>{t("routes.agents_detail.page_title", { name })}</title>
      <PageHeader
        breadcrumbs={[
          { label: t("routes.agents_detail.breadcrumb_parent"), to: "/agents" },
          { label: <AgentNameField /> },
        ]}
      >
        <AgentAutoSave />
        <TestAgentButton />
        <AgentConfigButton />
        <AgentVersionSelector />
        <PublishAgentForm />
        <AgentEditorActions agent={agent} />
      </PageHeader>
      <div className="relative flex min-h-0 flex-1">
        <Canvas />
        <FlowSidePanel />
      </div>
    </>
  )
}
