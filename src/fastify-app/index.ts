import { z } from "zod";

import { env } from "@/common/utils/envConfig";
import { buildServer } from "@/fastify-app/server";

async function main() {
	const port = z.coerce.number().int().min(1).max(65535).default(8081).parse(process.env.PORT_FASTIFY);
	const server = await buildServer();

	const onCloseSignal = async () => {
		const timeout = setTimeout(() => process.exit(1), 10000);
		timeout.unref();
		try {
			await server.close();
		} catch (error) {
			server.log.error(error);
			process.exitCode = 1;
		} finally {
			clearTimeout(timeout);
		}
	};

	process.once("SIGINT", onCloseSignal);
	process.once("SIGTERM", onCloseSignal);

	try {
		await server.listen({ port, host: env.HOST });
	} catch (error) {
		server.log.error(error);
		await server.close();
		process.exitCode = 1;
	}
}

main().catch((error: unknown) => {
	console.error(error);
	process.exitCode = 1;
});
