import { bigint, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const documentsTable = pgTable("documents", {
	id: uuid("id").primaryKey(),
	filename: text("filename").notNull(),
	format: text("format").notNull(),
	sizeInBytes: bigint("size_in_bytes", { mode: "number" }).notNull(),
	bucket: text("bucket").notNull(),
	storageKey: text("storage_key").notNull(),
	thumbnailKey: text("thumbnail_key"),
	status: text("status").notNull().default("PROCESSED"),
	createdAt: timestamp("created_at").defaultNow().notNull(),
});
