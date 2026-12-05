import {
  index,
  integer,
  json,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core"

import { organization } from "@workspace/db/schema/auth"
import type { AnalyticsWidget } from "@workspace/shared/api/analytics/types"

export const analyticsDashboardsTable = pgTable(
  "analytics_dashboards",
  {
    id: uuid().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: varchar({ length: 255 }).notNull(),
    widgets: json().$type<AnalyticsWidget[]>().notNull(),
    position: integer().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("analytics_dashboards_organization_id_position_idx").on(
      table.organizationId,
      table.position
    ),
  ]
)
