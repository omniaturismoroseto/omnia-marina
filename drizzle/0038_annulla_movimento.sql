ALTER TABLE "movements" ADD COLUMN "prev_presence" "presence";--> statement-breakpoint
ALTER TABLE "movements" ADD COLUMN "prev_end_date" date;--> statement-breakpoint
ALTER TABLE "movements" ADD COLUMN "prev_occupied_until" date;--> statement-breakpoint
-- Prima la colonna vuota (i movimenti già registrati non si possono annullare), poi il valore predefinito per i nuovi.
ALTER TABLE "movements" ADD COLUMN "recorded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "movements" ALTER COLUMN "recorded_at" SET DEFAULT now();