import {
	CreateQueueCommand,
	SendMessageCommand,
	SQSClient,
} from "@aws-sdk/client-sqs";
import type { DocumentUploadJob } from "../documents.types";

const QUEUE_NAME = "document-upload";

export const sqsClient = new SQSClient({
	region: process.env.AWS_REGION ?? "us-east-1",
	endpoint: process.env.AWS_ENDPOINT_URL ?? "http://localhost:4566",
	credentials: {
		accessKeyId: process.env.AWS_ACCESS_KEY_ID ?? "test",
		secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? "test",
	},
});

let cachedQueueUrl: string | null = null;

export async function getOrCreateQueueUrl(
	queueName = QUEUE_NAME,
): Promise<string> {
	if (cachedQueueUrl) {
		return cachedQueueUrl;
	}

	const { QueueUrl } = await sqsClient.send(
		new CreateQueueCommand({ QueueName: queueName }),
	);

	if (!QueueUrl) {
		throw new Error(`Failed to resolve QueueUrl for "${queueName}"`);
	}

	cachedQueueUrl = QueueUrl;
	return QueueUrl;
}

export async function enqueueDocumentUpload(job: DocumentUploadJob) {
	const queueUrl = await getOrCreateQueueUrl();

	return sqsClient.send(
		new SendMessageCommand({
			QueueUrl: queueUrl,
			MessageBody: JSON.stringify(job),
		}),
	);
}
