import type { FastifyInstance } from "fastify";
import { StatusCodes } from "http-status-codes";

import type { ServiceResponse } from "@/common/models/serviceResponse";
import { buildServer } from "@/fastify-app/server";

describe("Fastify Health Check API endpoints", () => {
	let app: FastifyInstance;

	beforeAll(async () => {
		app = await buildServer();
	});

	afterAll(async () => {
		await app.close();
	});

	it("GET /health-check - success", async () => {
		const response = await app.inject({ method: "GET", url: "/health-check" });
		const result: ServiceResponse = response.json();

		expect(response.statusCode).toEqual(StatusCodes.OK);
		expect(result.success).toBeTruthy();
		expect(result.responseObject).toBeNull();
		expect(result.message).toEqual("Service is healthy");
	});
});
