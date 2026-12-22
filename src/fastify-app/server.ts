import { randomUUID } from "node:crypto";
import cors from "@fastify/cors";
import etag from "@fastify/etag";
import helmet from "@fastify/helmet";
import Fastify from "fastify";

import { env } from "@/common/utils/envConfig";
import { registerRateLimit } from "@/fastify-app/rateLimit";
import { healthCheckRoutes } from "@/fastify-app/routes/healthCheck";
import { userRoutes } from "@/fastify-app/routes/users";

export async function buildServer() {
	const server = Fastify({
		logger: true,
		requestIdHeader: "x-request-id",
		// Express generates a UUID when the client sends no X-Request-Id; Fastify defaults to "req-1".
		genReqId: () => randomUUID(),
		// Express sets "trust proxy" to true, so request.ip is the leftmost X-Forwarded-For entry (D9).
		trustProxy: true,
		// Express uses Node's default 5s keep-alive timeout; Fastify defaults to 72s.
		keepAliveTimeout: 5000,
		// Express accepts case-insensitive paths and optional trailing slashes (D3).
		routerOptions: { caseSensitive: false, ignoreTrailingSlash: true },
	});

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
	// Express generates weak ETags by default.
	await server.register(etag, { weak: true });

	server.addHook("onRequest", async (request, reply) => {
		reply.header("X-Request-Id", request.id);
	});

	await server.register(healthCheckRoutes);
	await server.register(userRoutes);
	await server.ready();
	return server;
}
