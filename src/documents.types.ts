export type DocumentMetadata = {
	filename: string;
	sizeInBytes: number;
	format: string;
};

export type DocumentUploadJob = {
	documentId: string;
	filename: string;
	sizeInBytes: number;
	format: string;
	bucket: string;
	storageKey: string;
	requestedAt: string;
};
