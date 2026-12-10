ALTER TABLE "pier_sections" ADD COLUMN "bow_flipped" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "piers" ADD COLUMN "bow_flipped" boolean DEFAULT false NOT NULL;