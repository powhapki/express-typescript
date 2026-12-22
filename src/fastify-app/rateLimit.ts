import rateLimit from "@fastify/rate-limit";
import type { FastifyInstance } from "fastify";
import { StatusCodes } from "http-status-codes";

import { env } from "@/common/utils/envConfig";

const windowMs = 15 * 60 * env.COMMON_RATE_LIMIT_WINDOW_MS;
const limit = env.COMMON_RATE_LIMIT_MAX_REQUESTS;

// Reproduces src/common/middleware/rateLimiter.ts (express-rate-limit with legacyHeaders and
// standardHeaders draft-6); @fastify/rate-limit only counts, the headers and 429 are set here.
export async function registerRateLimit(server: FastifyInstance) {
	// global: false because the plugin's own hook sends different headers and a JSON 429.
	await server.register(rateLimit, {
		global: false,
		max: limit,
		timeWindow: windowMs,
		// Express keys on req.ip (trust proxy: true); the plugin default would group IPv6 by subnet.
		keyGenerator: (request) => request.ip,
	});

	const checkRateLimit = server.createRateLimit();

	server.addHook("onRequest", async (request, reply) => {
		const result = await checkRateLimit(request);
		if (result.isAllowed) return;

		const resetTime = Date.now() + result.ttl;
		const resetSeconds = Math.max(0, Math.ceil(result.ttl / 1000));

		reply.header("X-RateLimit-Limit", String(limit));
		reply.header("X-RateLimit-Remaining", String(result.remaining));
		// Express sends X-RateLimit-Reset as epoch seconds; the plugin default is seconds remaining (D8).
		reply.header("X-RateLimit-Reset", String(Math.ceil(resetTime / 1000)));
		reply.header("RateLimit-Policy", `${limit};w=${Math.ceil(windowMs / 1000)}`);
		reply.header("RateLimit-Limit", String(limit));
		reply.header("RateLimit-Remaining", String(result.remaining));
		reply.header("RateLimit-Reset", String(resetSeconds));

		if (result.isExceeded) {
			reply.header("Retry-After", String(resetSeconds));
			// Express sends the message string with res.send, so it is text/html.
			return reply
				.code(StatusCodes.TOO_MANY_REQUESTS)
				.type("text/html; charset=utf-8")
				.send("Too many requests, please try again later.");
		}
	});
}
