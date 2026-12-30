import { z } from "@hono/zod-openapi";

const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2MB
const MAX_FILES_PER_REQUEST = 5;

export const ALLOWED_DOCUMENT_FORMATS = [
	"application/pdf",
	"application/msword",
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

const ALLOWED_FORMATS_MESSAGE = "Only PDF, DOC and DOCX files are allowed";

const fileSchema = z
	.instanceof(File)
	.refine(
		(file) => file.size <= MAX_FILE_SIZE_BYTES,
		"File must be smaller than 2MB",
	)
	.refine(
		(file) =>
			ALLOWED_DOCUMENT_FORMATS.includes(
				file.type as (typeof ALLOWED_DOCUMENT_FORMATS)[number],
			),
		ALLOWED_FORMATS_MESSAGE,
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

export const DocumentFormatSchema = z
	.enum(ALLOWED_DOCUMENT_FORMATS)
	.openapi("DocumentFormat", { example: "application/pdf" });

export const DocumentStatusSchema = z
	.enum(["PROCESSING", "PROCESSED", "FAILED"])
	.openapi("DocumentStatus", { example: "PROCESSED" });

export const DocumentSchema = z
	.object({
		id: z.uuid().openapi({ example: "550e8400-e29b-41d4-a716-446655440000" }),
		filename: z.string().openapi({ example: "contrato.pdf" }),
		format: DocumentFormatSchema,
		sizeInBytes: z.number().openapi({ example: 145020 }),
		bucket: z.string().openapi({ example: "documents-bucket" }),
		storageKey: z
			.string()
			.openapi({ example: "documents/550e8400/contrato.pdf" }),
		thumbnailKey: z
			.string()
			.nullable()
			.openapi({ example: "thumbnails/550e8400.jpg" }),
		thumbnailUrl: z.string().nullable(),
		fileUrl: z.string().openapi({ example: "https://" }),
		status: DocumentStatusSchema,
		createdAt: z.string().openapi({ example: "2026-12-20T22:00:00.000Z" }),
	})
	.openapi("Document");

export const QueuedDocumentSchema = DocumentSchema.pick({
	filename: true,
	format: true,
	sizeInBytes: true,
	bucket: true,
	storageKey: true,
})
	.extend({
		documentId: DocumentSchema.shape.id,
		requestedAt: z.string().openapi({ example: "2026-12-20T22:00:00.000Z" }),
	})
	.openapi("QueuedDocument");

export const ListDocumentsResponseSchema = z
	.object({
		count: z.number(),
		documents: z.array(DocumentSchema),
	})
	.openapi("ListDocumentsResponse");

export const UploadDocumentsResponseSchema = z
	.object({
		message: z.string(),
		count: z.number(),
		documents: z.array(QueuedDocumentSchema),
	})
	.openapi("UploadDocumentsResponse");

export const DocumentMetadataSchema = DocumentSchema.pick({
	filename: true,
	sizeInBytes: true,
	format: true,
});

export const ValidationErrorSchema = z
	.object({
		message: z.string(),
		errors: z.record(z.string(), z.array(z.string()).optional()),
	})
	.openapi("ValidationError");
