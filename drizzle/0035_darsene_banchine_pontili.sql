ALTER TABLE "rates" DROP CONSTRAINT "rates_list_category_pier_uq";--> statement-breakpoint
ALTER TABLE "pier_sections" ADD COLUMN "kind" text;--> statement-breakpoint
ALTER TABLE "rates" ADD COLUMN "section_id" uuid;--> statement-breakpoint
ALTER TABLE "rates" ADD CONSTRAINT "rates_section_id_pier_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."pier_sections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rates" ADD CONSTRAINT "rates_list_category_pier_uq" UNIQUE NULLS NOT DISTINCT("price_list_id","category_id","pier_id","section_id");