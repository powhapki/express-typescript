import cors from "@fastify/cors";
import etag from "@fastify/etag";
import helmet from "@fastify/helmet";
import Fastify from "fastify";

import { env } from "@/common/utils/envConfig";
import { registerRateLimit } from "@/fastify-app/rateLimit";
import { healthCheckRoutes } from "@/fastify-app/routes/healthCheck";

export async function buildServer() {
	const server = Fastify({
		logger: true,
		requestIdHeader: "x-request-id",
		// Express sets "trust proxy" to true, so request.ip is the leftmost X-Forwarded-For entry (D9).
		trustProxy: true,
		// Express accepts case-insensitive paths and optional trailing slashes (D3).
		routerOptions: { caseSensitive: false, ignoreTrailingSlash: true },
	});

	await server.register(cors, { origin: env.CORS_ORIGIN, credentials: true });
	await server.register(helmet);
	await registerRateLimit(server);
	// Express generates weak ETags by default.
	await server.register(etag, { weak: true });

	server.addHook("onRequest", async (request, reply) => {
		reply.header("X-Request-Id", request.id);
	});

	await server.register(healthCheckRoutes);
	await server.ready();
	return server;
}
