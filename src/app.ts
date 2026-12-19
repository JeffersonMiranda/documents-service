import { Hono } from "hono";
import { cors } from "hono/cors";
import routes from "./routes";

const app = new Hono();

app.use(
	"*",
	cors({
		origin: "*", // Em dev local, libera localhost:3000; em produção, restrinja para o domínio do seu frontend
		allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
		allowHeaders: ["Content-Type", "Authorization"],
	}),
);

app.get("/", (c) => {
	return c.text("Hello Hono!");
});

app.route("/", routes);

export default app;
