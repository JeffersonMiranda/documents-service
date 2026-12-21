import { OpenAPIHono } from "@hono/zod-openapi";
import { cors } from "hono/cors";
import routes from "./routes";

const app = new OpenAPIHono().basePath("/local");

app.use(
	"*",
	cors({
		origin: "*", // Em dev local, libera localhost:3000; em produção, restrinja para o domínio do seu frontend
		allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
		allowHeaders: ["Content-Type", "Authorization"],
	}),
);

app.route("/", routes);

app.doc("/doc", {
	openapi: "3.0.0",
	info: {
		version: "1.0.0",
		title: "Documents Service API",
	},
});

export default app;
