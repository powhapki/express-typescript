import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import { generateOpenAPIDocument } from "@/api-docs/openAPIDocumentGenerator";

// Express extracts absolute-form pathnames but matches them literally, without decoding or normalization.
function rawPathname(target: string): string {
	const targetWithoutQuery = target.split("?", 1)[0] ?? "";
	const scheme = /^[a-z][a-z\d+.-]*:\/\//i.exec(targetWithoutQuery);
	if (!scheme) return targetWithoutQuery;
	const pathStart = targetWithoutQuery.indexOf("/", scheme[0].length);
	return pathStart === -1 ? "/" : targetWithoutQuery.slice(pathStart);
}

export async function openAPIRoutes(server: FastifyInstance) {
	const openAPIDocument = generateOpenAPIDocument();
	const swaggerJson = async (request: FastifyRequest, reply: FastifyReply) => {
		const rawPath = rawPathname(request.raw.url ?? "");
		if (!/^\/swagger\.json\/?$/i.test(rawPath)) return reply.callNotFound();
		return reply.type("application/json").send(openAPIDocument);
	};

	server.get("/swagger.json", swaggerJson);
}
