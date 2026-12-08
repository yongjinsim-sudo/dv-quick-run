import * as vscode from "vscode";
import { createOnlineLicenseClient, providerForNewLicense } from "../../product/capabilities/onlineActivation/onlineLicenseClientFactory.js";
import { runCommercialOperation } from "../../product/capabilities/onlineActivation/commercialOperationLock.js";
import { createLicenseStatusPresentation, type LicenseStatusRow } from "./licenseStatusPresentation.js";
import { readOnlineLicenseKey, storeOnlineLicenseKey, readPolarRegistration, storePolarRegistration, polarRegistrationFromEntitlement } from "../../product/capabilities/onlineActivation/onlineEntitlementSecrets.js";

const polarCustomerPortal = "https://polar.sh/dv-forgelab/portal";
async function openPolarPortal(): Promise<void> {
  await vscode.env.openExternal(vscode.Uri.parse(polarCustomerPortal));
}

async function refreshCommercialCapabilityContexts(): Promise<void> {
  const { canRunCrossEnvironmentDiff, shouldShowComparisonTeaser } = await import("../../product/capabilities/capabilityResolver.js");

  await vscode.commands.executeCommand("setContext", "dvQuickRun.crossEnvironmentDiffAvailable", canRunCrossEnvironmentDiff());
  await vscode.commands.executeCommand("setContext", "dvQuickRun.crossEnvironmentDiffTeaserAvailable", shouldShowComparisonTeaser());
}

async function activateProLicenseCommand(context: vscode.ExtensionContext): Promise<void> {
  const licenseKey = await vscode.window.showInputBox({
    title: "Activate DVQR Pro",
    prompt: "Enter your DVQR Pro activation key.",
    ignoreFocusOut: true,
    password: true,
    validateInput: (value) => value.trim().length === 0 ? "DVQR Pro activation key is required." : undefined
  });

  if (licenseKey === undefined) {
    return;
  }

  const defaultInstanceName = "VS Code device";
  const instanceName = await vscode.window.showInputBox({
    title: "Activate DVQR Pro",
    prompt: "Enter a device label to share with the licensing provider.",
    value: defaultInstanceName,
    ignoreFocusOut: true,
    validateInput: (value) => value.trim().length === 0 || value.trim().length > 128 ? "Use a device label of 1–128 characters." : undefined
  });

  if (instanceName === undefined) {
    return;
  }

  const outcome = await runCommercialOperation(async (): Promise<{ message: string; success: boolean; portal?: boolean }> => {
    const { persistEntitlementCache, resolveEntitlement, clearEntitlementCache } = await import("../../product/capabilities/entitlementResolver.js");
    const existing = resolveEntitlement();
    const provider = providerForNewLicense(licenseKey);
    const priorKey = await readOnlineLicenseKey(context.secrets);
    const sameKey = priorKey?.trim() === licenseKey.trim();
    if (existing.source === "online" && existing.providerInstanceId && !(provider === "polar" && sameKey && existing.provider === "polar")) {
      return { success: false, message: "An online device activation already exists. Deactivate it before activating another licence." };
    }
    const registration = provider === "polar"
      ? (sameKey ? polarRegistrationFromEntitlement(existing) : undefined) ?? await readPolarRegistration(context.secrets, licenseKey)
      : undefined;
    const client = await createOnlineLicenseClient(provider);
    if (!client) {
      return { success: false, message: "Unrecognized DVQR licence key format. Check the key in your customer portal." };
    }
    const { activateOnlinePro } = await import("../../product/capabilities/onlineActivation/onlineProActivationService.js");
    if (registration && sameKey && existing.source === "online" && existing.provider === "polar") {
      try { await storePolarRegistration(context.secrets, licenseKey, registration); } catch { /* Fail closed even if recovery storage is unavailable. */ }
    }
    const result = await vscode.window.withProgress({
      location: vscode.ProgressLocation.Notification,
      title: "Activating DVQR Pro...",
      cancellable: false
    }, async () => activateOnlinePro({
      licenseKey,
      instanceName,
      registration,
      client,
      persistCache: async (cache) => {
        const verifiedRegistration = polarRegistrationFromEntitlement(cache);
        if (verifiedRegistration) await storePolarRegistration(context.secrets, licenseKey, verifiedRegistration);
        await storeOnlineLicenseKey(context.secrets, licenseKey.trim());
        await persistEntitlementCache(cache);
      }
    }));

    if (!result.activated && result.activation.status !== "unavailable" &&
        sameKey && existing.source === "online" && existing.provider === "polar") {
      await clearEntitlementCache();
    }
    await refreshCommercialCapabilityContexts();

    if (!result.activated) return { success: false, message: result.activation.message, portal: provider === "polar" };
    return { success: true, message: result.cache?.supporterTags?.includes("Pathfinder") === true
        ? "DVQR Pro activated. DVQR Pathfinder • Early Supporter recognition is now active locally."
        : "DVQR Pro activated. Pro capabilities are now available locally." };
  });
  // Interactive notifications are deliberately outside the commercial mutation queue.
  if (outcome.success) {
    await vscode.window.showInformationMessage(outcome.message);
  } else {
    const action = outcome.portal
      ? await vscode.window.showWarningMessage(outcome.message, "Open Customer Portal")
      : await vscode.window.showWarningMessage(outcome.message);
    if (action === "Open Customer Portal") await openPolarPortal();
  }
}

async function showLicenseStatusCommand(): Promise<void> {
  const { resolveEntitlement } = await import("../../product/capabilities/entitlementResolver.js");
  const { resolveCapabilityManifest } = await import("../../product/capabilities/capabilityResolver.js");
  // Re-resolve on return from the capabilities view; this is a read-only projection.
  while (true) {
    const entitlement = resolveEntitlement();
    const presentation = createLicenseStatusPresentation(entitlement, resolveCapabilityManifest(entitlement));
    const selected = await vscode.window.showQuickPick<LicenseStatusRow>(presentation.rows, {
      title: "DV Quick Run — Licence Status",
      placeHolder: "Local time · Select an account action or view capabilities",
      ignoreFocusOut: true,
      matchOnDescription: true
    });
    if (selected?.action === "portal") {
      await openPolarPortal();
      return;
    }
    if (selected?.action !== "capabilities") return;
    const back = { label: "$(arrow-left) Back to licence status" };
    const capability = await vscode.window.showQuickPick([back, ...presentation.capabilities], {
      title: "DV Quick Run — Enabled Capabilities",
      placeHolder: "Registered entitlement capabilities (read-only)",
      ignoreFocusOut: true,
      matchOnDetail: true
    });
    if (capability !== back && capability?.label !== back.label) return;
  }
}

async function deactivateProLicenseCommand(context: vscode.ExtensionContext): Promise<void> {
  const { resolveEntitlement, clearEntitlementCache } = await import("../../product/capabilities/entitlementResolver.js");
  const { clearOnlineLicenseKey } = await import("../../product/capabilities/onlineActivation/onlineEntitlementSecrets.js");
  const initial = resolveEntitlement();
  // Ignore routine refresh timestamps, but never clear a different licence installed
  // while a confirmation dialog was open.
  const identity = (value: ReturnType<typeof resolveEntitlement>) => JSON.stringify([
    value.source, value.provider, value.providerLicenseId, value.providerInstanceId,
    value.source === "online" ? undefined : value.cachedAt
  ]);
  const initialIdentity = identity(initial);
  const matches = () => identity(resolveEntitlement()) === initialIdentity;
  const changed = "DVQR licence state changed while the confirmation was open. Run the command again.";
  const clearLocal = async () => {
    await clearEntitlementCache();
    await clearOnlineLicenseKey(context.secrets);
    await refreshCommercialCapabilityContexts();
  };
  const online = initial.source === "online";
  const choice = online ? "Deactivate" : "Clear Local Cache";
  const confirm = await vscode.window.showWarningMessage(
    online ? "Deactivate DVQR Pro on this machine?" : "No Online Pro activation is currently active. Clear the local entitlement cache anyway?",
    { modal: true }, choice
  );
  if (confirm !== choice) return;

  const outcome = await runCommercialOperation(async (): Promise<{ message: string; retryClear?: boolean; warning?: boolean }> => {
    if (!matches()) return { message: changed, warning: true };
    const entitlement = resolveEntitlement();
    const licenseKey = online ? await readOnlineLicenseKey(context.secrets) : undefined;
    if (!online || !licenseKey || !entitlement.providerInstanceId) {
      await clearLocal();
      return { message: "DVQR local entitlement cache cleared. DVQR has continued in Free mode." };
    }
    const client = await createOnlineLicenseClient(entitlement.provider);
    const result = await vscode.window.withProgress({
      location: vscode.ProgressLocation.Notification,
      title: "Deactivating DVQR Pro...",
      cancellable: false
    }, async () => client ? client.deactivateLicense(licenseKey, entitlement.providerInstanceId!) : { deactivated: false, message: "Unknown licensing provider. Clear the local activation or contact support." });
    if (!result.deactivated) return { message: result.message, retryClear: true };
    await clearLocal();
    return { message: result.message };
  });

  if (outcome.retryClear) {
    const confirmClear = await vscode.window.showWarningMessage(
      outcome.message + " Clear the local entitlement cache anyway?", { modal: true }, "Clear Local Cache"
    );
    if (confirmClear !== "Clear Local Cache") return;
    const cleared = await runCommercialOperation(async () => {
      if (!matches()) return false;
      await clearLocal();
      return true;
    });
    if (!cleared) {
      await vscode.window.showWarningMessage(changed);
      return;
    }
    await vscode.window.showInformationMessage("DVQR local entitlement cache cleared. DVQR has continued in Free mode.");
    return;
  }
  if (outcome.warning) await vscode.window.showWarningMessage(outcome.message);
  else await vscode.window.showInformationMessage(outcome.message);
}

export function registerOnlineProLicenseCommands(context: vscode.ExtensionContext): void {
  context.subscriptions.push(vscode.commands.registerCommand("dvQuickRun.activateProLicense", async () => {
    await activateProLicenseCommand(context);
  }));
  context.subscriptions.push(vscode.commands.registerCommand("dvQuickRun.licenseStatus", showLicenseStatusCommand));
  context.subscriptions.push(vscode.commands.registerCommand("dvQuickRun.deactivateProLicense", async () => {
    await deactivateProLicenseCommand(context);
  }));
}
