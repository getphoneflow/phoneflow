import { useMutation, useQueryClient } from "@tanstack/react-query"
import { ChevronDownIcon, RefreshCwIcon } from "lucide-react"

import type {
  CallExtractionRunResponse,
  CallExtractionRunResult,
  CreateCallExtractionRunResponse,
} from "@workspace/shared/api/call-extractions/types"
import type { CallDetailResponse } from "@workspace/shared/api/calls/types"
import {
  CALL_EXTRACTION_MODEL_LABELS,
  type CallExtractionModel,
} from "@workspace/shared/call-extraction/constants"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible"
import { toast } from "@workspace/ui/components/sonner"
import { Spinner } from "@workspace/ui/components/spinner"
import { formatCallCost } from "@/components/calls/call-cost-breakdown"
import { UserDateTime } from "@/components/user-timezone-provider"
import { api } from "@/lib/api"
import { useCheckPermission } from "@/lib/auth/permissions"
import { env } from "@/lib/env"
import { useTranslation } from "@/lib/i18n"

function ExtractionValue({ entry }: { entry: CallExtractionRunResult }) {
  const { t } = useTranslation()

  if (entry.status === "pending") {
    return (
      <span className="text-sm text-muted-foreground">
        {t("components.calls.call_detail_sheet.extraction.pending")}
      </span>
    )
  }

  if (entry.status === "failed") {
    return (
      <span className="text-sm text-destructive">
        {t("components.calls.call_detail_sheet.extraction.failed")}
      </span>
    )
  }

  return (
    <p className="text-sm break-all">
      {entry.value === null
        ? t("components.calls.call_detail_sheet.extraction.empty")
        : String(entry.value)}
    </p>
  )
}

function ExtractionRun({
  run,
  number,
  defaultOpen,
}: {
  run: CallExtractionRunResponse
  number: number
  defaultOpen: boolean
}) {
  const { t } = useTranslation()
  return (
    <Collapsible
      defaultOpen={defaultOpen}
      className="group/run rounded-lg border"
    >
      <CollapsibleTrigger className="flex w-full items-center gap-2 px-3 py-2 text-left">
        <span className="text-sm font-medium">
          {t("components.calls.call_detail_sheet.extraction.run", { number })}
        </span>
        <span className="flex-1 truncate text-xs text-muted-foreground">
          <UserDateTime value={run.createdAt} />
        </span>
        {run.completedAt ? null : (
          <Badge variant="secondary">
            {t("components.calls.call_detail_sheet.extraction.status.pending")}
          </Badge>
        )}
        <ChevronDownIcon className="size-4 text-muted-foreground transition-transform group-data-open/run:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="flex flex-col gap-4 border-t px-3 py-3">
          {run.results.map((entry) => (
            <div key={entry.id} className="flex flex-col gap-1">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate font-medium">{entry.name}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {t(
                      `components.calls.call_detail_sheet.extraction.types.${entry.schema.type}`
                    )}
                    {" · "}
                    {CALL_EXTRACTION_MODEL_LABELS[
                      entry.model as CallExtractionModel
                    ] ?? entry.model}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Badge
                    variant={
                      entry.status === "failed" ? "destructive" : "secondary"
                    }
                  >
                    {t(
                      `components.calls.call_detail_sheet.extraction.status.${entry.status}`
                    )}
                  </Badge>
                  {env.IS_CLOUD && entry.cost !== null ? (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {formatCallCost(Number(entry.cost))}
                    </span>
                  ) : null}
                </div>
              </div>
              <ExtractionValue entry={entry} />
            </div>
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}

export function CallExtractionPanel({ call }: { call: CallDetailResponse }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const canRerun = useCheckPermission({ callExtraction: ["update"] })
  const hasTranscript = (call.transcript?.length ?? 0) > 0
  const runs = call.extractionRuns

  const rerun = useMutation({
    mutationFn: () =>
      api.post<CreateCallExtractionRunResponse, Record<string, never>>(
        `/calls/${call.id}/extraction-runs`,
        { body: {} }
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["calls", call.id] })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  return (
    <div className="flex flex-1 flex-col gap-3 px-4 pt-1 pb-4">
      {hasTranscript ? (
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="outline"
            size="xs"
            disabled={!canRerun || rerun.isPending}
            onClick={() => rerun.mutate()}
          >
            {rerun.isPending ? <Spinner /> : <RefreshCwIcon />}
            {t("components.calls.call_detail_sheet.extraction.rerun")}
          </Button>
          {runs.length > 0 ? (
            <span className="text-sm text-muted-foreground">
              {t("components.calls.call_detail_sheet.extraction.runs", {
                count: runs.length,
              })}
            </span>
          ) : null}
        </div>
      ) : null}
      {runs.length === 0 ? (
        <div className="flex flex-1 items-center justify-center">
          <p className="text-center text-sm text-muted-foreground">
            {t("components.calls.call_detail_sheet.extraction.empty_run")}
          </p>
        </div>
      ) : (
        runs.map((run, index) => (
          <ExtractionRun
            key={run.id}
            run={run}
            number={runs.length - index}
            defaultOpen={index === 0}
          />
        ))
      )}
    </div>
  )
}
