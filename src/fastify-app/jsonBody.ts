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
					if (formError) {
						sendParserError(request, reply, formError);
						resolve();
						return;
					}
					const rawRequest = request.raw as typeof request.raw & { body?: unknown };
					const contentType = rawRequest.headers["content-type"];
					if (contentType !== undefined) {
						// Fastify must not reject parameter formatting that body-parser already accepted.
						rawRequest.headers["content-type"] =
							rawRequest.body === undefined
								? "application/octet-stream"
								: (contentType.split(";", 1)[0]?.trim().toLowerCase() ?? "application/octet-stream");
					} else if (rawRequest.method === "QUERY") {
						// Fastify rejects bodyless QUERY without Content-Type, whereas Express routes it to the fallback.
						rawRequest.headers["content-type"] = "application/octet-stream";
					}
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
	server.removeContentTypeParser("text/plain");
	server.addContentTypeParser("*", (request, payload, done) => {
		const body = (request.raw as typeof request.raw & { body?: unknown }).body;
		if (body !== undefined) {
			done(null, body);
			return;
		}
		// Draining must not delay a response for a body that Express ignores.
		payload.on("error", () => {});
		payload.resume();
		done(null, undefined);
	});
}
