ALTER TABLE "phone_numbers" ALTER COLUMN "sip_username" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "phone_numbers" ALTER COLUMN "sip_password" SET DATA TYPE text USING "sip_password"::text;--> statement-breakpoint
ALTER TABLE "phone_numbers" ALTER COLUMN "sip_password" SET NOT NULL;