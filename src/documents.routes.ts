import { Hono } from "hono";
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

	const extractedDocuments = result.data.files.map(extractDocumentMetadata);

	console.log("🚀 ~ extractedDocuments:", extractedDocuments);

	return c.json({
		message: "Files received",
		count: extractedDocuments.length,
		documents: extractedDocuments,
	});
});

export default documents;
