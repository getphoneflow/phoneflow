import {
  index,
  integer,
  json,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core"

import { organization, user } from "@workspace/db/schema/auth"
import type {
  CopilotMessageFeedback,
  CopilotMessagePart,
} from "@workspace/shared/api/copilot/types"

export const copilotConversationsTable = pgTable(
  "copilot_conversations",
  {
    id: uuid().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("copilot_conversations_org_user_updated_idx").on(
      table.organizationId,
      table.userId,
      table.updatedAt
    ),
  ]
)

export const copilotMessagesTable = pgTable(
  "copilot_messages",
  {
    id: uuid().primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => copilotConversationsTable.id, { onDelete: "cascade" }),
    role: text().$type<"user" | "assistant">().notNull(),
    parts: json().$type<CopilotMessagePart[]>().notNull(),
    model: text(),
    inputTokens: integer("input_tokens"),
    cachedInputTokens: integer("cached_input_tokens"),
    outputTokens: integer("output_tokens"),
    cost: numeric({ precision: 12, scale: 6 }),
    feedback: text().$type<CopilotMessageFeedback>(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("copilot_messages_conversation_id_created_at_idx").on(
      table.conversationId,
      table.createdAt
    ),
  ]
)
