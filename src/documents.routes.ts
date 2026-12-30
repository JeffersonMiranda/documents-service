import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { desc, eq } from "drizzle-orm";
import { publishDocumentUploadedEvents } from "./config/eventBridge";
import {
	deleteDocumentFromS3,
	getDocumentSignedUrl,
	uploadDocumentToS3,
} from "./config/s3";
import { db } from "./db";
import { documentsTable } from "./db/schema";
import { extractDocumentMetadata } from "./documents.helpers";
import {
	ListDocumentsResponseSchema,
	UploadDocumentsResponseSchema,
	uploadDocumentsSchema,
	ValidationErrorSchema,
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
			description: "Documents uploaded and queued for processing",
			content: {
				"application/json": {
					schema: UploadDocumentsResponseSchema,
				},
			},
		},
		400: {
			description: "Invalid payload. Only PDF, DOC and DOCX files are allowed",
			content: {
				"application/json": {
					schema: ValidationErrorSchema,
				},
			},
		},
	},
});

const deleteDocumentRoute = createRoute({
	method: "delete",
	path: "/{id}",
	request: {
		params: z.object({
			id: z.uuid().openapi({
				param: { name: "id", in: "path" },
				example: "550e8400-e29b-41d4-a716-446655440000",
			}),
		}),
	},
	responses: {
		204: {
			description: "Document deleted successfully",
		},
		404: {
			description: "Document not found",
			content: {
				"application/json": {
					schema: ValidationErrorSchema,
				},
			},
		},
	},
});

documents.openapi(deleteDocumentRoute, async (c) => {
	const { id } = c.req.valid("param");

	const [document] = await db
		.select()
		.from(documentsTable)
		.where(eq(documentsTable.id, id));

	if (!document) {
		return c.json({ message: "Document not found" }, 404);
	}

	await deleteDocumentFromS3(document.bucket, [
		document.storageKey,
		document.thumbnailKey,
	]);

	await db.delete(documentsTable).where(eq(documentsTable.id, id));

	return c.body(null, 204);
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
				message:
					"Invalid upload payload. Only PDF, DOC and DOCX files are allowed",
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
