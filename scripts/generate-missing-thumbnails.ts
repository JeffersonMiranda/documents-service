import { eq, isNull } from "drizzle-orm";
import { getDocumentFromS3, uploadThumbnailToS3 } from "../src/config/s3";
import { db } from "../src/db";
import { documentsTable } from "../src/db/schema";
import { generateThumbnail } from "../src/workers/document-upload/thumbnail";

async function generateMissingThumbnails() {
	const pendingDocuments = await db
		.select()
		.from(documentsTable)
		.where(isNull(documentsTable.thumbnailKey));

	if (pendingDocuments.length === 0) {
		console.log("No document without thumbnail was found.");

		return;
	}

	console.log(
		`Found ${pendingDocuments.length} document(s) without thumbnail....\n`,
	);

	let updatedCount = 0;
	let skippedCount = 0;
	let failedCount = 0;

	for (const doc of pendingDocuments) {
		try {
			if (!doc.format.toLowerCase().startsWith("image/")) {
				console.log(
					`[SKIP] ${doc.filename} (${doc.format}) — file format without thumbnail`,
				);
				continue;
			}

			const { bytes } = await getDocumentFromS3(doc.bucket, doc.storageKey);
			const thumbnailBuffer = await generateThumbnail(bytes, doc.format);

			if (!thumbnailBuffer) {
				console.log(
					`[SKIP] ${doc.filename} (${doc.format}) - formato sem suporte a thumbnail`,
				);
				skippedCount++;

				continue;
			}

			const thumbnailKey = await uploadThumbnailToS3(
				doc.bucket,
				doc.id,
				thumbnailBuffer,
			);

			await db
				.update(documentsTable)
				.set({ thumbnailKey })
				.where(eq(documentsTable.id, doc.id));

			console.log(`[OK] ${doc.filename} -> ${thumbnailKey}`);
			updatedCount++;
		} catch (error) {
			console.error(`[FAIL] ${doc.filename} (${doc.id}):`, error);
			failedCount++;
		}
	}

	console.log("\nResumo:");
	console.log(`- Generated: ${updatedCount}`);
	console.log(`- Ignored: ${skippedCount}`);
	console.log(`- Fails: ${failedCount}`);
}

generateMissingThumbnails()
	.then(() => process.exit(0))
	.catch((err) => {
		console.error(`Fatal error on CLI:`, err);
		process.exit(1);
	});
