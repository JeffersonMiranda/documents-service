import { OpenAPIHono } from "@hono/zod-openapi";
import documents from "./documents.routes";

const routes = new OpenAPIHono();

routes.route("/documents", documents);

export default routes;
