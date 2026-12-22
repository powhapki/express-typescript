import type { FastifyReply, FastifyRequest } from "fastify";
import { StatusCodes } from "http-status-codes";
import type { ZodError, ZodSchema } from "zod";

import { ServiceResponse } from "@/common/models/serviceResponse";

// Fastify preHandler equivalent of validateRequest in src/common/utils/httpHandlers.ts (same error message and body).
export const validateRequest = (schema: ZodSchema) => async (request: FastifyRequest, reply: FastifyReply) => {
	try {
		await schema.parseAsync({ body: request.body, query: request.query, params: request.params });
	} catch (err) {
		const errors = (err as ZodError).errors.map((e) => {
			const fieldPath = e.path.length > 0 ? e.path.join(".") : "root";
			return `${fieldPath}: ${e.message}`;
		});

		const errorMessage =
			errors.length === 1
				? `Invalid input: ${errors[0]}`
				: `Invalid input (${errors.length} errors): ${errors.join("; ")}`;

		const serviceResponse = ServiceResponse.failure(errorMessage, null, StatusCodes.BAD_REQUEST);
		return reply.code(serviceResponse.statusCode).send(serviceResponse);
	}
};
