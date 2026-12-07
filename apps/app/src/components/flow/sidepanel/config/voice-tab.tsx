import type { AgentConfig } from "@workspace/shared/api/agent-config/types"
import {
  getModelParameters,
  withTtsModel,
  withTtsVoice,
} from "@workspace/shared/models/parameters"
import { withInterruptionEnabled } from "@workspace/shared/models/turn-handling"
import { Field, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { BackgroundAudioSelect } from "@/components/flow/sidepanel/background-audio-select"
import {
  AdvancedFields,
  ConfigSection,
  ModelParameterField,
  NumberField,
  SwitchField,
} from "@/components/flow/sidepanel/config/fields"
import { ModelSelect } from "@/components/flow/sidepanel/model-select"
import { VoiceSelect } from "@/components/flow/sidepanel/voice-select"
import { useTranslation } from "@/lib/i18n"
import { useAgentStore } from "@/stores/agent"

type TurnHandling = AgentConfig["turnHandling"]
type Interruption = TurnHandling["interruption"]

export function VoiceTab() {
  const { t } = useTranslation()
  const readOnly = useAgentStore((state) => state.readOnly)
  const config = useAgentStore((state) => state.config)
  const setConfig = useAgentStore((state) => state.setConfig)

  const tts = config.tts
  const parameters = getModelParameters("tts", tts.model, tts.voice)?.parameters
  const backgroundAudio = config.backgroundAudio
  const turn = config.turnHandling
  const interruption = turn.interruption

  function patchTts(partial: Partial<AgentConfig["tts"]>) {
    setConfig({ ...config, tts: { ...tts, ...partial } })
  }

  function setInterruption(interruption: Interruption) {
    setConfig({
      ...config,
      turnHandling: { ...turn, interruption },
    })
  }

  return (
    <ConfigSection>
      <ModelSelect
        kind="tts"
        label={t("components.flow.sidepanel.config.voice_tab.model.label")}
        modelId={tts.model}
        readOnly={readOnly}
        onModelChange={(model) => setConfig(withTtsModel(config, model))}
      />

      <VoiceSelect
        modelId={tts.model}
        voiceId={tts.voice}
        readOnly={readOnly}
        onVoiceChange={(voiceId) => setConfig(withTtsVoice(config, voiceId))}
      />

      <ModelParameterField
        parameter={parameters?.language}
        value={tts.language}
        label={t("components.flow.sidepanel.config.fields.language.label")}
        readOnly={readOnly}
        onChange={(language) => patchTts({ language })}
      />

      <ModelParameterField
        parameter={parameters?.speed}
        value={tts.speed}
        label={t("components.flow.sidepanel.config.voice_tab.speed.label")}
        description={t(
          "components.flow.sidepanel.config.voice_tab.speed.description"
        )}
        readOnly={readOnly}
        onChange={(speed) => patchTts({ speed })}
      />

      <ModelParameterField
        parameter={parameters?.speedAlpha}
        value={tts.speedAlpha}
        label={t(
          "components.flow.sidepanel.config.voice_tab.speed_alpha.label"
        )}
        description={t(
          "components.flow.sidepanel.config.voice_tab.speed_alpha.description"
        )}
        readOnly={readOnly}
        onChange={(speedAlpha) => patchTts({ speedAlpha })}
      />

      <ModelParameterField
        parameter={parameters?.instructions}
        value={tts.instructions}
        label={t(
          "components.flow.sidepanel.config.voice_tab.instructions.label"
        )}
        description={t(
          "components.flow.sidepanel.config.voice_tab.instructions.description"
        )}
        readOnly={readOnly}
        onChange={(instructions) => patchTts({ instructions })}
      />

      <ModelParameterField
        parameter={parameters?.latencyMode}
        value={tts.latencyMode}
        label={t(
          "components.flow.sidepanel.config.voice_tab.latency_mode.label"
        )}
        description={t(
          "components.flow.sidepanel.config.voice_tab.latency_mode.description"
        )}
        readOnly={readOnly}
        optionLabel={(value) =>
          t(
            `components.flow.sidepanel.config.voice_tab.latency_mode.options.${value}`
          )
        }
        onChange={(latencyMode) => patchTts({ latencyMode })}
      />

      <div className="grid grid-cols-5 items-end gap-4">
        <div className="col-span-3">
          <BackgroundAudioSelect
            value={backgroundAudio?.sound}
            readOnly={readOnly}
            onValueChange={(sound) => {
              if (sound) {
                setConfig({
                  ...config,
                  backgroundAudio: {
                    sound,
                    volume: backgroundAudio?.volume ?? 0.8,
                  },
                })
                return
              }

              const { backgroundAudio: _, ...rest } = config
              setConfig(rest)
            }}
          />
        </div>
        <Field className="col-span-2">
          <FieldLabel>
            {t("components.flow.sidepanel.config.voice_tab.volume.label")}
          </FieldLabel>
          <Input
            type="number"
            min={0}
            max={1}
            step={0.1}
            disabled={!backgroundAudio || readOnly}
            readOnly={readOnly}
            value={backgroundAudio?.volume ?? 0.8}
            onChange={(event) => {
              if (!backgroundAudio) return
              setConfig({
                ...config,
                backgroundAudio: {
                  ...backgroundAudio,
                  volume: Number(event.target.value),
                },
              })
            }}
          />
        </Field>
      </div>

      <SwitchField
        label={t(
          "components.flow.sidepanel.config.voice_tab.interruptions.label"
        )}
        description={t(
          "components.flow.sidepanel.config.voice_tab.interruptions.description"
        )}
        checked={interruption.enabled}
        readOnly={readOnly}
        onCheckedChange={(enabled) =>
          setInterruption(withInterruptionEnabled(enabled))
        }
      />

      <AdvancedFields>
        {interruption.enabled ? (
          <>
            <SwitchField
              label={t(
                "components.flow.sidepanel.config.voice_tab.discard_uninterruptible_audio.label"
              )}
              description={t(
                "components.flow.sidepanel.config.voice_tab.discard_uninterruptible_audio.description"
              )}
              checked={interruption.discardAudioIfUninterruptible}
              readOnly={readOnly}
              onCheckedChange={(discardAudioIfUninterruptible) =>
                setInterruption({
                  ...interruption,
                  discardAudioIfUninterruptible,
                })
              }
            />

            <NumberField
              label={t(
                "components.flow.sidepanel.config.voice_tab.min_interruption_duration.label"
              )}
              description={t(
                "components.flow.sidepanel.config.voice_tab.min_interruption_duration.description"
              )}
              value={interruption.minDuration}
              min={0}
              step={50}
              readOnly={readOnly}
              onChange={(minDuration) =>
                setInterruption({ ...interruption, minDuration })
              }
            />

            <NumberField
              label={t(
                "components.flow.sidepanel.config.voice_tab.min_interruption_words.label"
              )}
              description={t(
                "components.flow.sidepanel.config.voice_tab.min_interruption_words.description"
              )}
              value={interruption.minWords}
              min={0}
              step={1}
              readOnly={readOnly}
              onChange={(minWords) =>
                setInterruption({ ...interruption, minWords })
              }
            />

            <NumberField
              label={t(
                "components.flow.sidepanel.config.voice_tab.false_interruption_timeout.label"
              )}
              description={t(
                "components.flow.sidepanel.config.voice_tab.false_interruption_timeout.description"
              )}
              value={interruption.falseInterruptionTimeout}
              min={0}
              step={50}
              readOnly={readOnly}
              onChange={(falseInterruptionTimeout) =>
                setInterruption({ ...interruption, falseInterruptionTimeout })
              }
            />

            <SwitchField
              label={t(
                "components.flow.sidepanel.config.voice_tab.resume_after_false_interruption.label"
              )}
              description={t(
                "components.flow.sidepanel.config.voice_tab.resume_after_false_interruption.description"
              )}
              checked={interruption.resumeFalseInterruption}
              readOnly={readOnly}
              onCheckedChange={(resumeFalseInterruption) =>
                setInterruption({ ...interruption, resumeFalseInterruption })
              }
            />
          </>
        ) : null}

        <ModelParameterField
          parameter={parameters?.stability}
          value={tts.stability}
          label={t(
            "components.flow.sidepanel.config.voice_tab.stability.label"
          )}
          description={t(
            "components.flow.sidepanel.config.voice_tab.stability.description"
          )}
          readOnly={readOnly}
          onChange={(stability) => patchTts({ stability })}
        />

        <ModelParameterField
          parameter={parameters?.similarityBoost}
          value={tts.similarityBoost}
          label={t(
            "components.flow.sidepanel.config.voice_tab.similarity_boost.label"
          )}
          description={t(
            "components.flow.sidepanel.config.voice_tab.similarity_boost.description"
          )}
          readOnly={readOnly}
          onChange={(similarityBoost) => patchTts({ similarityBoost })}
        />

        <ModelParameterField
          parameter={parameters?.style}
          value={tts.style}
          label={t("components.flow.sidepanel.config.voice_tab.style.label")}
          description={t(
            "components.flow.sidepanel.config.voice_tab.style.description"
          )}
          readOnly={readOnly}
          onChange={(style) => patchTts({ style })}
        />

        <ModelParameterField
          parameter={parameters?.speakerBoost}
          value={tts.speakerBoost}
          label={t(
            "components.flow.sidepanel.config.voice_tab.speaker_boost.label"
          )}
          description={t(
            "components.flow.sidepanel.config.voice_tab.speaker_boost.description"
          )}
          readOnly={readOnly}
          onChange={(speakerBoost) => patchTts({ speakerBoost })}
        />

        <ModelParameterField
          parameter={parameters?.temperature}
          value={tts.temperature}
          label={t(
            "components.flow.sidepanel.config.voice_tab.temperature.label"
          )}
          description={t(
            "components.flow.sidepanel.config.voice_tab.temperature.description"
          )}
          readOnly={readOnly}
          onChange={(temperature) => patchTts({ temperature })}
        />

        <ModelParameterField
          parameter={parameters?.topP}
          value={tts.topP}
          label={t("components.flow.sidepanel.config.voice_tab.top_p.label")}
          description={t(
            "components.flow.sidepanel.config.voice_tab.top_p.description"
          )}
          readOnly={readOnly}
          onChange={(topP) => patchTts({ topP })}
        />

        <ModelParameterField
          parameter={parameters?.volume}
          value={tts.volume}
          label={t(
            "components.flow.sidepanel.config.voice_tab.tts_volume.label"
          )}
          description={t(
            "components.flow.sidepanel.config.voice_tab.tts_volume.description"
          )}
          readOnly={readOnly}
          onChange={(volume) => patchTts({ volume })}
        />

        <ModelParameterField
          parameter={parameters?.emotion}
          value={tts.emotion}
          placeholder="happiness:0.5"
          label={t("components.flow.sidepanel.config.voice_tab.emotion.label")}
          description={t(
            "components.flow.sidepanel.config.voice_tab.emotion.description"
          )}
          readOnly={readOnly}
          onChange={(emotion) => patchTts({ emotion })}
        />

        <ModelParameterField
          parameter={parameters?.mipOptOut}
          value={tts.mipOptOut}
          label={t(
            "components.flow.sidepanel.config.voice_tab.mip_opt_out.label"
          )}
          description={t(
            "components.flow.sidepanel.config.voice_tab.mip_opt_out.description"
          )}
          readOnly={readOnly}
          onChange={(mipOptOut) => patchTts({ mipOptOut })}
        />
      </AdvancedFields>
    </ConfigSection>
  )
}
