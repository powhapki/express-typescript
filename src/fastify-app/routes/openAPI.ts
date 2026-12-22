import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { StatusCodes } from "http-status-codes";
import serveStatic from "serve-static";
import getAbsoluteSwaggerFsPath from "swagger-ui-dist/absolute-path.js";

import { generateOpenAPIDocument } from "@/api-docs/openAPIDocumentGenerator";
import { sendFinalHandler } from "@/fastify-app/finalHandler";
import { originalRequestUrl, rawPathname } from "@/fastify-app/requestTarget";
import { generateSwaggerUiInit, swaggerUiHtml } from "@/fastify-app/swaggerUi";

const openAPIDocument = generateOpenAPIDocument();
const swaggerUiInit = generateSwaggerUiInit(openAPIDocument);
const defaultSwaggerUiRoot = getAbsoluteSwaggerFsPath();

// Mirrors swagger-ui-express's trimQuery(req.url), which strips only the query string before suffix checks.
function trimQuery(url: string): string {
	const queryIndex = url.indexOf("?");
	return queryIndex === -1 ? url : url.slice(0, queryIndex);
}

export function swaggerUiNotFoundHandler(request: FastifyRequest, reply: FastifyReply) {
	const target = trimQuery(originalRequestUrl(request.raw));
	if (target.endsWith("/package.json")) {
		return reply.code(StatusCodes.NOT_FOUND).type("text/plain; charset=utf-8").send("Not Found");
	}
	if (target.endsWith("/swagger-ui-init.js")) {
		return reply.type("application/javascript; charset=utf-8").send(swaggerUiInit);
	}
	return reply.type("text/html; charset=utf-8").send(swaggerUiHtml);
}

export function createOpenAPIRoutes(swaggerUiRoot = defaultSwaggerUiRoot) {
	// Default fallthrough: true matches swagger-ui-express so missing/rejected paths fall through to HTML while FS errors reach finalhandler.
	const swaggerAssetMiddleware = serveStatic(swaggerUiRoot, { index: false });

	async function serveSwaggerAsset(request: FastifyRequest, reply: FastifyReply) {
		const originalUrl = originalRequestUrl(request.raw);
		const trimmedTarget = trimQuery(originalUrl);
		if (trimmedTarget.endsWith("/package.json") || trimmedTarget.endsWith("/swagger-ui-init.js")) {
			return swaggerUiNotFoundHandler(request, reply);
		}

		for (const [name, value] of Object.entries(reply.getHeaders())) {
			if (value !== undefined) reply.raw.setHeader(name, value);
		}

		type AssetOutcome = { type: "served" } | { type: "fallthrough" } | { type: "error"; error: unknown };
		const outcome = await new Promise<AssetOutcome>((resolveOutcome) => {
			const savedUrl = request.raw.url;
			// Keep the original wire target on req.url until serve-static finishes so async directory redirects preserve it.
			request.raw.url = originalUrl;

			const cleanup = () => {
				reply.raw.off("finish", onDone);
				reply.raw.off("close", onDone);
				request.raw.url = savedUrl;
			};
			const onDone = () => {
				cleanup();
				resolveOutcome({ type: "served" });
			};
			reply.raw.once("finish", onDone);
			reply.raw.once("close", onDone);

			try {
				swaggerAssetMiddleware(request.raw, reply.raw, (error) => {
					cleanup();
					if (error) resolveOutcome({ type: "error", error });
					else resolveOutcome({ type: "fallthrough" });
				});
			} catch (error) {
				cleanup();
				resolveOutcome({ type: "error", error });
			}
		});

		if (outcome.type === "served") {
			reply.hijack();
			return reply;
		}
		if (outcome.type === "error") {
			return sendFinalHandler(request, reply, outcome.error);
		}
		return swaggerUiNotFoundHandler(request, reply);
	}

	return async function openAPIRoutesPlugin(server: FastifyInstance) {
		const swaggerJson = async (request: FastifyRequest, reply: FastifyReply) => {
			const rawPath = rawPathname(originalRequestUrl(request.raw));
			if (!/^\/swagger\.json\/?$/i.test(rawPath)) return reply.callNotFound();
			return reply.type("application/json").send(openAPIDocument);
		};

		server.get("/swagger.json", swaggerJson);
		server.get("/*", serveSwaggerAsset);
	};
}

export const openAPIRoutes = createOpenAPIRoutes();
