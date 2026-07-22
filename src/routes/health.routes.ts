/**
 * Defines operational routes that report whether the HTTP service is reachable.
 * This is the sole implemented endpoint in the initial scaffold.
 * It intentionally does not inspect databases or third-party services yet.
 */
import { Router } from "express";
export const healthRouter = Router();
healthRouter.get("/", (_request, response) => response.status(200).json({ status: "ok" }));

