import {
	CreateBucketCommand,
	HeadBucketCommand,
	PutObjectCommand,
	S3Client,
} from "@aws-sdk/client-s3";

const BUCKET_NAME = process.env.S3_DOCUMENTS_BUCKET ?? "documents-bucket";

export const s3Client = new S3Client({
	region: process.env.AWS_REGION ?? "us-east-1",
	endpoint: process.env.AWS_ENDPOINT_URL ?? "http://localhost:4566",
	forcePathStyle: true,
	credentials: {
		accessKeyId: process.env.AWS_ACCESS_KEY_ID ?? "test",
		secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? "test",
	},
});

let bucketReady = false;

async function ensureBucketExists(bucket = BUCKET_NAME) {
	if (bucketReady) return;

	try {
		await s3Client.send(new HeadBucketCommand({ Bucket: bucket }));
	} catch {
		await s3Client.send(new CreateBucketCommand({ Bucket: bucket }));
	}

	bucketReady = true;
}

export async function uploadDocumentToS3(documentId: string, file: File) {
	await ensureBucketExists();

	const key = `documents/${documentId}/${file.name}`;
	const body = new Uint8Array(await file.arrayBuffer());

	await s3Client.send(
		new PutObjectCommand({
			Bucket: BUCKET_NAME,
			Key: key,
			Body: body,
			ContentType: file.type || "application/octet-stream",
		}),
	);

	return {
		bucket: BUCKET_NAME,
		storageKey: key,
	};
}
