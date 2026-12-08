import * as vscode from "vscode";
import { canRunCrossEnvironmentDiff, shouldShowComparisonTeaser } from "../capabilityResolver.js";
import { clearEntitlementCache, persistEntitlementCache, resolveEntitlement } from "../entitlementResolver.js";
import { createOnlineLicenseClient } from "./onlineLicenseClientFactory.js";
import { readOnlineLicenseKey, polarRegistrationFromEntitlement, storePolarRegistration } from "./onlineEntitlementSecrets.js";
import { refreshOnlinePro } from "./onlineProActivationService.js";
import { runCommercialOperation } from "./commercialOperationLock.js";

async function refreshCommercialCapabilityContexts(): Promise<void> {
  await vscode.commands.executeCommand("setContext", "dvQuickRun.crossEnvironmentDiffAvailable", canRunCrossEnvironmentDiff());
  await vscode.commands.executeCommand("setContext", "dvQuickRun.crossEnvironmentDiffTeaserAvailable", shouldShowComparisonTeaser());
}
export function scheduleOnlineEntitlementRefresh(context: vscode.ExtensionContext): void {
  let pending = false;
  const tick = () => {
    if (pending) return;
    pending = true;
    void refreshOnlineEntitlementIfDue(context).catch(() => {
      // Cache expiry remains independently enforced; never log licence/provider payloads.
    }).finally(() => { pending = false; });
  };
  const startup = setTimeout(tick, 250);
  const interval = setInterval(tick, 60_000);
  context.subscriptions.push({ dispose: () => { clearTimeout(startup); clearInterval(interval); } });
}
export async function refreshOnlineEntitlementIfDue(context: vscode.ExtensionContext, now?: Date): Promise<void> {
  await runCommercialOperation(async () => {
    const current = now ?? new Date();
    const entitlement = resolveEntitlement(current);
    if (entitlement.source !== "online") return;
    if (entitlement.status !== "expired" && entitlement.refreshDueAt !== undefined && Date.parse(entitlement.refreshDueAt) > current.getTime()) return;
    const licenseKey = await readOnlineLicenseKey(context.secrets);
    const client = await createOnlineLicenseClient(entitlement.provider);
    if (!licenseKey || !client || (entitlement.provider === "polar" && !entitlement.providerInstanceId)) {
      await clearEntitlementCache();
      await refreshCommercialCapabilityContexts();
      return;
    }
    // Migrate registrations created before recovery metadata was introduced.
    // Failure to save recovery metadata must not prevent explicit invalidation.
    const registration = polarRegistrationFromEntitlement(entitlement);
    if (registration) {
      try { await storePolarRegistration(context.secrets, licenseKey, registration); } catch { /* Recovery is optional; entitlement verification is mandatory. */ }
    }
    await refreshOnlinePro({
      licenseKey, instanceId: entitlement.providerInstanceId, client,
      expectedProviderLicenseId: entitlement.providerLicenseId,
      expectedProviderBenefitId: entitlement.providerBenefitId,
      persistCache: persistEntitlementCache, clearCache: clearEntitlementCache, now: current
    });
    await refreshCommercialCapabilityContexts();
  });
}
