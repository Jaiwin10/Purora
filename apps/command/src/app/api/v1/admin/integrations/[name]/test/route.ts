import { ApiError, ok, route } from "@/server/http";
import { testIntegration } from "@/server/integrations/registry";
import { recordIntegration, type IntegrationName } from "@/server/integrations/status";

export const POST = route<{ name: string }>({ roles: ["admin"], rpm: 10 }, async ({ params }) => {
  try {
    await testIntegration(params.name);
    return ok({ name: params.name, ok: true });
  } catch (e) {
    const msg = (e as Error).message;
    if (!msg.includes("not a ping")) await recordIntegration(params.name as IntegrationName, false, msg);
    throw new ApiError(502, "TEST_FAILED", msg);
  }
});
