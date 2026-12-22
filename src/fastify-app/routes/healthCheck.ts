import type { FastifyInstance } from "fastify";

import { ServiceResponse } from "@/common/models/serviceResponse";

export async function healthCheckRoutes(server: FastifyInstance) {
	server.get("/health-check", async (_request, reply) => {
		const serviceResponse = ServiceResponse.success("Service is healthy", null);
		return reply.code(serviceResponse.statusCode).send(serviceResponse);
	});
}
