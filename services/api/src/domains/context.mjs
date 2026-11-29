/**
 * Domain-module context — the shared bag wired by server.mjs inside createApp.
 * Every domain module destructures the full context, so handlers keep their
 * original identifiers and behavior is unchanged by the extraction.
 */
export const domainContext = {};

export function setDomainContext(ctx) {
  for (const key of Object.keys(ctx)) domainContext[key] = ctx[key];
}
