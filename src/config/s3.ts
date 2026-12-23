import {
	CreateBucketCommand,
	DeleteObjectsCommand,
	GetObjectCommand,
	HeadBucketCommand,
	PutObjectCommand,
	S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const BUCKET_NAME = process.env.S3_DOCUMENTS_BUCKET ?? "documents-bucket";

const s3Endpoint = process.env.S3_ENDPOINT_URL || undefined;

export const s3Client = new S3Client({
	region: process.env.AWS_REGION ?? "us-east-1",
	...(s3Endpoint
		? {
				endpoint: s3Endpoint,
				forcePathStyle: true,
				credentials: { accessKeyId: "test", secretAccessKey: "test" },
			}
		: {}),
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

export async function getDocumentFromS3(bucket: string, storageKey: string) {
	const response = await s3Client.send(
		new GetObjectCommand({
			Bucket: bucket,
			Key: storageKey,
		}),
	);

	if (!response.Body) {
		throw new Error(`Empty S3 object body for key "${storageKey}"`);
	}

	return {
		bytes: await response.Body.transformToByteArray(),
		contentType: response.ContentType ?? "application/octet-stream",
	};
}

export async function uploadThumbnailToS3(
	bucket: string,
	documentId: string,
	thumbnailBuffer: Buffer,
) {
	const thumbnailKey = `thumbnails/${documentId}.jpg`;

	await s3Client.send(
		new PutObjectCommand({
			Bucket: bucket,
			Key: thumbnailKey,
			Body: thumbnailBuffer,
			ContentType: "image/jpeg",
		}),
	);

	return thumbnailKey;
}

export async function getDocumentSignedUrl(bucket: string, key: string) {
	const command = new GetObjectCommand({
		Bucket: bucket,
		Key: key,
	});

	return getSignedUrl(s3Client, command, { expiresIn: 900 });
}

export async function deleteDocumentFromS3(
	bucket: string,
	keys: (string | null | undefined)[],
) {
	const objects = keys
		.filter((key): key is string => Boolean(key))
		.map((Key) => ({ Key }));

	if (objects.length === 0) {
		return;
	}

	await s3Client.send(
		new DeleteObjectsCommand({
			Bucket: bucket,
			Delete: { Objects: objects, Quiet: true },
		}),
	);
}
