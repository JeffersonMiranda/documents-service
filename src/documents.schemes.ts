import z from "zod";

export const uploadDocumentsSchema = z.object({
	files: z
		.union([z.instanceof(File), z.array(z.instanceof(File))])
		.transform((value) => (Array.isArray(value) ? value : [value]))
		.refine((files) => files.length > 0, "At least one file is required"),
});
