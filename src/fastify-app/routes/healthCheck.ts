import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import { ServiceResponse } from "@/common/models/serviceResponse";

export async function healthCheckRoutes(server: FastifyInstance) {
	const healthCheck = async (_request: FastifyRequest, reply: FastifyReply) => {
		const serviceResponse = ServiceResponse.success("Service is healthy", null);
		return reply.code(serviceResponse.statusCode).send(serviceResponse);
	};

	server.get("/health-check", healthCheck);
	// Express's mounted router also treats exactly two trailing slashes as its root.
	server.get("/health-check//", healthCheck);
}
