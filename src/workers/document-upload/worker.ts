import type { SQSBatchResponse, SQSEvent } from "aws-lambda";
import { getDocumentFromS3 } from "../../config/s3";
import { db } from "../../db";
import { documentsTable } from "../../db/schema";
import type { DocumentUploadJob } from "../../documents.types";

export async function handler(event: SQSEvent): Promise<SQSBatchResponse> {
	const batchItemFailures: SQSBatchResponse["batchItemFailures"] = [];

	for (const record of event.Records) {
		try {
			const job = JSON.parse(record.body) as DocumentUploadJob;

			console.log("Worker initialized!");

			const { bytes } = await getDocumentFromS3(job.bucket, job.storageKey);

			await db
				.insert(documentsTable)
				.values({
					id: job.documentId,
					filename: job.filename,
					format: job.format,
					sizeInBytes: bytes.byteLength,
					bucket: job.bucket,
					storageKey: job.storageKey,
					status: "PROCESSED",
				})
				.onConflictDoNothing();

			console.log(
				`[Worker] Persisted document ${job.documentId} (${job.filename})`,
			);
		} catch (error) {
			console.error(`[Worker] Failed record ${record.messageId}:`, error);
			batchItemFailures.push({ itemIdentifier: record.messageId });
		}
	}

	return { batchItemFailures };
}
