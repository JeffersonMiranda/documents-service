import type { SQSBatchResponse, SQSEvent } from "aws-lambda";
import { getDocumentFromS3, uploadThumbnailToS3 } from "../../config/s3";
import { db } from "../../db";
import { documentsTable } from "../../db/schema";
import { DocumentStatusSchema } from "../../documents.schemes";
import type { DocumentUploadJob } from "../../documents.types";
import { generateThumbnail } from "./thumbnail";

type EventBridgeEnvelope<T> = {
	"detail-type": string;
	source: string;
	detail: T;
};

export async function handler(event: SQSEvent): Promise<SQSBatchResponse> {
	const batchItemFailures: SQSBatchResponse["batchItemFailures"] = [];

	for (const record of event.Records) {
		try {
			const envelope = JSON.parse(
				record.body,
			) as EventBridgeEnvelope<DocumentUploadJob>;

			const job = envelope.detail;

			const { bytes } = await getDocumentFromS3(job.bucket, job.storageKey);
			const sizeInBytes = bytes.byteLength;

			let thumbnailKey: string | null = null;
			const thumbnailBuffer = await generateThumbnail(bytes, job.format);

			if (thumbnailBuffer) {
				thumbnailKey = await uploadThumbnailToS3(
					job.bucket,
					job.documentId,
					thumbnailBuffer,
				);
			}

			await db
				.insert(documentsTable)
				.values({
					id: job.documentId,
					filename: job.filename,
					format: job.format,
					sizeInBytes,
					bucket: job.bucket,
					storageKey: job.storageKey,
					thumbnailKey,
					status: DocumentStatusSchema.enum.PROCESSED,
				})
				.onConflictDoNothing();

			console.log(
				`[Worker] Persisted document ${job.documentId} (${job.filename}) (thumbnail: ${thumbnailKey ?? "none"})`,
			);
		} catch (error) {
			console.error(`[Worker] Failed record ${record.messageId}:`, error);
			batchItemFailures.push({ itemIdentifier: record.messageId });
		}
	}

	return { batchItemFailures };
}
