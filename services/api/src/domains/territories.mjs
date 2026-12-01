/**
 * Territory Registry domain routes — blueprint §8 digital identity, ADR-0014 (Phase 4.1).
 * Registration order is owned by server.mjs and matches the original order.
 */
import { domainContext as D } from "./context.mjs";

export function registerTerritoriesRoutes() {