import type { FastifyReply, FastifyRequest } from "fastify";
import finalhandler from "finalhandler";

import { env } from "@/common/utils/envConfig";

export function sendFinalHandler(request: FastifyRequest, reply: FastifyReply, error?: unknown) {
	for (const [name, value] of Object.entries(reply.getHeaders())) {
		if (value !== undefined) reply.raw.setHeader(name, value);
	}
	reply.hijack();
	finalhandler(request.raw, reply.raw, { env: env.NODE_ENV })(error);
	return reply;
}
