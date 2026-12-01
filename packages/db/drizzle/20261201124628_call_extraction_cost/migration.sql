CREATE TABLE "call_extraction_runs" (
	"id" uuid PRIMARY KEY,
	"call_id" uuid NOT NULL,
	"results" json NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "calls" ADD COLUMN "extraction_cost" numeric(12,6);--> statement-breakpoint
ALTER TABLE "calls" DROP COLUMN "extraction";--> statement-breakpoint
CREATE INDEX "call_extraction_runs_call_id_created_at_idx" ON "call_extraction_runs" ("call_id","created_at");--> statement-breakpoint
ALTER TABLE "call_extraction_runs" ADD CONSTRAINT "call_extraction_runs_call_id_calls_id_fkey" FOREIGN KEY ("call_id") REFERENCES "calls"("id") ON DELETE CASCADE;