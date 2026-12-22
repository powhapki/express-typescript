import { createHash, randomUUID } from "node:crypto";
import { maxHeaderSize } from "node:http";
import { parse as legacyUrlParse } from "node:url";
import cors from "@fastify/cors";
import etag from "@fastify/etag";
import helmet from "@fastify/helmet";
import Fastify, { type FastifyInstance } from "fastify";
import { StatusCodes } from "http-status-codes";

import { env } from "@/common/utils/envConfig";
import { sendFinalHandler } from "@/fastify-app/finalHandler";
import { fresh } from "@/fastify-app/fresh";
import { registerJsonBodyParser } from "@/fastify-app/jsonBody";
import { registerRateLimit } from "@/fastify-app/rateLimit";
import { badUrlMarker, originalRequestUrl, rawPathname } from "@/fastify-app/requestTarget";
import { healthCheckRoutes } from "@/fastify-app/routes/healthCheck";
import { openAPIRoutes, swaggerUiNotFoundHandler } from "@/fastify-app/routes/openAPI";
import { userRoutes } from "@/fastify-app/routes/users";

// Express's etag package format, <length hex>-<sha1 base64, 27 chars>, so tags work across both servers (D14).
function expressEtagHash(payload: string | Buffer): string {
	const body = typeof payload === "string" ? Buffer.from(payload, "utf8") : payload;
	return `${body.length.toString(16)}-${createHash("sha1").update(body).digest("base64").substring(0, 27)}`;
}

export async function buildServer() {
	let server: FastifyInstance;
	server = Fastify({
		logger: true,
		requestIdHeader: "x-request-id",
		// Express generates a UUID when the client sends no X-Request-Id; Fastify defaults to "req-1".
		genReqId: () => randomUUID(),
		// Express sets "trust proxy" to true, so request.ip is the leftmost X-Forwarded-For entry (D9).
		trustProxy: true,
		// Express uses Node's default 5s keep-alive timeout; Fastify defaults to 72s.
		keepAliveTimeout: 5000,
		// Express uses Node's default 300s request timeout; Fastify defaults to no timeout.
		requestTimeout: 300_000,
		// Express runs the GET handler for HEAD (see onRoute below); Fastify's generated HEAD routes force a content-length on 304s.
		exposeHeadRoutes: false,
		routerOptions: {
			// Express accepts case-insensitive paths and optional trailing slashes (D3).
			caseSensitive: false,
			ignoreTrailingSlash: true,
			// Express has no route-parameter length cap (only Node's header size limit); Fastify defaults to 100 and answers 414.
			maxParamLength: maxHeaderSize,
			onBadUrl: (path, request, response) => {
				const rawRequest = request as typeof request & { [badUrlMarker]?: string };
				const previousPath = rawRequest[badUrlMarker];
				rawRequest[badUrlMarker] = previousPath ?? request.url ?? path;
				const escapedPath = rawPathname(path).replace(/%/g, "%25");
				// Escape malformed escapes once, force invalid target forms to the fallback, and never recurse.
				request.url =
					previousPath !== undefined
						? "/"
						: escapedPath.startsWith("/")
							? escapedPath
							: `/__swagger_ui_bad_url__/${escapedPath}`;
				server.routing(request, response);
			},
		},
	});

	// Express leaves clientError to Node, so remove Fastify's JSON handler and preserve native parser/socket behavior.
	server.server.removeAllListeners("clientError");

	server.addHook("onRoute", (routeOptions) => {
		if (routeOptions.method === "GET") routeOptions.method = ["GET", "HEAD"];
	});

	// Express's router uses parseurl@1.3.3 (fastpath for slash-prefixed targets without its 8 fallback code points) and returns 404 before middleware on legacy url.parse failure.
	const parseUrlFallbackChars = new Set([0x09, 0x0a, 0x0c, 0x0d, 0x20, 0x23, 0xa0, 0xfeff]);
	server.addHook("onRequest", async (request, reply) => {
		const originalUrl = originalRequestUrl(request.raw);
		if (originalUrl.startsWith("/")) {
			let fastPath = true;
			for (let i = 1; i < originalUrl.length; i++) {
				if (parseUrlFallbackChars.has(originalUrl.charCodeAt(i))) {
					fastPath = false;
					break;
				}
			}
			if (fastPath) return;
		}
		let parsedPathname: string | null = null;
		try {
			parsedPathname = legacyUrlParse(originalUrl).pathname;
		} catch {
			parsedPathname = null;
		}
		if (parsedPathname == null) {
			const savedUrl = request.raw.url;
			request.raw.url = originalUrl;
			// Express sets X-Powered-By before routing, and Helmet has not run when router pathname parsing fails.
			reply.header("X-Powered-By", "Express");
			try {
				return sendFinalHandler(request, reply);
			} finally {
				request.raw.url = savedUrl;
			}
		}
	});

	registerJsonBodyParser(server);

	await server.register(cors, {
		// A function origin makes the plugin send Vary: Origin, as Express's cors does for a fixed origin.
		origin: (_origin, callback) => callback(null, env.CORS_ORIGIN),
		credentials: true,
		// Express's cors default methods; Fastify defaults to GET,HEAD,POST.
		methods: "GET,HEAD,PUT,PATCH,POST,DELETE",
		// Express answers every OPTIONS as a preflight; Fastify rejects one without Origin with 400.
		strictPreflight: false,
	});
	await server.register(helmet);
	await registerRateLimit(server);
	// Express generates weak ETags by default. Its 304 rules differ from the plugin's, so the hook below decides 304s.
	await server.register(etag, { weak: true, replyWith304: false, hashFn: expressEtagHash });

	// Express's res.send: 304 only for fresh GET/HEAD responses with a 2xx status (req.fresh), without entity headers.
	server.addHook("onSend", async (request, reply, payload) => {
		if (request.method !== "GET" && request.method !== "HEAD") return payload;
		const status = reply.statusCode;
		if (!((status >= StatusCodes.OK && status < StatusCodes.MULTIPLE_CHOICES) || status === StatusCodes.NOT_MODIFIED)) {
			return payload;
		}
		const isFresh = fresh(request.headers, {
			etag: reply.getHeader("etag") as string | undefined,
			"last-modified": reply.getHeader("last-modified") as string | undefined,
		});
		if (!isFresh) return payload;
		reply.code(StatusCodes.NOT_MODIFIED);
		reply.removeHeader("content-type");
		reply.removeHeader("content-length");
		reply.removeHeader("transfer-encoding");
		// A null payload is the only way Fastify sends a 304 without a content-length header.
		return null;
	});

	server.addHook("onRequest", async (request, reply) => {
		reply.header("X-Request-Id", request.id);
	});

	server.addHook("preHandler", async (request, reply) => {
		const badUrl = (request.raw as typeof request.raw & { [badUrlMarker]?: string })[badUrlMarker];
		if (badUrl === undefined) return;
		const match = /^\/users\/([^/]+)\/?$/i.exec(rawPathname(badUrl));
		const id = match?.[1];
		if (!id) return;
		try {
			decodeURIComponent(id);
		} catch (error) {
			// Express decodes user parameters after global middleware, even when the method has no route.
			const decodeError = error as URIError & { status?: number };
			decodeError.message = `Failed to decode param '${id}'`;
			decodeError.status = StatusCodes.BAD_REQUEST;
			return sendFinalHandler(request, reply, decodeError);
		}
	});

	await server.register(healthCheckRoutes);
	await server.register(userRoutes);
	await server.register(openAPIRoutes);
	server.setNotFoundHandler(swaggerUiNotFoundHandler);
	await server.ready();
	return server;
}
