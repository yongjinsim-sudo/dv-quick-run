# v1.0.2 Polar transition — development qualification

Scope: provider-neutral online licensing, public Polar client, bounded online cache and lifecycle tests. No Dataverse execution, investigation, MCP, Free/Pro capability or offline signature semantics change.

Production Polar organization and benefit IDs are public configuration only. No merchant access token, webhook, billing database or operational content is required by the distributed extension. Hosted checkout remains separate and the live website is deliberately not switched yet.

Polar's current 2026-10 public license response provides license expiry (which may be null) but not a subscription/trial deadline; the 2027-01 schema is not the current production contract. For a provider-verified Polar key, refresh is due after five minutes, with a maximum fifteen-minute local verification lease. A temporary outage may preserve only the remaining lease; explicit denial removes cached Pro immediately. Provider-reported expiry takes precedence. This does not claim exact trial expiration when the provider omits it. Verify actual benefit revocation timing and decide whether tighter lease or verified subscription deadline is required before release.

Manual qualification: npm ci; npm run compile; npm test; use Extension Development Host; activate a genuine card-free trial; confirm key, benefit, expiry and device response shapes; exercise fourth device, deactivate, trial cancellation/expiry, missing/wrong key, rotated key, service outage and reconnect; verify Free/Pro/MCP parity and offline import; package VSIX and dogfood. Use a sandbox organization for destructive billing tests where possible. Do not enter test cards on production. Do not expose real checkout links on the website until the extension is qualified.

Lemon Squeezy remains transitional for legacy UUID keys and existing activations. No cross-provider retry. New Polar prefixes select the transport only; the trusted provider response must match organization and benefit identity.

This is a development change, not a qualified production release. Version remains at the baseline until release qualification.

## Running MCP entitlement continuity

The v1.0.1 MCP child process captured a static Pro flag at startup. For extension-owned MCP processes only, the extension now publishes a transient, bounded local lease in a private temporary directory outside the workspace. It contains only the boolean plan projection and validity deadline; no operational content or credentials. The dispatcher rechecks the getter at each invocation. A missing, malformed or expired lease denies Pro; Free remains available. Refresh after entitlement mutation is immediate, and a 15-second heartbeat maintains a maximum 45-second process lease, capped at the canonical entitlement expiry/grace deadline. Direct CLI/development environment configuration remains backward-compatible; it is not a production licensing mechanism. The same-user local machine tampering model remains unchanged. Test activation/deactivation and expiry against an already-running MCP session before production release.

Commercial navigation now points to the first-party pricing page. The live website is unchanged and still uses Lemon Squeezy until coordinated cutover. Test using the private Polar checkout link, not the live pricing page.
