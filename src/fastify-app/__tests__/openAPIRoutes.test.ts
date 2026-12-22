import type { FastifyInstance } from "fastify";
import { StatusCodes } from "http-status-codes";

import { generateOpenAPIDocument } from "@/api-docs/openAPIDocumentGenerator";
import { buildServer } from "@/fastify-app/server";

describe("Fastify OpenAPI Router", () => {
	let app: FastifyInstance;

	beforeAll(async () => {
		app = await buildServer();
	});

	afterAll(async () => {
		await app.close();
	});

	describe("Swagger JSON route", () => {
		it("should return Swagger JSON content", async () => {
			// Arrange
			const expectedResponse = generateOpenAPIDocument();

			// Act
			const response = await app.inject({ method: "GET", url: "/swagger.json" });

			// Assert
			expect(response.statusCode).toBe(StatusCodes.OK);
			expect(response.headers["content-type"]).toContain("application/json");
			expect(response.json()).toEqual(expectedResponse);
		});

		it("should serve the Swagger UI", async () => {
			// Act
			const response = await app.inject({ method: "GET", url: "/" });

			// Assert
			expect(response.statusCode).toBe(StatusCodes.OK);
			expect(response.headers["content-type"]).toContain("text/html");
			expect(response.body).toContain("swagger-ui");
		});
	});
});
