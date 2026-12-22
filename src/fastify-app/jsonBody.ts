import bodyParser from "body-parser";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import { sendFinalHandler } from "@/fastify-app/finalHandler";

const jsonParser = bodyParser.json();
const urlEncodedParser = bodyParser.urlencoded({ extended: true });

function sendParserError(request: FastifyRequest, reply: FastifyReply, error: unknown) {
	reply.header("X-Powered-By", "Express");
	sendFinalHandler(request, reply, error);
}

export function registerJsonBodyParser(server: FastifyInstance) {
	// Express parses JSON and URL-encoded bodies before CORS, helmet, rate limiting and request IDs.
	server.addHook("onRequest", async (request, reply) => {
		await new Promise<void>((resolve) => {
			jsonParser(request.raw, reply.raw, (jsonError?: unknown) => {
				if (jsonError) {
					sendParserError(request, reply, jsonError);
					resolve();
					return;
				}
				urlEncodedParser(request.raw, reply.raw, (formError?: unknown) => {
					if (formError) sendParserError(request, reply, formError);
					resolve();
				});
			});
		});
	});

	server.removeContentTypeParser("application/json");
	server.addContentTypeParser("application/json", (request, _payload, done) => {
		done(null, (request.raw as typeof request.raw & { body?: unknown }).body);
	});
	server.addContentTypeParser("application/x-www-form-urlencoded", (request, _payload, done) => {
		done(null, (request.raw as typeof request.raw & { body?: unknown }).body);
	});
}
