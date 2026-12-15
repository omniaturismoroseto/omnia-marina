CREATE TYPE "public"."round_check" AS ENUM('ok', 'problema');--> statement-breakpoint
CREATE TABLE "dock_round_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"round_id" uuid NOT NULL,
	"marina_id" uuid NOT NULL,
	"berth_id" uuid NOT NULL,
	"result" "round_check" NOT NULL,
	"task_id" uuid,
	"checked_by" uuid,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dock_rounds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"marina_id" uuid NOT NULL,
	"started_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"berth_count" integer DEFAULT 0 NOT NULL,
	"finished_by" uuid,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "task_photos" (
	"task_id" uuid PRIMARY KEY NOT NULL,
	"marina_id" uuid NOT NULL,
	"mime" text NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "has_photo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "dock_round_checks" ADD CONSTRAINT "dock_round_checks_round_id_dock_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."dock_rounds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dock_round_checks" ADD CONSTRAINT "dock_round_checks_marina_id_marinas_id_fk" FOREIGN KEY ("marina_id") REFERENCES "public"."marinas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dock_round_checks" ADD CONSTRAINT "dock_round_checks_berth_id_berths_id_fk" FOREIGN KEY ("berth_id") REFERENCES "public"."berths"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dock_round_checks" ADD CONSTRAINT "dock_round_checks_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dock_round_checks" ADD CONSTRAINT "dock_round_checks_checked_by_users_id_fk" FOREIGN KEY ("checked_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dock_rounds" ADD CONSTRAINT "dock_rounds_marina_id_marinas_id_fk" FOREIGN KEY ("marina_id") REFERENCES "public"."marinas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dock_rounds" ADD CONSTRAINT "dock_rounds_started_by_users_id_fk" FOREIGN KEY ("started_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dock_rounds" ADD CONSTRAINT "dock_rounds_finished_by_users_id_fk" FOREIGN KEY ("finished_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_photos" ADD CONSTRAINT "task_photos_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_photos" ADD CONSTRAINT "task_photos_marina_id_marinas_id_fk" FOREIGN KEY ("marina_id") REFERENCES "public"."marinas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "dock_round_checks_uq" ON "dock_round_checks" USING btree ("round_id","berth_id");--> statement-breakpoint
CREATE INDEX "dock_rounds_marina_idx" ON "dock_rounds" USING btree ("marina_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "dock_rounds_open_uq" ON "dock_rounds" USING btree ("marina_id") WHERE "dock_rounds"."finished_at" is null;