"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const commandContext_js_1 = require("./commands/context/commandContext.js");
const virtualJsonDoc_js_1 = require("./utils/virtualJsonDoc.js");
const environmentContext_js_1 = require("./services/environmentContext.js");
const logger_js_1 = require("./utils/logger.js");
const environmentStatusBar_js_1 = require("./webview/environmentStatusBar.js");
const metadataRuntime_js_1 = require("./runtime/metadataRuntime.js");
const commandSurface_js_1 = require("./runtime/commandSurface.js");
const environmentLifecycle_js_1 = require("./runtime/environmentLifecycle.js");
const editorIntelligence_js_1 = require("./runtime/editorIntelligence.js");
const internalSupportCommands_js_1 = require("./runtime/internalSupportCommands.js");
const selectionContext_js_1 = require("./runtime/selectionContext.js");
const configMigration_js_1 = require("./runtime/configMigration.js");
const quickStartLifecycle_js_1 = require("./runtime/quickStartLifecycle.js");
const capabilityResolver_js_1 = require("./product/capabilities/capabilityResolver.js");
const entitlementResolver_js_1 = require("./product/capabilities/entitlementResolver.js");
const importOfflineLicenseCommand_js_1 = require("./commands/commercial/importOfflineLicenseCommand.js");
const onlineProLicenseCommands_js_1 = require("./commands/commercial/onlineProLicenseCommands.js");
const onlineEntitlementRefresh_js_1 = require("./product/capabilities/onlineActivation/onlineEntitlementRefresh.js");
const proWelcomeLifecycle_js_1 = require("./runtime/proWelcomeLifecycle.js");
const localMcpLifecycle_js_1 = require("./runtime/localMcpLifecycle.js");
async function activate(context) {
    void vscode.commands.executeCommand("setContext", "dvQuickRun.devMode", context.extensionMode === vscode.ExtensionMode.Development);
    (0, virtualJsonDoc_js_1.registerVirtualJsonProvider)(context);
    (0, entitlementResolver_js_1.initializeEntitlementRuntime)(context);
    const envContext = new environmentContext_js_1.EnvironmentContext(context);
    const ctx = (0, commandContext_js_1.createCommandContext)(context, envContext);
    await (0, configMigration_js_1.ensureDvQuickRunSettingsExist)(ctx.output);
    await envContext.initialize();
    (0, logger_js_1.logInfo)(ctx.output, `DV Quick Run: Active environment: ${envContext.getEnvironmentName()}`);
    const environmentStatusBar = new environmentStatusBar_js_1.EnvironmentStatusBar(envContext);
    environmentStatusBar.show();
    context.subscriptions.push(environmentStatusBar);
    (0, metadataRuntime_js_1.initializeMetadataRuntime)(ctx);
    (0, commandSurface_js_1.registerCommandSurface)(context, ctx);
    (0, environmentLifecycle_js_1.registerEnvironmentLifecycle)(context, ctx, envContext, environmentStatusBar);
    (0, localMcpLifecycle_js_1.registerLocalMcpLifecycle)(context, envContext);
    (0, internalSupportCommands_js_1.registerEditorSupportCommands)(context);
    if (context.extensionMode === vscode.ExtensionMode.Development) {
        (0, internalSupportCommands_js_1.registerDevSupportCommands)(context);
    }
    (0, importOfflineLicenseCommand_js_1.registerImportOfflineLicenseCommand)(context);
    (0, onlineProLicenseCommands_js_1.registerOnlineProLicenseCommands)(context);
    (0, onlineEntitlementRefresh_js_1.scheduleOnlineEntitlementRefresh)(context);
    (0, proWelcomeLifecycle_js_1.registerShowWelcomeCommand)(context);
    (0, editorIntelligence_js_1.registerEditorIntelligence)(context, ctx);
    (0, selectionContext_js_1.registerSelectionContext)(context, ctx);
    await vscode.commands.executeCommand("setContext", "dvQuickRun.crossEnvironmentDiffAvailable", (0, capabilityResolver_js_1.canRunCrossEnvironmentDiff)());
    await vscode.commands.executeCommand("setContext", "dvQuickRun.crossEnvironmentDiffTeaserAvailable", (0, capabilityResolver_js_1.shouldShowComparisonTeaser)());
    await (0, quickStartLifecycle_js_1.maybeOpenQuickStartOnFirstRun)(ctx);
    await (0, proWelcomeLifecycle_js_1.maybeShowV0130Welcome)(context);
}
function deactivate() { }
//# sourceMappingURL=extension.js.map