export const INTEGRATION_STATES = [
  "VERIFIED",
  "NOT_CONFIGURED",
  "SANDBOX",
  "DEMO",
  "FAILED",
  "NOT_IMPLEMENTED",
] as const;
export type IntegrationState = (typeof INTEGRATION_STATES)[number];

export const INTEGRATION_STATE_LABEL: Record<IntegrationState, string> = {
  VERIFIED: "Implemented and verified",
  NOT_CONFIGURED: "Implemented but not configured",
  SANDBOX: "Sandbox / test mode",
  DEMO: "Demonstration mode",
  FAILED: "Failed / disconnected",
  NOT_IMPLEMENTED: "Not implemented",
};
