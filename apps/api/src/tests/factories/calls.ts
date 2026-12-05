import { db } from "@workspace/db/client"
import { callExtractionResultsTable } from "@workspace/db/schema/call-extractions"
import { callsTable } from "@workspace/db/schema/calls"
import { createDefaultAgentConfig } from "@workspace/shared/agents/templates/defaults"
import { DEFAULT_CALL_EXTRACTION_MODEL } from "@workspace/shared/call-extraction/models"

export async function createCall(
  organizationId: string,
  agentId: string,
  overrides: Partial<typeof callsTable.$inferInsert> = {}
) {
  const config = createDefaultAgentConfig()
  const [call] = await db
    .insert(callsTable)
    .values({
      id: crypto.randomUUID(),
      organizationId,
      agentId,
      channel: "web_call",
      direction: "inbound",
      status: "in_progress",
      sttModel: config.stt.model,
      llmModel: config.llm.model,
      ttsModel: config.tts.model,
      livekitRoomName: `room-${crypto.randomUUID()}`,
      startedAt: new Date(),
      ...overrides,
    })
    .returning()
  return call
}

export async function getCall(callId: string) {
  const call = await db.query.callsTable.findFirst({ where: { id: callId } })
  if (!call) throw new Error(`Call ${callId} not found`)
  return call
}

export async function createExtractionResult(
  callId: string,
  overrides: Partial<typeof callExtractionResultsTable.$inferInsert> = {}
) {
  const [result] = await db
    .insert(callExtractionResultsTable)
    .values({
      id: crypto.randomUUID(),
      runId: crypto.randomUUID(),
      callId,
      name: "Booked",
      model: DEFAULT_CALL_EXTRACTION_MODEL,
      schema: { type: "boolean" },
      status: "pending",
      ...overrides,
    })
    .returning()
  return result
}

export async function getExtractionResults(callId: string) {
  return db.query.callExtractionResultsTable.findMany({
    where: { callId },
    orderBy: { createdAt: "asc", name: "asc" },
  })
}
