import { existsSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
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
const swaggerUiRoot = getAbsoluteSwaggerFsPath();
// Misses are handled before invoking the middleware, so every middleware completion has a response path.
const swaggerAssetMiddleware = serveStatic(swaggerUiRoot, { index: false, fallthrough: false });

export function swaggerUiNotFoundHandler(request: FastifyRequest, reply: FastifyReply) {
	const target = rawPathname(originalRequestUrl(request.raw));
	if (target.endsWith("/package.json")) {
		return reply.code(StatusCodes.NOT_FOUND).type("text/plain; charset=utf-8").send("Not Found");
	}
	if (target.endsWith("/swagger-ui-init.js")) {
		return reply.type("application/javascript; charset=utf-8").send(swaggerUiInit);
	}
	return reply.type("text/html; charset=utf-8").send(swaggerUiHtml);
}

async function serveSwaggerAsset(request: FastifyRequest, reply: FastifyReply) {
	const originalUrl = originalRequestUrl(request.raw);
	const target = rawPathname(originalUrl);
	if (target.endsWith("/package.json") || target.endsWith("/swagger-ui-init.js")) {
		return swaggerUiNotFoundHandler(request, reply);
	}

	const rawPath = rawPathname(originalUrl);
	let decodedPath: string;
	try {
		decodedPath = decodeURIComponent(rawPath);
	} catch {
		return swaggerUiNotFoundHandler(request, reply);
	}

	const filePath = resolve(swaggerUiRoot, `.${decodedPath}`);
	if (
		(decodedPath.endsWith("/") && (filePath !== swaggerUiRoot || rawPath.endsWith("/"))) ||
		(filePath !== swaggerUiRoot && dirname(filePath) !== swaggerUiRoot) ||
		!existsSync(filePath)
	) {
		return swaggerUiNotFoundHandler(request, reply);
	}
	const stats = statSync(filePath);
	if (!stats.isFile() && (filePath !== swaggerUiRoot || !stats.isDirectory())) {
		return swaggerUiNotFoundHandler(request, reply);
	}

	for (const [name, value] of Object.entries(reply.getHeaders())) {
		if (value !== undefined) reply.raw.setHeader(name, value);
	}
	reply.hijack();
	await new Promise<void>((resolveResponse) => {
		reply.raw.once("finish", resolveResponse);
		reply.raw.once("close", resolveResponse);
		swaggerAssetMiddleware(request.raw, reply.raw, (error) => {
			sendFinalHandler(request, reply, error ?? new Error(`Swagger UI asset did not respond: ${decodedPath}`));
		});
	});
	return reply;
}

export async function openAPIRoutes(server: FastifyInstance) {
	const swaggerJson = async (request: FastifyRequest, reply: FastifyReply) => {
		const rawPath = rawPathname(originalRequestUrl(request.raw));
		if (!/^\/swagger\.json\/?$/i.test(rawPath)) return reply.callNotFound();
		return reply.type("application/json").send(openAPIDocument);
	};

	server.get("/swagger.json", swaggerJson);
	server.get("/*", serveSwaggerAsset);
}
