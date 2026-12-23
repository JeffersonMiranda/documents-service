import type { z } from "@hono/zod-openapi";
import type {
	DocumentMetadataSchema,
	QueuedDocumentSchema,
} from "./documents.schemes";

export type DocumentMetadata = z.infer<typeof DocumentMetadataSchema>;
export type DocumentUploadJob = z.infer<typeof QueuedDocumentSchema>;
