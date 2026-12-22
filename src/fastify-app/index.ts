import { z } from "zod";

import { startFastifyServer } from "@/fastify-app/listen";

async function main() {
	const port = z.coerce.number().int().min(1).max(65535).default(8081).parse(process.env.PORT_FASTIFY);
	await startFastifyServer(port);
}

main().catch((error: unknown) => {
	console.error(error);
	process.exitCode = 1;
});
