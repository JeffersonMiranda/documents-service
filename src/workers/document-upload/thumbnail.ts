import { Jimp } from "jimp";

const THUMBNAIL_WIDTH = 400;

export async function generateThumbnail(
	bytes: Uint8Array,
	format: string,
): Promise<Buffer | null> {
	if (!format.toLowerCase().startsWith("image/")) {
		return null;
	}

	const image = await Jimp.read(Buffer.from(bytes));

	image.resize({ w: THUMBNAIL_WIDTH });

	return image.getBuffer("image/jpeg", { quality: 80 });
}
