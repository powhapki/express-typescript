import type { FastifyInstance } from "fastify";

import { GetUserSchema } from "@/api/user/userModel";
import { userService } from "@/api/user/userService";
import { validateRequest } from "@/fastify-app/validateRequest";

export async function userRoutes(server: FastifyInstance) {
	server.get("/users", async (_request, reply) => {
		const serviceResponse = await userService.findAll();
		return reply.code(serviceResponse.statusCode).send(serviceResponse);
	});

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
