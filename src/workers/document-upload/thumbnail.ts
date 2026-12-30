import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const THUMBNAIL_WIDTH = 400;
const PDF_FORMAT = "application/pdf";

async function generatePdfThumbnail(bytes: Uint8Array): Promise<Buffer> {
	const loadingTask = getDocument({ data: bytes.slice() });
	const pdf = await loadingTask.promise;
	const page = await pdf.getPage(1);
	const baseViewport = page.getViewport({ scale: 1 });
	const viewport = page.getViewport({
		scale: THUMBNAIL_WIDTH / baseViewport.width,
	});
	const canvas = createCanvas(
		Math.ceil(viewport.width),
		Math.ceil(viewport.height),
	);

	await page.render({
		canvas: canvas as unknown as HTMLCanvasElement,
		viewport,
	}).promise;

	const thumbnail = canvas.toBuffer("image/jpeg", 80);

	page.cleanup();
	await pdf.cleanup();
	await loadingTask.destroy();

	return thumbnail;
}

export async function generateThumbnail(
	bytes: Uint8Array,
	format: string,
): Promise<Buffer | null> {
	if (format !== PDF_FORMAT) {
		return null;
	}

	return generatePdfThumbnail(bytes);
}
