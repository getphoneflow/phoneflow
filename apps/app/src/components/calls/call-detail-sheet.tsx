import { useSuspenseQuery } from "@tanstack/react-query"
import { Suspense, useState } from "react"

import type { CallDetailResponse } from "@workspace/shared/api/calls/types"
import { AgentChatTranscript } from "@workspace/ui/components/agents-ui/agent-chat-transcript"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@workspace/ui/components/sheet"
import { Skeleton } from "@workspace/ui/components/skeleton"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs"
import { AgentReferenceLink } from "@/components/agents/agent-reference-link"
import { CallCostBreakdown } from "@/components/calls/call-cost-breakdown"
import { CallExtractionPanel } from "@/components/calls/call-extraction-panel"
import { CallRecordingPlayer } from "@/components/calls/call-recording-player"
import { SheetSkeleton } from "@/components/sheet-skeleton"
import { UserDateTime } from "@/components/user-timezone-provider"
import { api } from "@/lib/api"
import { env } from "@/lib/env"
import { useTranslation } from "@/lib/i18n"
import { formatDurationMs } from "@/lib/time"

function CallDetailBody({ callId }: { callId: string }) {
  const { t } = useTranslation()
  const { data: call } = useSuspenseQuery({
    queryKey: ["calls", callId],
    queryFn: () => api.get<CallDetailResponse>(`/calls/${callId}`),
    refetchInterval: (query) =>
      query.state.data?.extractionResults.some(
        (result) => result.status === "pending"
      )
        ? 2000
        : false,
  })

  const [position, setPosition] = useState<{ time: number }>()
  const startedAt = new Date(call.startedAt).getTime()
  const recordingStartedAt = new Date(call.recordingStartedAt!).getTime()
  const recordingOffset = (recordingStartedAt - startedAt) / 1000

  function onItemClick(timestamp: number) {
    setPosition({ time: Math.max(0, (timestamp - startedAt) / 1000) })
  }

  const variables = Object.entries(call.variables ?? {})
  const channelLabel =
    call.channel === "phone_call"
      ? t("components.calls.call_detail_sheet.channel.phone_call")
      : t("components.calls.call_detail_sheet.channel.web_call")
  const versionLabel = call.agentVersion
    ? t("components.calls.call_detail_sheet.version", {
        number: call.agentVersion.number,
      })
    : t("components.calls.call_detail_sheet.latest_version")

  return (
    <>
      <SheetHeader>
        <SheetTitle className="pr-8">
          <UserDateTime value={call.startedAt} /> {channelLabel}
        </SheetTitle>
        {call.channel === "phone_call" ? (
          <div className="text-sm text-muted-foreground">
            <p>
              {t("components.calls.call_detail_sheet.from")}{" "}
              <span className="font-medium text-foreground">
                {call.fromNumber}
              </span>
              {" · "}
              {t("components.calls.call_detail_sheet.to")}{" "}
              <span className="font-medium text-foreground">
                {call.toNumber}
              </span>
            </p>
          </div>
        ) : null}
        <div className="flex items-center gap-1 text-sm">
          <span className="text-muted-foreground">
            {t("components.calls.call_detail_sheet.agent")}{" "}
          </span>
          <AgentReferenceLink
            agentId={call.agentId}
            agent={call.agent}
            agentVersionId={call.agentVersionId}
            className="font-medium hover:underline"
          />
          <span className="text-muted-foreground">· {versionLabel}</span>
        </div>
        {call.durationMs && (
          <p className="text-sm text-muted-foreground">
            {t("components.calls.call_detail_sheet.duration", {
              duration: formatDurationMs(call.durationMs),
            })}
          </p>
        )}
        <div className="mt-2">
          <CallRecordingPlayer
            callId={callId}
            position={position}
            recordingOffset={recordingOffset}
          />
        </div>
      </SheetHeader>

      <Tabs
        defaultValue="transcript"
        className="min-h-0 flex-1 overflow-hidden"
      >
        <div className="shrink-0 px-4">
          <TabsList className="w-full">
            <TabsTrigger value="transcript">
              {t("components.calls.call_detail_sheet.tabs.transcript")}
            </TabsTrigger>
            <TabsTrigger value="data">
              {t("components.calls.call_detail_sheet.tabs.data")}
            </TabsTrigger>
            <TabsTrigger value="extraction">
              {t("components.calls.call_detail_sheet.tabs.extraction")}
            </TabsTrigger>
            {env.IS_CLOUD ? (
              <TabsTrigger value="cost">
                {t("components.calls.call_detail_sheet.tabs.cost")}
              </TabsTrigger>
            ) : null}
          </TabsList>
        </div>
        <TabsContent
          value="transcript"
          className="flex min-h-0 flex-col overflow-hidden"
        >
          {!call.transcript?.length ? (
            <div className="flex flex-1 items-center justify-center">
              <p className="text-sm text-muted-foreground">
                {t("components.calls.call_detail_sheet.no_transcript")}
              </p>
            </div>
          ) : (
            <AgentChatTranscript
              transcript={call.transcript}
              initial={false}
              startedAt={startedAt}
              onItemClick={onItemClick}
            />
          )}
        </TabsContent>
        <TabsContent value="data" className="min-h-0">
          <ScrollArea className="h-full">
            <div className="flex flex-col gap-6 p-4">
              <div>
                <div className="mb-4 font-medium">
                  {t("components.calls.call_detail_sheet.call")}
                </div>
                <div className="flex justify-between gap-4 pb-2">
                  <span className="text-sm text-muted-foreground">
                    {t("components.calls.call_detail_sheet.end_reason")}
                  </span>
                  <span className="text-right text-sm">
                    {call.endReason
                      ? t(`components.calls.end_reasons.${call.endReason}`)
                      : "–"}
                  </span>
                </div>
              </div>
              <div>
                <div className="mb-4 font-medium">
                  {t("components.calls.call_detail_sheet.dynamic_variables")}
                </div>
                {variables.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("components.calls.call_detail_sheet.no_variables")}
                  </p>
                ) : (
                  variables.map(([key, value]) => (
                    <div key={key} className="flex justify-between gap-4 pb-2">
                      <span className="text-sm text-muted-foreground">
                        {key}
                      </span>
                      <span className="text-right text-sm break-all">
                        {value}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </ScrollArea>
        </TabsContent>
        <TabsContent value="extraction" className="min-h-0">
          <ScrollArea className="h-full">
            <div className="flex min-h-full flex-col">
              <Suspense fallback={<Skeleton className="m-4 min-h-0 flex-1" />}>
                <CallExtractionPanel call={call} />
              </Suspense>
            </div>
          </ScrollArea>
        </TabsContent>
        {env.IS_CLOUD ? (
          <TabsContent value="cost" className="min-h-0">
            <ScrollArea className="h-full">
              <div className="flex min-h-full flex-col">
                <CallCostBreakdown call={call} />
              </div>
            </ScrollArea>
          </TabsContent>
        ) : null}
      </Tabs>
    </>
  )
}

export function CallDetailSheet({
  callId,
  open,
  onClose,
}: {
  callId?: string
  open: boolean
  onClose: () => void
}) {
  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose()
      }}
    >
      <SheetContent className="gap-0 overflow-hidden">
        <Suspense fallback={<SheetSkeleton />}>
          {callId ? <CallDetailBody callId={callId} /> : null}
        </Suspense>
      </SheetContent>
    </Sheet>
  )
}
