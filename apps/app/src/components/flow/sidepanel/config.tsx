import { ScrollArea } from "@workspace/ui/components/scroll-area"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs"
import { segmentColor } from "@/components/calls/call-cost-breakdown"
import { CallTab } from "@/components/flow/sidepanel/config/call-tab"
import { CostLatency } from "@/components/flow/sidepanel/config/cost-latency"
import { ModelTab } from "@/components/flow/sidepanel/config/model-tab"
import { TranscriberTab } from "@/components/flow/sidepanel/config/transcriber-tab"
import { VoiceTab } from "@/components/flow/sidepanel/config/voice-tab"
import { useTranslation } from "@/lib/i18n"
import { FlowSidePanelBase } from "./base"

function ColorDot({ color }: { color: string }) {
  return (
    <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
  )
}

export function ConfigPanel() {
  const { t } = useTranslation()

  return (
    <FlowSidePanelBase
      title={t("components.flow.sidepanel.config.title")}
      contentClassName="flex flex-col p-0"
    >
      <Tabs defaultValue="transcriber" className="min-h-0 flex-1 gap-0">
        <div className="flex flex-col gap-5 px-4 pt-4">
          <CostLatency />
          <TabsList className="w-full">
            <TabsTrigger value="transcriber">
              <ColorDot color={segmentColor.stt} />
              {t("components.flow.sidepanel.config.tabs.transcriber")}
            </TabsTrigger>
            <TabsTrigger value="model">
              <ColorDot color={segmentColor.llm} />
              {t("components.flow.sidepanel.config.tabs.model")}
            </TabsTrigger>
            <TabsTrigger value="voice">
              <ColorDot color={segmentColor.tts} />
              {t("components.flow.sidepanel.config.tabs.voice")}
            </TabsTrigger>
            <TabsTrigger value="call">
              {t("components.flow.sidepanel.config.tabs.call")}
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="transcriber" className="min-h-0">
          <ScrollArea className="h-full">
            <div className="p-4">
              <TranscriberTab />
            </div>
          </ScrollArea>
        </TabsContent>
        <TabsContent value="model" className="min-h-0">
          <ScrollArea className="h-full">
            <div className="p-4">
              <ModelTab />
            </div>
          </ScrollArea>
        </TabsContent>
        <TabsContent value="voice" className="min-h-0">
          <ScrollArea className="h-full">
            <div className="p-4">
              <VoiceTab />
            </div>
          </ScrollArea>
        </TabsContent>
        <TabsContent value="call" className="min-h-0">
          <ScrollArea className="h-full">
            <div className="p-4">
              <CallTab />
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>
    </FlowSidePanelBase>
  )
}
