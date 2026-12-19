import { z } from "zod";

const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2MB
const MAX_FILES_PER_REQUEST = 5;

const fileSchema = z
	.instanceof(File)
	.refine(
		(file) => file.size <= MAX_FILE_SIZE_BYTES,
		"File must be smaller than 2MB",
	);

export const uploadDocumentsSchema = z.object({
	files: z
		.union([fileSchema, z.array(fileSchema)])
		.transform((value) => (Array.isArray(value) ? value : [value]))
		.refine((files) => files.length > 0, "At least one file is required")
		.refine(
			(files) => files.length <= MAX_FILES_PER_REQUEST,
			`Maximum of ${MAX_FILES_PER_REQUEST} files per request`,
		),
});
