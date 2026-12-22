import { chmodSync, mkdtempSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { createConnection } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Fastify, { type FastifyInstance } from "fastify";
import { StatusCodes } from "http-status-codes";

import { generateOpenAPIDocument } from "@/api-docs/openAPIDocumentGenerator";
import { createOpenAPIRoutes, swaggerUiNotFoundHandler } from "@/fastify-app/routes/openAPI";
import { buildServer } from "@/fastify-app/server";

function rawHttpGet(port: number, rawTarget: string): Promise<{ status: number; contentType: string; body: string }> {
	return new Promise((resolve, reject) => {
		const socket = createConnection({ host: "127.0.0.1", port }, () => {
			socket.write(`GET ${rawTarget} HTTP/1.1\r\nHost: localhost:${port}\r\nConnection: close\r\n\r\n`);
		});
		const chunks: Buffer[] = [];
		socket.on("data", (chunk) => chunks.push(chunk));
		socket.on("end", () => {
			const raw = Buffer.concat(chunks).toString("utf8");
			const [head, ...rest] = raw.split("\r\n\r\n");
			const lines = head.split("\r\n");
			const status = Number(lines[0]?.split(" ")[1] ?? 0);
			const contentType =
				lines
					.slice(1)
					.find((line) => line.toLowerCase().startsWith("content-type:"))
					?.split(":")
					.slice(1)
					.join(":")
					.trim() ?? "";
			resolve({ status, contentType, body: rest.join("\r\n\r\n") });
		});
		socket.on("error", reject);
	});
}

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

	describe("Swagger static asset parity", () => {
		it("falls through to Swagger HTML when serve-static rejects root-relative traversal", async () => {
			for (const url of ["/../swagger-ui-dist/swagger-ui.css", "/%2e%2e/swagger-ui-dist/swagger-ui.css"]) {
				const response = await app.inject({ method: "GET", url });
				expect(response.statusCode).toBe(StatusCodes.OK);
				expect(response.headers["content-type"]).toContain("text/html");
				expect(response.body).toContain("swagger-ui");
			}
		});

		it("applies /package.json and /swagger-ui-init.js suffix checks on the query-trimmed raw target", async () => {
			const wireApp = await buildServer();
			await wireApp.listen({ port: 0, host: "127.0.0.1" });
			const port = (wireApp.server.address() as AddressInfo).port;
			try {
				const absPkg = await rawHttpGet(port, "http://package.json");
				expect(absPkg.status).toBe(StatusCodes.NOT_FOUND);
				expect(absPkg.contentType).toContain("text/plain");

				const absInit = await rawHttpGet(port, "http://swagger-ui-init.js");
				expect(absInit.status).toBe(StatusCodes.OK);
				expect(absInit.contentType).toContain("application/javascript");

				const pkgFragment = await rawHttpGet(port, "/package.json#frag");
				expect(pkgFragment.status).toBe(StatusCodes.OK);
				expect(pkgFragment.contentType).toContain("application/json");

				const initFragment = await rawHttpGet(port, "/swagger-ui-init.js#frag");
				expect(initFragment.status).toBe(StatusCodes.OK);
				expect(initFragment.contentType).toContain("text/html");
				expect(initFragment.body).toContain("swagger-ui");
			} finally {
				await wireApp.close();
			}
		});

		it("forwards asset directory permission errors to finalhandler (500 HTML)", async () => {
			const dir = mkdtempSync(join(tmpdir(), "swagger-static-perm-"));
			const restrictedApp = Fastify();
			await restrictedApp.register(createOpenAPIRoutes(dir));
			restrictedApp.setNotFoundHandler(swaggerUiNotFoundHandler);
			await restrictedApp.ready();

			try {
				chmodSync(dir, 0o000);
				const response = await restrictedApp.inject({ method: "GET", url: "/swagger-ui.css" });
				expect(response.statusCode).toBe(StatusCodes.INTERNAL_SERVER_ERROR);
				expect(response.headers["content-type"]).toContain("text/html");
			} finally {
				chmodSync(dir, 0o755);
				await restrictedApp.close();
				rmSync(dir, { recursive: true, force: true });
			}
		});
	});
});
