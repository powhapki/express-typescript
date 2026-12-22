import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import { generateOpenAPIDocument } from "@/api-docs/openAPIDocumentGenerator";

export async function openAPIRoutes(server: FastifyInstance) {
	const openAPIDocument = generateOpenAPIDocument();
	const swaggerJson = async (_request: FastifyRequest, reply: FastifyReply) =>
		reply.type("application/json").send(openAPIDocument);

	server.get("/swagger.json", swaggerJson);
}
