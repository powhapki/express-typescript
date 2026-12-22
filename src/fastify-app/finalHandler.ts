import type { FastifyReply, FastifyRequest } from "fastify";
import finalhandler from "finalhandler";

export function sendFinalHandler(request: FastifyRequest, reply: FastifyReply, error?: unknown) {
	if (!reply.raw.headersSent) {
		for (const [name, value] of Object.entries(reply.getHeaders())) {
			if (value !== undefined) reply.raw.setHeader(name, value);
		}
	}
	reply.hijack();
	finalhandler(request.raw, reply.raw, { env: process.env.NODE_ENV || "development" })(error);
	return reply;
}
