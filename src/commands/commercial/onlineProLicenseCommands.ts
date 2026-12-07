import * as vscode from "vscode";
import { createOnlineLicenseClient, providerForNewLicense } from "../../product/capabilities/onlineActivation/onlineLicenseClientFactory.js";
import { runCommercialOperation } from "../../product/capabilities/onlineActivation/commercialOperationLock.js";
import { formatEntitlementSupporterTag } from "../../product/capabilities/entitlementTypes.js";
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

function formatDate(value: string | null | undefined): string {
  if (value === undefined || value === null) {
    return "Not specified";
  }

  const parsed = Date.parse(value);

  return Number.isNaN(parsed) ? value : new Date(parsed).toISOString().replace("T", " ").replace(".000Z", " UTC");
}

function formatEntitlementExpiry(source: string | undefined, expiresAt: string | null | undefined): string {
  if (source === "online" && expiresAt === null) {
    return "Subscription: provider-verified (no fixed licence expiry reported)";
  }

  return `Expires: ${formatDate(expiresAt)}`;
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

  const { persistEntitlementCache, resolveEntitlement, clearEntitlementCache } = await import("../../product/capabilities/entitlementResolver.js");
  const existing = resolveEntitlement();
  const provider = providerForNewLicense(licenseKey);
  const priorKey = await readOnlineLicenseKey(context.secrets);
  const sameKey = priorKey?.trim() === licenseKey.trim();
  if (existing.source === "online" && existing.providerInstanceId && !(provider === "polar" && sameKey && existing.provider === "polar")) {
    await vscode.window.showWarningMessage("An online device activation already exists. Deactivate it before activating another licence.");
    return;
  }
  const registration = provider === "polar"
    ? (sameKey ? polarRegistrationFromEntitlement(existing) : undefined) ?? await readPolarRegistration(context.secrets, licenseKey)
    : undefined;
  const client = await createOnlineLicenseClient(provider);
  if (!client) {
    await vscode.window.showWarningMessage("Unrecognized DVQR licence key format. Check the key in your customer portal.");
    return;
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

  if (!result.activated) {
    const action = provider === "polar"
      ? await vscode.window.showWarningMessage(result.activation.message, "Open Customer Portal")
      : await vscode.window.showWarningMessage(result.activation.message);
    if (action === "Open Customer Portal") await openPolarPortal();
    return;
  }

  await vscode.window.showInformationMessage(
    result.cache?.supporterTags?.includes("Pathfinder") === true
      ? "DVQR Pro activated. DVQR Pathfinder • Early Supporter recognition is now active locally."
      : "DVQR Pro activated. Pro capabilities are now available locally."
  );
}

async function showLicenseStatusCommand(): Promise<void> {
  const { resolveEntitlement } = await import("../../product/capabilities/entitlementResolver.js");
  const entitlement = resolveEntitlement();
  const enabledCapabilities = entitlement.manifest?.grants
    .filter((grant) => grant.enabled)
    .map((grant) => grant.capabilityId)
    .join(", ") || "Free/default capabilities";
  const lines = [
    `DVQR License Status: ${entitlement.plan.toUpperCase()}`,
    `State: ${entitlement.status ?? "valid"}`,
    `Source: ${entitlement.source ?? "configuration"}`,
    ...(entitlement.provider ? [`Provider: ${entitlement.provider}`] : []),
    entitlement.plan === "pro" ? formatEntitlementExpiry(entitlement.source, entitlement.expiresAt) : "Pro entitlement not active"
  ];

  if (entitlement.lastVerifiedAt !== undefined) {
    lines.push(`Last verified: ${formatDate(entitlement.lastVerifiedAt)}`);
  }
  if (entitlement.refreshDueAt !== undefined) {
    lines.push(`Refresh due: ${formatDate(entitlement.refreshDueAt)}`);
  }
  if (entitlement.graceExpiresAt !== undefined) {
    lines.push(`Grace until: ${formatDate(entitlement.graceExpiresAt)}`);
  }
  if (entitlement.supporterTags !== undefined && entitlement.supporterTags.length > 0) {
    lines.push(`Supporter: ${entitlement.supporterTags.map(formatEntitlementSupporterTag).join(", ")}`);
  }

  lines.push(`Capabilities: ${enabledCapabilities}`);

  // A structured native Quick Pick avoids a large notification and does not require a new webview.
  const items: vscode.QuickPickItem[] = lines.map(line => {
    const split = line.indexOf(": ");
    return split < 0 ? { label: line } : { label: line.slice(0, split), detail: line.slice(split + 2) };
  });
  if (entitlement.provider === "polar" || entitlement.plan === "free") {
    items.push({ label: "Open Polar Customer Portal", description: "Manage subscription and device activations" });
  }
  const selected = await vscode.window.showQuickPick(items, { title: "DV Quick Run — Licence Status", placeHolder: "Licence details and account actions", ignoreFocusOut: true, matchOnDetail: true });
  if (selected?.label === "Open Polar Customer Portal") await openPolarPortal();
}

async function deactivateProLicenseCommand(context: vscode.ExtensionContext): Promise<void> {
  const { resolveEntitlement, clearEntitlementCache } = await import("../../product/capabilities/entitlementResolver.js");
  const entitlement = resolveEntitlement();

  if (entitlement.source !== "online") {
    const clearLocal = await vscode.window.showWarningMessage(
      "No Online Pro activation is currently active. Clear the local entitlement cache anyway?",
      { modal: true },
      "Clear Local Cache"
    );

    if (clearLocal === "Clear Local Cache") {
      const { clearOnlineLicenseKey } = await import("../../product/capabilities/onlineActivation/onlineEntitlementSecrets.js");
      await clearEntitlementCache();
      await clearOnlineLicenseKey(context.secrets);
      await refreshCommercialCapabilityContexts();
      await vscode.window.showInformationMessage("DVQR local entitlement cache cleared. DVQR has continued in Free mode.");
    }

    return;
  }

  const confirm = await vscode.window.showWarningMessage(
    "Deactivate DVQR Pro on this machine?",
    { modal: true },
    "Deactivate"
  );

  if (confirm !== "Deactivate") {
    return;
  }

  const { readOnlineLicenseKey, clearOnlineLicenseKey } = await import("../../product/capabilities/onlineActivation/onlineEntitlementSecrets.js");
  const licenseKey = await readOnlineLicenseKey(context.secrets);

  if (licenseKey === undefined || entitlement.providerInstanceId === undefined) {
    await clearEntitlementCache();
    await clearOnlineLicenseKey(context.secrets);
    await refreshCommercialCapabilityContexts();
    await vscode.window.showInformationMessage("DVQR local Online Pro entitlement cleared. DVQR has continued in Free mode.");
    return;
  }

  const client = await createOnlineLicenseClient(entitlement.provider);
  const result = await vscode.window.withProgress({
    location: vscode.ProgressLocation.Notification,
    title: "Deactivating DVQR Pro...",
    cancellable: false
  }, async () => client ? client.deactivateLicense(licenseKey, entitlement.providerInstanceId!) : { deactivated: false, message: "Unknown licensing provider. Clear the local activation or contact support." });

  if (!result.deactivated) {
    const clearLocal = await vscode.window.showWarningMessage(
      `${result.message} Clear the local entitlement cache anyway?`,
      { modal: true },
      "Clear Local Cache"
    );

    if (clearLocal !== "Clear Local Cache") {
      return;
    }
  }

  await clearEntitlementCache();
  await clearOnlineLicenseKey(context.secrets);
  await refreshCommercialCapabilityContexts();
  await vscode.window.showInformationMessage(result.deactivated ? result.message : "DVQR local entitlement cache cleared. DVQR has continued in Free mode.");
}

export function registerOnlineProLicenseCommands(context: vscode.ExtensionContext): void {
  context.subscriptions.push(vscode.commands.registerCommand("dvQuickRun.activateProLicense", async () => {
    await runCommercialOperation(() => activateProLicenseCommand(context));
  }));
  context.subscriptions.push(vscode.commands.registerCommand("dvQuickRun.licenseStatus", showLicenseStatusCommand));
  context.subscriptions.push(vscode.commands.registerCommand("dvQuickRun.deactivateProLicense", async () => {
    await runCommercialOperation(() => deactivateProLicenseCommand(context));
  }));
}
