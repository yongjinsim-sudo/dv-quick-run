// Serialize licence mutations within this extension host. A delayed refresh must
// not restore an entitlement after deactivation or replace an imported offline licence.
let tail: Promise<unknown> = Promise.resolve();
export function runCommercialOperation<T>(operation: () => Promise<T>): Promise<T> {
  const next = tail.then(operation, operation);
  tail = next.then(() => undefined, () => undefined);
  return next;
}
