CREATE TABLE "contract_replaced_numbers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"marina_id" uuid NOT NULL,
	"contract_id" uuid NOT NULL,
	"year" integer NOT NULL,
	"seq" integer NOT NULL,
	"number" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "marinas" ADD COLUMN "contract_template" text;--> statement-breakpoint
ALTER TABLE "contract_replaced_numbers" ADD CONSTRAINT "contract_replaced_numbers_marina_id_marinas_id_fk" FOREIGN KEY ("marina_id") REFERENCES "public"."marinas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_replaced_numbers" ADD CONSTRAINT "contract_replaced_numbers_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "contract_replaced_numbers_uq" ON "contract_replaced_numbers" USING btree ("marina_id","year","seq");--> statement-breakpoint
CREATE INDEX "contract_replaced_numbers_contract_idx" ON "contract_replaced_numbers" USING btree ("contract_id");