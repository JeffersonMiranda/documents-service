import { Hono } from "hono";
import { uploadDocumentToS3 } from "./config/s3";
import { enqueueDocumentUpload } from "./config/sqs";
import { extractDocumentMetadata } from "./documents.helpers";
import { uploadDocumentsSchema } from "./documents.schemes";

const documents = new Hono();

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
