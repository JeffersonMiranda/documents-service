import sharp from "sharp";
import { renderPageAsImage } from "unpdf";

const THUMBNAIL_WIDTH = 400;

export async function generateThumbnail(
	bytes: Uint8Array,
	format: string,
): Promise<Buffer | null> {
	const normalized = format.toLowerCase();

	if (normalized.startsWith("image/")) {
		return sharp(bytes)
			.resize({ width: THUMBNAIL_WIDTH, withoutEnlargement: true })
			.webp({ quality: 80 })
			.toBuffer();
	}

	if (normalized === "application/pdf" || normalized === "pdf") {
		const pageBuffer = await renderPageAsImage(bytes, 1, {
			canvasImport: () => import("@napi-rs/canvas"),
			scale: 1.5,
		});

		return sharp(Buffer.from(pageBuffer))
			.resize({ width: THUMBNAIL_WIDTH, withoutEnlargement: true })
			.webp({ quality: 80 })
			.toBuffer();
	}

	return null;
}
