import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import { GetUserSchema } from "@/api/user/userModel";
import { userService } from "@/api/user/userService";
import { validateRequest } from "@/fastify-app/validateRequest";

export async function userRoutes(server: FastifyInstance) {
	const findAll = async (_request: FastifyRequest, reply: FastifyReply) => {
		const serviceResponse = await userService.findAll();
		return reply.code(serviceResponse.statusCode).send(serviceResponse);
	};

	server.get("/users", findAll);
	// Express's mounted router also treats exactly two trailing slashes as its root.
	server.get("/users//", findAll);

	server.get<{ Params: { id: string } }>(
		"/users/:id",
		{ preHandler: validateRequest(GetUserSchema) },
		async (request, reply) => {
			// Like the Express controller, parse the raw param rather than the Zod-transformed value.
			const id = Number.parseInt(request.params.id, 10);
			const serviceResponse = await userService.findById(id);
			return reply.code(serviceResponse.statusCode).send(serviceResponse);
		},
	);
}
