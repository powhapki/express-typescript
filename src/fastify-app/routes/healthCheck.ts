import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import { ServiceResponse } from "@/common/models/serviceResponse";
import { originalRequestUrl, rawPathname } from "@/fastify-app/requestTarget";

export async function healthCheckRoutes(server: FastifyInstance) {
	const healthCheck = async (request: FastifyRequest, reply: FastifyReply) => {
		if (!/^\/health-check\/{0,2}$/i.test(rawPathname(originalRequestUrl(request.raw)))) return reply.callNotFound();
		const serviceResponse = ServiceResponse.success("Service is healthy", null);
		return reply.code(serviceResponse.statusCode).send(serviceResponse);
	};

	server.get("/health-check", healthCheck);
	// Express's mounted router also treats exactly two trailing slashes as its root.
	server.get("/health-check//", healthCheck);
}
