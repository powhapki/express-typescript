import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import { generateOpenAPIDocument } from "@/api-docs/openAPIDocumentGenerator";

export async function openAPIRoutes(server: FastifyInstance) {
	const openAPIDocument = generateOpenAPIDocument();
	const swaggerJson = async (request: FastifyRequest, reply: FastifyReply) => {
		const rawPath = request.raw.url?.split("?", 1)[0] ?? "";
		// Express matches the literal pathname before decoding, so encoded static segments must not serve JSON.
		if (!/^\/swagger\.json\/?$/i.test(rawPath)) return reply.callNotFound();
		return reply.type("application/json").send(openAPIDocument);
	};

	server.get("/swagger.json", swaggerJson);
}
