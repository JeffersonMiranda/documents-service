import {
	EventBridgeClient,
	PutEventsCommand,
} from "@aws-sdk/client-eventbridge";
import type { DocumentUploadJob } from "../documents.types";

const EVENT_BUS_NAME = process.env.ENV_BUS_NAME ?? "documents-bus";

export const eventBridgeClient = new EventBridgeClient({
	region: process.env.AWS_REGION ?? "us-east-1",
	...(process.env.S3_ENDPOINT_URL
		? {
				endpoint: process.env.S3_ENDPOINT_URL,
				credentials: {
					accessKeyId: "test",
					secretAccessKey: "test",
				},
			}
		: {}),
});

export async function publishDocumentUploadedEvents(jobs: DocumentUploadJob[]) {
	const response = await eventBridgeClient.send(
		new PutEventsCommand({
			Entries: jobs.map((job) => ({
				EventBusName: EVENT_BUS_NAME,
				Source: "documents.service",
				DetailType: "DocumentUploaded",
				Detail: JSON.stringify(job),
				Time: new Date(),
			})),
		}),
	);

	if (response.FailedEntryCount && response.FailedEntryCount > 0) {
		throw new Error(
			`Failed to publish ${response.FailedEntryCount} event(s) to EventBridge`,
		);
	}
}
