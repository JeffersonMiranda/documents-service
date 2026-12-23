import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { desc } from "drizzle-orm";
import { publishDocumentUploadedEvents } from "./config/eventBridge";
import { getDocumentSignedUrl, uploadDocumentToS3 } from "./config/s3";
import { enqueueDocumentUpload } from "./config/sqs";
import { db } from "./db";
import { documentsTable } from "./db/schema";
import { extractDocumentMetadata } from "./documents.helpers";
import {
	ListDocumentsResponseSchema,
	UploadDocumentsResponseSchema,
	uploadDocumentsSchema,
} from "./documents.schemes";

const documents = new OpenAPIHono();

const listDocumentsRoute = createRoute({
	method: "get",
	path: "/",
	responses: {
		200: {
			description: "List of processed documents",
			content: {
				"application/json": {
					schema: ListDocumentsResponseSchema,
				},
			},
		},
	},
});

const uploadDocumentsRoute = createRoute({
	method: "post",
	path: "/",
	request: {
		body: {
			content: {
				"multipart/form-data": {
					schema: z.object({
						files: z.any(),
					}),
				},
			},
		},
	},
	responses: {
		202: {
			description: "Documents queued for processing",
			content: {
				"application/json": {
					schema: UploadDocumentsResponseSchema,
				},
			},
		},
		400: {
			description: "Invalid payload",
			content: {
				"application/json": {
					schema: z.object({
						message: z.string(),
						errors: z.record(z.string(), z.array(z.string()).optional()),
					}),
				},
			},
		},
	},
});

documents.openapi(listDocumentsRoute, async (c) => {
	const allDocuments = await db
		.select()
		.from(documentsTable)
		.orderBy(desc(documentsTable.createdAt));

	const items = await Promise.all(
		allDocuments.map(async (doc) => ({
			...doc,
			createdAt: doc.createdAt.toISOString(),
			fileUrl: await getDocumentSignedUrl(doc.bucket, doc.storageKey),
			thumbnailUrl: doc.thumbnailKey
				? await getDocumentSignedUrl(doc.bucket, doc.thumbnailKey)
				: null,
		})),
	);

	return c.json({ count: items.length, documents: items }, 200);
});

documents.openapi(uploadDocumentsRoute, async (c) => {
	const body = await c.req.parseBody({ all: true });
	const result = uploadDocumentsSchema.safeParse(body);

	if (!result.success) {
		return c.json(
			{
				message: "Invalid upload payload",
				errors: result.error.flatten().fieldErrors,
			},
			400,
		);
	}

	const uploadDocuments = await Promise.all(
		result.data.files.map(async (file) => {
			const documentId = crypto.randomUUID();
			const metadata = extractDocumentMetadata(file);
			const { bucket, storageKey } = await uploadDocumentToS3(documentId, file);

			return {
				documentId,
				...metadata,
				bucket,
				storageKey,
				requestedAt: new Date().toISOString(),
			};
		}),
	);

	await publishDocumentUploadedEvents(uploadDocuments);

	return c.json(
		{
			message: "Documents uploaded and events published for processing",
			count: uploadDocuments.length,
			documents: uploadDocuments,
		},
		202,
	);
});

export default documents;
