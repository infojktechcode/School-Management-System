# Pre-Phase-7 Security & Architecture Audit

Date: 2026-11-30
Scope: `server/src`, `client/src` (full codebase scan)

## Rules adopted going forward

- **Cyber Security Auditor**: every code change is checked for SQL Injection, XSS and CSRF; secure coding takes priority over speed.
- **Senior Architect**: clean code, SOLID, modularity; refactor when a component becomes too complex.

---

## 1. SQL Injection — CLEAN (with one hardening note)

**Scan**: `$queryRaw`, `$executeRaw`, `queryRawUnsafe`, `executeRawUnsafe`, raw template literals.

| Location | Result |
| --- | --- |
| `server/src/routes/health.ts:21` | `prisma.$queryRaw\`SELECT 1\`` — static, no interpolation. SAFE. |
| All other server code | 100% Prisma model API (`findMany`, `update`, `$transaction`) — parameterized. SAFE. |

**Conclusion**: No SQL injection. Prisma's query builder uses prepared statements (bind parameters) for every model query.

**Secure implementation pattern for any future raw SQL** (Phase 7 M-Pesa reporting may need it):

```ts
// SAFE — tagged template; Prisma sends values as bind parameters.
const rows = await prisma.$queryRaw<{ id: string }[]>`
  SELECT "id" FROM "payments" WHERE "schoolId" = ${schoolId} AND "status" = ${status}
`;

// NEVER — string concatenation / interpolation.
// await prisma.$queryRawUnsafe(`SELECT * FROM payments WHERE schoolId = '${schoolId}'`);
```

Rules for Phase 7:
1. Use tagged-template `$queryRaw`/`$executeRaw` only; ban `queryRawUnsafe`/`executeRawUnsafe`.
2. Never interpolate user input into SQL; identifiers (column/table names) must come from a server-side allowlist, never the request.
3. Keep tenant scope in the WHERE clause even for raw queries (`"schoolId" = ${req.schoolId}`).

## 2. XSS — CLEAN

**Scan**: `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `eval`, `new Function`, `document.write`, `insertAdjacentHTML`.

No matches anywhere in `client/src`. React escapes all rendered values by default; toast/error messages render as text. No DOM-based sinks.

**Phase 7 rules**: keep user-supplied text (fee category names, invoice notes, payment references) rendered as JSX text only. Do not introduce HTML rendering libraries without sanitization (`DOMPurify`) and a CSP.

## 3. CSRF — LOW RISK (design note)

Auth uses `localStorage` Bearer tokens sent via `Authorization` header — not cookies — so classic CSRF does not apply. CORS is locked to `config.frontendUrl` with `credentials: true` in `server/src/app.ts:42-44` and `server/src/index.ts:13-16`.

**Phase 7 rule**: M-Pesa callback endpoints are unauthenticated by design (M-Pesa cannot send Bearer tokens). Protect them with: (a) a shared secret / IP allowlist, (b) signature verification of the payload, (c) idempotency keys on transaction refs, (d) `rawPayload` stored for audit. Do not weaken CORS or accept wildcard origins.

## 4. CRITICAL: Socket.IO tenant isolation bypass (BOLA)

**Location**: `server/src/index.ts:12-29`

`io` has **no authentication middleware** (`io.use` absent). The `join:school` handler accepts any string and calls `socket.join(\`school:${schoolId}\`)`. Any unauthenticated client can connect and join any school's room, receiving all `emitToSchool` broadcasts (announcements, notifications) for that tenant.

**Impact**: Cross-tenant data leakage via WebSocket; bypasses the entire RBAC/tenant layer used by HTTP routes.

**Secure fix** (apply before Phase 7 notifications work):

```ts
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth.token as string | undefined;
    const claims = verifyLocalAccessToken(token);     // same verifier as HTTP auth
    const user = await loadUserBySupabaseId(claims.sub);
    if (!user?.schoolId) return next(new Error('unauthorized'));
    socket.data.schoolId = user.schoolId;
    socket.data.userId = user.id;
    next();
  } catch {
    next(new Error('unauthorized'));
  }
});

socket.on('join:school', (requested: string) => {
  // SUPER_ADMIN may select; regular users are pinned to their own school.
  const schoolId = socket.data.roles.includes('SUPER_ADMIN')
    ? requested
    : socket.data.schoolId;
  if (schoolId) socket.join(`school:${schoolId}`);
});
```

## 5. React useEffect cleanup / memory leaks

### `client/src/providers/AuthProvider.tsx` — CLEAN
`useEffect` at lines 61–78 registers `auth:logout` and `storage` listeners and the returned cleanup removes both with `removeEventListener`. No leak.

### `client/src/providers/SocketProvider.tsx` — NEEDS FIX (moderate)
```ts
instance.on('connect', ...); instance.on('disconnect', ...);
return () => { instance.disconnect(); setSocket(null); };
```
Problems:
1. `connect`/`disconnect` handlers are never `off()`-removed. Socket.IO keeps them on the instance; with the default shared Manager the instance can remain referenced.
2. `setSocket(null)` inside cleanup updates state during unmount.

Fix:
```ts
const onConnect = () => { ... };
const onDisconnect = () => setIsConnected(false);
instance.on('connect', onConnect);
instance.on('disconnect', onDisconnect);
return () => {
  instance.off('connect', onConnect);
  instance.off('disconnect', onDisconnect);
  instance.disconnect();
};
```
Reset `socket`/`isConnected` where the effect starts (`if (!user)`), not in cleanup.

### `client/src/components/students/GuardianLinkDrawer.tsx:41-50` and `StudentRegistrationDrawer.tsx:107-111` — NEEDS FIX (low)
Async `api.get` calls have no cancellation: a slow response after the drawer closes can call `setLinkedGuardians`/`setIsLoadingCampuses` with stale data (or on an unmounted component). Use `AbortController` and guard in `.then`, or move to `useQuery` with `enabled: open` (React Query handles cancellation) — the cleaner architectural choice.

### Other `useEffect`s (`useSchool`, `AuthProvider.refreshProfile`)
No event listeners or timers; state effects only. Clean.

## 6. Architecture review (Senior Architect lens)

- Modules are consistently split service / controller / routes / DTOs — good modularity, follow this for Phase 7 finance.
- `AuthProvider` owns token persistence + profile + logout; acceptable size, no refactor needed.
- `SocketProvider` should extract the connection lifecycle into a `useSocketConnection` hook if notification features grow (single-responsibility).
- Duplicate `unwrap()` parsing in middleware and controllers is redundant; consider one place (prefer route middleware only) in later cleanup. Not a security issue.

## Prioritized action list before Phase 7

| Priority | Item | Status |
| --- | --- | --- |
| P0 | Authenticate Socket.IO + scope rooms to user's school | Fixed (commit `391916b`) |
| P1 | `off()` socket handlers in `SocketProvider` cleanup | Fixed (commit `391916b`) |
| P2 | Cancel/query-guard async fetches in the two drawers | Fixed (commit `391916b`) |
| P3 | Add M-Pesa callback signature/allowlist + idempotency design to Phase 7 Slice 4 spec | Planned |
