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

## Live dogfood refinement — 7 December 2026

Observed: production card-free Pathfinder trial issued a key; activation, restart persistence, periodic validation, explicit deactivation/reactivation, remote disable and local fallback to Free, re-enable/reactivation, three-slot limit and customer portal replacement succeeded. A remotely disabled key left its original device slot allocated. Existing signed offline entitlement and re-import worked. Developer reported 1545 passing tests on the previous commit.

Recovery: store the prior Polar registration in VS Code SecretStorage separately from the entitlement cache, bound to a hash of the supplied key. On explicit activation, validate the existing registration first. Only a provider missing-registration rejection plus a successful identity-matched key preflight allows replacement. Never grant from the recovery record, never allocate on inactive, expired, ambiguous or unavailable responses. Normal explicit deactivation/local clear removes recovery metadata. An existing beta orphan created before this change cannot be inferred or cleaned automatically; use the customer portal.

UX: confirmed device-limit responses receive a specific message and Polar portal action. Licence Status uses a native Quick Pick with individual fields and a portal action rather than a long notification. No changes to signed offline licence format, public key, import service or cache schema. No new dependencies.

Qualification still required: compile and full regression suite after this commit; repeat remote disable/restore with the same registration and verify count does not increase; portal deletion then replacement; actual device-limit error; running MCP entitlement changes, online outage/recovery, actual trial expiry, offline restart and disconnected MCP/Pro operation. Do not switch the website or publish until these checks are resolved.

### Commercial UI lock scope

Live dogfood reported activation command unresponsive while the licence status picker still showed a valid offline entitlement. Source inspection identified that commercial commands held the mutation queue across input dialogs, confirmation dialogs and notifications. The queue now covers state and provider mutations only. Confirmation identity is checked again inside the queue to prevent stale confirmations clearing a different licence. Background refresh remains serialized with actual mutations. Added queue regression tests; live command responsiveness must be rechecked. Offline signing and verification are unchanged.

### Live MCP launch handoff — 8 December 2026

Observed: extension showed valid Pro; MCP capability payload returned proEnabled=false and a read-only Pro tool was rejected. Live temporary lease was true and within its 45-second bound; compiled reader returned true when supplied the path directly. A temporary startup diagnostic in the actual development MCP process showed all three entitlement environment variables missing. Root cause of the host omitting late-resolution variables is not yet established. Initial server definition now includes the same managed environment projection as late resolution, with a published lease before discovery. Legacy flag remains false. Added projection/reader regression coverage. Full extension host restart and live Pro -> Free -> Pro verification remain required. Do not commit the temporary local diagnostic.

## Qualification update — 8 December 2026

Live developer evidence: activation UI responsiveness restored; remote disable/restore and explicit reactivation reused the exact original Polar registration with one occupied slot. Customer portal opened the correct DV ForgeLab sign-in page. Online outage retained Pro/stale before the lease deadline, fell back to Free/expired after it, and recovered automatically on reconnect without allocating a slot. The managed MCP definition fix passed: startup and live capabilities reported Pro, read-only list investigations succeeded, remote invalidation blocked the same tool, then reactivation restored the tool with the same MCP PID. Polar independently confirmed one preserved registration and 100 validations at recovery. Existing signed offline licence stayed valid beyond 15 minutes without connectivity and survived a disconnected development-host restart; local lease publication showed Pro. Copilot itself requires network access, so no actual disconnected Copilot MCP call was completed. Developer reports temporary startup diagnostic removed locally.

Final presentation pass: native compact Quick Pick, local timezone display only, portal action near top, separate registry-labelled enabled capability list using resolved manifest, accurate stale/expired labels. No licensing authority, provider client, cache, signing, MCP or capability allocation changes. Device-limit mapping already has mocked regression coverage; repeat a real fourth-device rejection to confirm actual provider response maps to the specific message and portal action. Final compile/full regression suite, live UI checks, actual trial expiry, release documentation and coordinated website/Marketplace cutover remain open.
