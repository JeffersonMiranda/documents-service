import { desc } from "drizzle-orm";
import { Hono } from "hono";
import { getDocumentSignedUrl, uploadDocumentToS3 } from "./config/s3";
import { enqueueDocumentUpload } from "./config/sqs";
import { db } from "./db";
import { documentsTable } from "./db/schema";
import { extractDocumentMetadata } from "./documents.helpers";
import { uploadDocumentsSchema } from "./documents.schemes";

const documents = new Hono();

documents.get("/", async (c) => {
	const allDocuments = await db
		.select()
		.from(documentsTable)
		.orderBy(desc(documentsTable.createdAt));

	const documentsWithThumbnails = await Promise.all(
		allDocuments.map(async (doc) => ({
			...doc,
			thumbnailUrl: doc.thumbnailKey
				? await getDocumentSignedUrl(doc.bucket, doc.thumbnailKey)
				: null,
		})),
	);

	return c.json({
		count: documentsWithThumbnails.length,
		documents: documentsWithThumbnails,
	});
});

documents.post("/", async (c) => {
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

	const queuedDocuments = await Promise.all(
		result.data.files.map(async (file) => {
			const documentId = crypto.randomUUID();
			const metadata = extractDocumentMetadata(file);
			const { bucket, storageKey } = await uploadDocumentToS3(documentId, file);

			const job = {
				documentId,
				...metadata,
				bucket,
				storageKey,
				requestedAt: new Date().toISOString(),
			};

			await enqueueDocumentUpload(job);

			return job;
		}),
	);

	return c.json(
		{
			message: "Documents queued for processing",
			count: queuedDocuments.length,
			documents: queuedDocuments,
		},
		202,
	);
});

export default documents;
