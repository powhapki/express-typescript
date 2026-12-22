import express, { type Request, type Response, type Router } from "express";

import { healthCheckRegistry } from "@/api/healthCheck/healthCheckOpenAPI";
import { ServiceResponse } from "@/common/models/serviceResponse";

export { healthCheckRegistry };
export const healthCheckRouter: Router = express.Router();

healthCheckRouter.get("/", (_req: Request, res: Response) => {
	const serviceResponse = ServiceResponse.success("Service is healthy", null);
	res.status(serviceResponse.statusCode).send(serviceResponse);
});
