import type { DocumentMetadata } from "./documents.types";

export function extractDocumentMetadata(file: File): DocumentMetadata {
	return {
		filename: file.name,
		sizeInBytes: file.size,
		format: file.type || file.name.split(".").pop()?.toLowerCase() || "unknown",
	};
}
