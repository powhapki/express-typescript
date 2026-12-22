import fs from "node:fs";
import type { AddressInfo } from "node:net";
import { createConnection } from "node:net";
import type { FastifyInstance } from "fastify";
import { StatusCodes } from "http-status-codes";

import { generateOpenAPIDocument } from "@/api-docs/openAPIDocumentGenerator";
import { buildServer } from "@/fastify-app/server";

function rawHttpGet(
	port: number,
	rawTarget: string,
): Promise<{ status: number; headers: Record<string, string>; body: string }> {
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
			const headers: Record<string, string> = {};
			for (const line of lines.slice(1)) {
				const idx = line.indexOf(":");
				if (idx > 0) headers[line.slice(0, idx).toLowerCase()] = line.slice(idx + 1).trim();
			}
			resolve({ status, headers, body: rest.join("\r\n\r\n") });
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
		it("preserves raw wire targets for traversal fallthrough, suffix checks, and directory redirects", async () => {
			const wireApp = await buildServer();
			await wireApp.listen({ port: 0, host: "127.0.0.1" });
			const port = (wireApp.server.address() as AddressInfo).port;
			try {
				for (const target of ["/../swagger-ui-dist/swagger-ui.css", "/%2e%2e/swagger-ui-dist/swagger-ui.css"]) {
					const res = await rawHttpGet(port, target);
					expect(res.status).toBe(StatusCodes.OK);
					expect(res.headers["content-type"]).toContain("text/html");
					expect(res.body).toContain("swagger-ui");
				}

				const absPkg = await rawHttpGet(port, "http://package.json");
				expect(absPkg.status).toBe(StatusCodes.NOT_FOUND);
				expect(absPkg.headers["content-type"]).toContain("text/plain");

				const absInit = await rawHttpGet(port, "http://swagger-ui-init.js");
				expect(absInit.status).toBe(StatusCodes.OK);
				expect(absInit.headers["content-type"]).toContain("application/javascript");

				const pkgFragment = await rawHttpGet(port, "/package.json#frag");
				expect(pkgFragment.status).toBe(StatusCodes.OK);
				expect(pkgFragment.headers["content-type"]).toContain("application/json");

				const initFragment = await rawHttpGet(port, "/swagger-ui-init.js#frag");
				expect(initFragment.status).toBe(StatusCodes.OK);
				expect(initFragment.headers["content-type"]).toContain("text/html");
				expect(initFragment.body).toContain("swagger-ui");

				const dirRedirect = await rawHttpGet(port, "http://localhost/.#frag");
				expect(dirRedirect.status).toBe(StatusCodes.MOVED_PERMANENTLY);
				expect(dirRedirect.headers.location).toBe("http://localhost/./#frag");

				const slashUserinfo = await rawHttpGet(port, "//%ZZ@localhost/swagger-ui-init.js");
				expect(slashUserinfo.status).toBe(StatusCodes.OK);
				expect(slashUserinfo.headers["content-type"]).toContain("application/javascript");

				for (const [target, expectedText] of [
					["http://%FF@localhost/swagger-ui.css", "Cannot GET resource"],
					["http://%ZZ@localhost/swagger-ui.css", "Cannot GET resource"],
					["http://%FF@localhost/%ZZ", "Cannot GET resource"],
					["ssh://swagger-ui-init.js", "Cannot GET null"],
				] as const) {
					const badTarget = await rawHttpGet(port, target);
					expect(badTarget.status).toBe(StatusCodes.NOT_FOUND);
					expect(badTarget.headers["x-powered-by"]).toBe("Express");
					expect(badTarget.headers["content-type"]).toContain("text/html");
					expect(badTarget.body).toContain(expectedText);
				}
			} finally {
				await wireApp.close();
			}
		});

		it("forwards asset lookup permission errors to finalhandler (500 HTML)", async () => {
			const originalStat = fs.stat;
			const statSpy = vi.spyOn(fs, "stat").mockImplementation(((
				path: fs.PathLike,
				optionsOrCb: unknown,
				maybeCb?: unknown,
			) => {
				const cb = (typeof optionsOrCb === "function" ? optionsOrCb : maybeCb) as (
					err: NodeJS.ErrnoException | null,
					stats?: fs.Stats,
				) => void;
				if (String(path).endsWith("swagger-ui.css")) {
					const err = Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" });
					queueMicrotask(() => cb(err));
					return;
				}
				return (originalStat as (...args: unknown[]) => unknown)(path, optionsOrCb, maybeCb);
			}) as typeof fs.stat);

			try {
				const response = await app.inject({ method: "GET", url: "/swagger-ui.css" });
				expect(response.statusCode).toBe(StatusCodes.INTERNAL_SERVER_ERROR);
				expect(response.headers["content-type"]).toContain("text/html");
			} finally {
				statSpy.mockRestore();
			}
		});
	});
});
