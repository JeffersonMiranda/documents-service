import { Hono } from "hono";

const documents = new Hono();

documents.post("/", async (c) => {
	const body = await c.req.parseBody({ all: true });
	const uploaded = body.files;

	const files = Array.isArray(uploaded)
		? uploaded
		: uploaded == null
			? []
			: [uploaded];

	return c.json({
		message: "Files received",
		count: files.length,
	});
});

export default documents;
