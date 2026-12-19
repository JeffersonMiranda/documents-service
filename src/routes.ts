import { Hono } from "hono";
import documents from "./documents.routes";

const routes = new Hono();

routes.route("/documents", documents);

export default routes;
