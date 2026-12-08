import {
  boolean,
  index,
  json,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core"

import { organization } from "@workspace/db/schema/auth"
import type {
  WebhookEventType,
  WebhookHeader,
} from "@workspace/shared/api/webhooks/types"

export const webhookEndpointsTable = pgTable(
  "webhook_endpoints",
  {
    id: uuid().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: varchar({ length: 255 }).notNull(),
    url: text().notNull(),
    events: json().$type<WebhookEventType[]>().notNull(),
    agentIds: json("agent_ids").$type<string[] | null>(),
    secret: text().notNull(),
    headers: json().$type<WebhookHeader[]>().notNull(),
    enabled: boolean().default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("webhook_endpoints_organization_id_idx").on(table.organizationId),
  ]
)
