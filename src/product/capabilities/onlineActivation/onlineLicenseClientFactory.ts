import type { OnlineLicenseActivationClient, OnlineLicenseProvider } from "./onlineLicenseClient.js";
import { LemonSqueezyLicenseClient } from "./lemonSqueezyLicenseClient.js";
import { resolveLemonSqueezyRuntimeConfig } from "./lemonSqueezyRuntimeConfig.js";
import { PolarLicenseClient } from "./polarLicenseClient.js";

// Prefix selects a transport only; a provider-verified identity is required to grant Pro.
export function providerForNewLicense(key: string): OnlineLicenseProvider | undefined {
  const value = key.trim();
  if (/^DVQR-(PF|PRO)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) return "polar";
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) return "lemonSqueezy";
  return undefined;
}
export async function createOnlineLicenseClient(provider: string | undefined): Promise<OnlineLicenseActivationClient | undefined> {
  if (provider === "polar") return new PolarLicenseClient();
  if (provider === "lemonSqueezy") {
    const config = await resolveLemonSqueezyRuntimeConfig();
    return new LemonSqueezyLicenseClient({ timeoutMs: 10_000, pathfinderVariantIds: config.pathfinderVariantIds });
  }
  return undefined;
}
