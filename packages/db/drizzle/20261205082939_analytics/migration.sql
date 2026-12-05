CREATE TABLE "analytics_dashboards" (
	"id" uuid PRIMARY KEY,
	"organization_id" text NOT NULL,
	"name" varchar(255) NOT NULL,
	"widgets" json NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "call_extraction_results" (
	"id" uuid PRIMARY KEY,
	"run_id" uuid NOT NULL,
	"call_id" uuid NOT NULL,
	"call_extraction_id" uuid,
	"name" varchar(255) NOT NULL,
	"model" text NOT NULL,
	"schema" json NOT NULL,
	"status" text NOT NULL,
	"value" json,
	"cost" numeric(12,6),
	"latest" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP TABLE "call_extraction_runs";--> statement-breakpoint
ALTER TABLE "calls" ADD COLUMN "end_reason" text;--> statement-breakpoint
CREATE INDEX "analytics_dashboards_organization_id_position_idx" ON "analytics_dashboards" ("organization_id","position");--> statement-breakpoint
CREATE INDEX "call_extraction_results_call_id_created_at_idx" ON "call_extraction_results" ("call_id","created_at");--> statement-breakpoint
CREATE INDEX "call_extraction_results_latest_idx" ON "call_extraction_results" ("call_id","call_extraction_id") WHERE "latest";--> statement-breakpoint
ALTER TABLE "analytics_dashboards" ADD CONSTRAINT "analytics_dashboards_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "call_extraction_results" ADD CONSTRAINT "call_extraction_results_call_id_calls_id_fkey" FOREIGN KEY ("call_id") REFERENCES "calls"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "call_extraction_results" ADD CONSTRAINT "call_extraction_results_lz6LkzQVj3ba_fkey" FOREIGN KEY ("call_extraction_id") REFERENCES "call_extractions"("id") ON DELETE SET NULL;