ALTER TYPE "public"."analytics_event_name" ADD VALUE 'favorite_saved';--> statement-breakpoint
ALTER TYPE "public"."analytics_event_name" ADD VALUE 'favorite_removed';--> statement-breakpoint
ALTER TYPE "public"."analytics_event_name" ADD VALUE 'search_repeated';--> statement-breakpoint
CREATE TABLE "favorite_destinations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar(128) NOT NULL,
	"destination_id" varchar(120) NOT NULL,
	"destination_snapshot" jsonb NOT NULL,
	"source_search_id" uuid,
	"source_generated_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "search_results" ADD COLUMN "snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "searches" ADD COLUMN "request_schema_version" smallint;--> statement-breakpoint
ALTER TABLE "searches" ADD COLUMN "request_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "favorite_destinations" ADD CONSTRAINT "favorite_destinations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "favorite_destinations_user_destination_uq" ON "favorite_destinations" USING btree ("user_id","destination_id");--> statement-breakpoint
CREATE INDEX "favorite_destinations_user_created_idx" ON "favorite_destinations" USING btree ("user_id","created_at");