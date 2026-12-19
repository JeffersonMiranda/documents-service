import { Hono } from "hono";
import { extractDocumentMetadata } from "./documents.helpers";
import { uploadDocumentsSchema } from "./documents.schemes";
import { enqueueDocumentUpload } from "./sqs";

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
			const metadata = extractDocumentMetadata(file);
			const job = {
				documentId: crypto.randomUUID(),
				...metadata,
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
