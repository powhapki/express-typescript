import cors from "@fastify/cors";
import etag from "@fastify/etag";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import Fastify from "fastify";

import { env } from "@/common/utils/envConfig";
import { healthCheckRoutes } from "@/fastify-app/routes/healthCheck";

export async function buildServer() {
	const server = Fastify({
		logger: true,
		requestIdHeader: "x-request-id",
		// Express accepts case-insensitive paths and optional trailing slashes (D3).
		routerOptions: { caseSensitive: false, ignoreTrailingSlash: true },
	});

	await server.register(cors, { origin: env.CORS_ORIGIN, credentials: true });
	await server.register(helmet);
	await server.register(rateLimit, {
		max: env.COMMON_RATE_LIMIT_MAX_REQUESTS,
		timeWindow: 15 * 60 * env.COMMON_RATE_LIMIT_WINDOW_MS,
	});
	// Express generates weak ETags by default.
	await server.register(etag, { weak: true });

	server.addHook("onRequest", async (request, reply) => {
		reply.header("X-Request-Id", request.id);
	});

	await server.register(healthCheckRoutes);
	await server.ready();
	return server;
}
