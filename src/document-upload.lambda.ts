import type { SQSBatchResponse, SQSEvent } from "aws-lambda";
import { getDocumentFromS3 } from "./config/s3";
import type { DocumentUploadJob } from "./documents.types";

async function persistDocumentInDatabase(
	job: DocumentUploadJob,
	fileBytes: Uint8Array,
) {
	await new Promise((resolve) => setTimeout(resolve, 200));

	console.log("[DB] Document persisted:", {
		id: job.documentId,
		filename: job.filename,
		format: job.format,
		sizeInBytes: job.sizeInBytes,
		actualBytesRead: fileBytes.byteLength,
		storageKey: job.storageKey,
		status: "PROCESSED",
		processedAt: new Date().toISOString(),
	});
}

export async function handler(event: SQSEvent): Promise<SQSBatchResponse> {
	const batchItemFailures: SQSBatchResponse["batchItemFailures"] = [];

	for (const record of event.Records) {
		try {
			const job = JSON.parse(record.body) as DocumentUploadJob;

			console.log(`[Worker] Processing ${job.documentId} (${job.filename})...`);

			const { bytes } = await getDocumentFromS3(job.bucket, job.storageKey);
			await persistDocumentInDatabase(job, bytes);
		} catch (error) {
			console.error(`[Worker] Failed record ${record.messageId}:`, error);
			batchItemFailures.push({ itemIdentifier: record.messageId });
		}
	}

	return { batchItemFailures };
}
