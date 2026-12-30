import { existsSync } from "node:fs";
import { join } from "node:path";
import { createCanvas, DOMMatrix, Path2D } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const THUMBNAIL_WIDTH = 400;
const PDF_FORMAT = "application/pdf";

function installCanvasPolyfills() {
	if (!globalThis.DOMMatrix) {
		globalThis.DOMMatrix = DOMMatrix as unknown as typeof globalThis.DOMMatrix;
	}

	if (!globalThis.Path2D) {
		globalThis.Path2D = Path2D as unknown as typeof globalThis.Path2D;
	}
}

function resolvePdfjsAssetUrl(dirName: string) {
	const packagedDir = join(process.cwd(), dirName);
	const localDir = join(process.cwd(), "node_modules", "pdfjs-dist", dirName);
	const assetDir = existsSync(packagedDir) ? packagedDir : localDir;

	return `${assetDir}/`;
}

installCanvasPolyfills();

async function generatePdfThumbnail(bytes: Uint8Array): Promise<Buffer> {
	const loadingTask = getDocument({
		data: bytes.slice(),
		standardFontDataUrl: resolvePdfjsAssetUrl("standard_fonts"),
		cMapUrl: resolvePdfjsAssetUrl("cmaps"),
		cMapPacked: true,
		wasmUrl: resolvePdfjsAssetUrl("wasm"),
	});
	const pdf = await loadingTask.promise;
	const page = await pdf.getPage(1);
	const baseViewport = page.getViewport({ scale: 1 });
	const viewport = page.getViewport({
		scale: THUMBNAIL_WIDTH / baseViewport.width,
	});
	const canvasWidth = Math.ceil(viewport.width);
	const canvasHeight = Math.min(Math.ceil(viewport.height), THUMBNAIL_WIDTH);
	const canvas = createCanvas(canvasWidth, canvasHeight);
	const context = canvas.getContext("2d");

	context.fillStyle = "#ffffff";
	context.fillRect(0, 0, canvasWidth, canvasHeight);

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
