import { queryOptions } from "@tanstack/react-query"

import type { AgentsListResponse } from "@workspace/shared/api/agents/types"
import { api } from "@/lib/api"

export function agentsListQueryOptions() {
  return queryOptions({
    queryKey: ["agents", "list"],
    queryFn: () => api.get<AgentsListResponse>("/agents"),
  })
}
