CREATE TYPE "public"."activity" AS ENUM('nature', 'city', 'culture');--> statement-breakpoint
CREATE TYPE "public"."analytics_event_name" AS ENUM('search_started', 'search_completed', 'search_empty', 'search_failed', 'destination_opened', 'destination_selected', 'route_opened', 'recommendation_feedback_submitted');--> statement-breakpoint
CREATE TYPE "public"."feedback_reason" AS ENUM('relevant', 'weather', 'distance', 'places', 'other');--> statement-breakpoint
CREATE TYPE "public"."feedback_value" AS ENUM('helpful', 'not_helpful');--> statement-breakpoint
CREATE TYPE "public"."search_action_kind" AS ENUM('destination_opened', 'destination_selected', 'route_opened');--> statement-breakpoint
CREATE TYPE "public"."search_status" AS ENUM('started', 'completed', 'empty', 'failed');--> statement-breakpoint
CREATE TABLE "analytics_events" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"search_id" uuid NOT NULL,
	"anonymous_session_id" uuid NOT NULL,
	"event_name" "analytics_event_name" NOT NULL,
	"schema_version" smallint NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"request_id" varchar(100),
	"destination_id" varchar(120),
	"duration_ms" integer,
	"candidates_found" integer,
	"candidates_displayed" integer,
	"provider_success_count" integer,
	"provider_failure_count" integer,
	"fallback_count" integer,
	"fallback_kind" varchar(16),
	"routing_available" boolean,
	"places_available" boolean,
	"weather_available" boolean,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "analytics_events_schema_version_check" CHECK ("analytics_events"."schema_version" > 0),
	CONSTRAINT "analytics_events_fallback_kind_check" CHECK ("analytics_events"."fallback_kind" is null or "analytics_events"."fallback_kind" in ('candidates', 'routing', 'places', 'mixed'))
);
--> statement-breakpoint
CREATE TABLE "recommendation_feedback" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"search_id" uuid NOT NULL,
	"value" "feedback_value" NOT NULL,
	"reason" "feedback_reason",
	"occurred_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "search_actions" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"search_id" uuid NOT NULL,
	"kind" "search_action_kind" NOT NULL,
	"destination_id" varchar(120) NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "search_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"search_id" uuid NOT NULL,
	"destination_id" varchar(120) NOT NULL,
	"rank" smallint NOT NULL,
	"name" varchar(200) NOT NULL,
	"country" varchar(120),
	"score" smallint NOT NULL,
	"distance_band" varchar(16) NOT NULL,
	"routing_source" varchar(32) NOT NULL,
	"attractions_status" varchar(16) NOT NULL,
	"weather_available" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "search_results_rank_check" CHECK ("search_results"."rank" > 0 and "search_results"."rank" <= 100),
	CONSTRAINT "search_results_score_check" CHECK ("search_results"."score" >= 0 and "search_results"."score" <= 100),
	CONSTRAINT "search_results_distance_band_check" CHECK ("search_results"."distance_band" in ('0-49', '50-99', '100-249', '250-500', '500+')),
	CONSTRAINT "search_results_routing_source_check" CHECK ("search_results"."routing_source" in ('estimate', 'routing-provider')),
	CONSTRAINT "search_results_attractions_status_check" CHECK ("search_results"."attractions_status" in ('live', 'partial', 'fallback'))
);
--> statement-breakpoint
CREATE TABLE "searches" (
	"search_id" uuid PRIMARY KEY NOT NULL,
	"anonymous_session_id" uuid NOT NULL,
	"user_id" varchar(128),
	"status" "search_status" DEFAULT 'started' NOT NULL,
	"activity" "activity",
	"radius_band" varchar(16),
	"trip_length_band" varchar(8),
	"selected_destination_id" varchar(120),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "searches_radius_band_check" CHECK ("searches"."radius_band" is null or "searches"."radius_band" in ('30-99', '100-249', '250-500')),
	CONSTRAINT "searches_trip_length_band_check" CHECK ("searches"."trip_length_band" is null or "searches"."trip_length_band" in ('1', '2', '3'))
);
--> statement-breakpoint
ALTER TABLE "analytics_events" ADD CONSTRAINT "analytics_events_search_id_searches_search_id_fk" FOREIGN KEY ("search_id") REFERENCES "public"."searches"("search_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommendation_feedback" ADD CONSTRAINT "recommendation_feedback_event_id_analytics_events_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."analytics_events"("event_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommendation_feedback" ADD CONSTRAINT "recommendation_feedback_search_id_searches_search_id_fk" FOREIGN KEY ("search_id") REFERENCES "public"."searches"("search_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_actions" ADD CONSTRAINT "search_actions_event_id_analytics_events_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."analytics_events"("event_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_actions" ADD CONSTRAINT "search_actions_search_id_searches_search_id_fk" FOREIGN KEY ("search_id") REFERENCES "public"."searches"("search_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_results" ADD CONSTRAINT "search_results_search_id_searches_search_id_fk" FOREIGN KEY ("search_id") REFERENCES "public"."searches"("search_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "analytics_events_search_idx" ON "analytics_events" USING btree ("search_id","occurred_at");--> statement-breakpoint
CREATE INDEX "analytics_events_retention_idx" ON "analytics_events" USING btree ("occurred_at","event_id");--> statement-breakpoint
CREATE INDEX "analytics_events_name_time_idx" ON "analytics_events" USING btree ("event_name","occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "recommendation_feedback_search_uq" ON "recommendation_feedback" USING btree ("search_id");--> statement-breakpoint
CREATE INDEX "recommendation_feedback_time_idx" ON "recommendation_feedback" USING btree ("occurred_at");--> statement-breakpoint
CREATE INDEX "search_actions_search_idx" ON "search_actions" USING btree ("search_id","occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "search_results_destination_uq" ON "search_results" USING btree ("search_id","destination_id");--> statement-breakpoint
CREATE UNIQUE INDEX "search_results_rank_uq" ON "search_results" USING btree ("search_id","rank");--> statement-breakpoint
CREATE INDEX "search_results_search_idx" ON "search_results" USING btree ("search_id");--> statement-breakpoint
CREATE INDEX "searches_anonymous_history_idx" ON "searches" USING btree ("anonymous_session_id","created_at");--> statement-breakpoint
CREATE INDEX "searches_user_history_idx" ON "searches" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "searches_retention_idx" ON "searches" USING btree ("expires_at","search_id");