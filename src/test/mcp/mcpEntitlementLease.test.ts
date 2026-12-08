import * as assert from "node:assert";
import * as fs from "node:fs";
import { McpEntitlementLeasePublisher, readMcpEntitlementLease, mcpEntitlementLeaseMilliseconds } from "../../mcp/mcpEntitlementLease.js";
import { createManagedMcpLaunchEnvironment } from "../../mcp/mcpManagedLaunchEnvironment.js";
import { loadDvqrMcpRuntimeConfiguration } from "../../mcp/mcpRuntimeConfiguration.js";
import { DvqrMcpLiveCapabilityPolicy } from "../../mcp/mcpLiveCapabilityPolicy.js";
import { DVQR_LIVE_MCP_TOOLS } from "../../mcp/mcpLiveToolCatalogue.js";

suite("Managed MCP entitlement lease", () => {
  test("initial managed launch environment is complete and keeps legacy Pro disabled", () => {
    const publisher = new McpEntitlementLeasePublisher();
    try {
      publisher.publish(true);
      const env = createManagedMcpLaunchEnvironment(publisher.file);
      assert.deepStrictEqual(env, {
        DVQR_MCP_PRO_ENABLED: "false",
        DVQR_MCP_ENTITLEMENT_MANAGED: "true",
        DVQR_MCP_ENTITLEMENT_LEASE_PATH: publisher.file
      });
      const config = loadDvqrMcpRuntimeConfiguration(env);
      assert.strictEqual(config.proEnabled, true);
      publisher.publish(false);
      assert.strictEqual(config.proEnabled, false);
      publisher.publish(true);
      assert.strictEqual(config.proEnabled, true);
    } finally { publisher.dispose(); }
  });
  test("initial launch remains managed and fails closed without lease storage", () => {
    const env = createManagedMcpLaunchEnvironment(undefined);
    assert.strictEqual(env.DVQR_MCP_ENTITLEMENT_MANAGED, "true");
    assert.strictEqual(env.DVQR_MCP_ENTITLEMENT_LEASE_PATH, "");
    assert.strictEqual(loadDvqrMcpRuntimeConfiguration(env).proEnabled, false);
  });
  test("running capability policy observes deactivation without a process restart", () => {
    const publisher = new McpEntitlementLeasePublisher();
    try {
      const config = loadDvqrMcpRuntimeConfiguration({
        DVQR_MCP_ENTITLEMENT_MANAGED: "true",
        DVQR_MCP_ENTITLEMENT_LEASE_PATH: publisher.file,
        DVQR_MCP_PRO_ENABLED: "true"
      });
      const policy = new DvqrMcpLiveCapabilityPolicy(() => config.proEnabled);
      const pro = DVQR_LIVE_MCP_TOOLS.find(t => t.tier === "pro")!;
      const free = DVQR_LIVE_MCP_TOOLS.find(t => t.tier === "free")!;
      assert.strictEqual(policy.decide(pro).allowed,false);
      publisher.publish(true);
      assert.strictEqual(policy.decide(pro).allowed,true);
      publisher.publish(false);
      assert.strictEqual(policy.decide(pro).allowed,false);
      assert.strictEqual(policy.decide(free).allowed,true);
      publisher.publish(true);
      assert.strictEqual(policy.decide(pro).allowed,true);
      publisher.dispose();
      assert.strictEqual(policy.decide(pro).allowed,false);
    } finally { publisher.dispose(); }
  });
  test("lease cannot outlive the canonical entitlement or the heartbeat bound", () => {
    const publisher = new McpEntitlementLeasePublisher();
    const now = Date.now();
    try {
      publisher.publish(true,now+1000,now);
      assert.strictEqual(readMcpEntitlementLease(publisher.file,now+999),true);
      assert.strictEqual(readMcpEntitlementLease(publisher.file,now+1000),false);
      publisher.publish(true,undefined,now);
      assert.strictEqual(readMcpEntitlementLease(publisher.file,now+mcpEntitlementLeaseMilliseconds),false);
      fs.writeFileSync(publisher.file,"corrupted");
      assert.strictEqual(readMcpEntitlementLease(publisher.file,now),false);
    } finally { publisher.dispose(); }
  });
  test("managed process never falls back to the legacy flag when lease is missing", () => {
    const config=loadDvqrMcpRuntimeConfiguration({DVQR_MCP_ENTITLEMENT_MANAGED:"true",DVQR_MCP_PRO_ENABLED:"true"});
    assert.strictEqual(config.proEnabled,false);
    assert.strictEqual(loadDvqrMcpRuntimeConfiguration({DVQR_MCP_PRO_ENABLED:"true"}).proEnabled,true);
  });
});
