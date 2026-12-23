import type { z } from "@hono/zod-openapi";
import { bigint, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type {
	DocumentFormatSchema,
	DocumentStatusSchema,
} from "../documents.schemes";

type DocumentFormat = z.infer<typeof DocumentFormatSchema>;
type DocumentStatus = z.infer<typeof DocumentStatusSchema>;

export const documentsTable = pgTable("documents", {
	id: uuid("id").primaryKey(),
	filename: text("filename").notNull(),
	format: text("format").$type<DocumentFormat>().notNull(),
	sizeInBytes: bigint("size_in_bytes", { mode: "number" }).notNull(),
	bucket: text("bucket").notNull(),
	storageKey: text("storage_key").notNull(),
	thumbnailKey: text("thumbnail_key"),
	status: text("status").$type<DocumentStatus>().notNull().default("PROCESSED"),
	createdAt: timestamp("created_at").defaultNow().notNull(),
});
