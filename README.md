# SLAGuard

**A GenLayer Studio testnet console for SLA disputes and service credits.** Bradbury validator activity is shown separately. The app does not pay out tokens, monitor server uptime or locate validators.

Web3 and cloud SLA agreements are written in natural language, while outage proof lives across heterogeneous public status pages and post-mortems (`githubstatus.com`, `cloudflarestatus.com`, RPC status portals). `SLAGuard` lets providers and clients bind natural-language SLA policies to whitelisted status domains, adjudicate incident claims via independent multi-validator web + LLM consensus, handle appeals with supplementary post-mortems, and settle deterministic SLA credit tiers on-chain.

---

## Run locally

Use Python 3.12 and a current Node.js installation with npm. The release was checked with Node 26.13.1 and npm 11.20.0.

```bash
cd frontend
npm ci
npm run dev
```

Open [the local dashboard](http://127.0.0.1:5173/). No wallet is needed to read either network. The **Activity** bar opens the last 100 observed changes and read times. **Test run** opens the [completed read-only lifecycle](http://127.0.0.1:5173/?review=lifecycle). Its 2,500 credits are separate from the active ledger. See [verification results and limits](frontend/AUDIT.md).

Run `npm run build` and `npm run preview -- --host 127.0.0.1` to test the bundle. For hosting, configure a same-origin POST reverse proxy from `/api/bradbury` to `https://rpc.bradbury.genlayer.com/`. Vite dev and preview provide this route locally. A plain static file host lacks this route. Dev also proxies `/api/genlayer` to `https://studio.genlayer.com/api`. The browser build reads Studio directly.

Use test-only accounts. The browser burner key is stored in localStorage and remains there after disconnect. Never reuse it for assets of value. Evidence and notes sent to Studio are public. Use the incident permalink and exact UTC window. A rotating status page may be insufficient to match an appeal.

## Active Studio deployment · 2026-12-13

- [App](http://127.0.0.1:5173/) · [Studio contract 0x44854147CfD941f0973c2CD6009A1Bc122eDb549](https://studio.genlayer.com/contracts?import-contract=0x44854147CfD941f0973c2CD6009A1Bc122eDb549)
- Studio 61999 · deployment `0x0ac49f322910431ca75ed4cdeda8066044bb847635738d760bbb787035f5df78`
- Source SHA-256 `b5cbf78ea50cc3c7ceacbf9103bc3407babaee8508cde0f0b3e08e43c22c0adf`
- Verification agreement #1 `0x34bb42c7a2ff96a42604794ab83403d23781faf6cda8079b068f16f09e29b4b5`
- Verification claim #1 `0x5d0846c79761badc68da86c358b22fc5633859b1d2f7b69df716abf0bd44f2c4`
- The [previous contract](http://127.0.0.1:5173/?review=previous), [earlier test](http://127.0.0.1:5173/?review=studio) and [current test run](http://127.0.0.1:5173/?review=lifecycle) are separate read-only archives in the app.
- Start with `npm run dev` in frontend. Connect a Studio test account, choose Agreements → Register SLA, enter the provider's EVM address, domain, budget and terms. After confirmation choose File Claim and supply a matching URL and UTC window. Only send public information. The ledger records service credits. No monetary settlement occurs.
- Appeals now require matching incident and time period. This is a model judgement. The Bradbury visualization is independent of Studio consensus.
- From frontend run `node scripts/check-snapshots.mjs` for read-only verification. Deployment credentials are separate from browser accounts. Windows DPAPI protects the release owner key under `%LOCALAPPDATA%/SLAGuard/Studio`. Do not publish or overwrite it.

## Previous deployment (read-only archive)

- **Network:** GenLayer Studio (`studionet`, chain `61999`)
- **Runner Pin:** `# v0.4.0` · `py-genlayer:kzybg95x1gn21dw72m7hyg0maaap04n4nx55j9yt6fkdqxtz6bz0`
- **Contract Address:** `0x37ac7347814C245318AbC6806ab30Cd6D7aab28D`
- **Studio Explorer:** https://studio.genlayer.com/contracts?import-contract=0x37ac7347814C245318AbC6806ab30Cd6D7aab28D
- **Deploy Transaction:** `0xfec407881b587dfd713a1a64fc82c0141a6e0699fe481911210463f566f9469c`
- **Live Agreement #1 Transaction:** `0x79e255fe598f7bd42efb376182cb6121c10a81817ba7e1da421285e8de81ba8d`
- **Live Consensus Claim #1 Transaction:** `0xd85649fde2ffe04de76fd233b0258ccb48b9caf28750457f452aa4d0d304fff7` (`ACCEPTED` — `NO_BREACH` / `NONE` against `https://www.githubstatus.com/`)

---

## Architecture & Equivalence Principle

1. **Strict Domain Whitelisting:** Each SLA agreement pins an `allowed_domain` (e.g., `githubstatus.com`). `submit_claim` and `appeal_claim` reject any URL whose hostname is outside that domain, blocking spoofed status pages and lookalike hosts.
2. **Independent Comparative Validation (`gl.vm.run_nondet`):** Both the leader and every validator independently fetch the whitelisted status/incident URL via `gl.nondet.web.render(url, mode="text")`, evaluate the untrusted web text against the natural-language SLA policy, and produce normalized `{verdict, severity, rationale}` JSON. `validator_fn` requires **exact agreement** on both `verdict` and `severity`.
3. **Canonical Error Classification:** Uses `[EXPECTED]`, `[EXTERNAL]`, `[TRANSIENT]`, and `[LLM_ERROR]` prefixes so deterministic/4xx failures require exact match, transient 5xx/network failures agree if both transient, and malformed LLM outputs always disagree to force validator rotation.
4. **Deterministic Payout Tiers:** LLMs never invent arbitrary payout percentages. The contract deterministically maps consensus `(verdict, severity)` to basis points:
   - `BREACH_CONFIRMED` + `MINOR` → `1,000 bps` (10% of `credit_budget`)
   - `BREACH_CONFIRMED` + `MAJOR` → `2,500 bps` (25% of `credit_budget`)
   - `BREACH_CONFIRMED` + `CRITICAL` → `5,000 bps` (50% of `credit_budget`)
   - `MAINTENANCE_EXEMPT` / `NO_BREACH` / `INSUFFICIENT_EVIDENCE` → `0 bps`
5. **Single-Appeal Re-adjudication:** Either party can appeal a claim once with a supplementary whitelisted post-mortem URL (`appeal_claim`). Credits and provider reliability metrics (`reliability_bps`) automatically reconcile on-chain.

---

## Repository Layout

- `contracts/slaguard.py` — GenVM v0.4.0 Intelligent Contract (`SLAGuard`)
- `tests/test_slaguard.py` — Unit tests covering domain whitelisting, JSON resilience, error classification, payout capping, and full claim + appeal reconciliation
- `frontend/` — React, TypeScript, Vite, genlayer-js and viem

---

## Running Tests

```bash
python -m unittest discover -s tests -v
cd frontend
node scripts/test-activity.mjs
# The next commands read live networks with npm run dev on port 5173.
node scripts/check-snapshots.mjs
node scripts/check-snapshots.mjs --lifecycle
```

The optional `node scripts/studio-lifecycle.mjs --deploy-test-copy` creates a new public test contract and submits transactions with an ephemeral account and test GEN. It is separate from the checks above. Do not run deployment scripts for ordinary read-only verification.

## Dry-Run Schema Verification Against Studio

```bash
node -e "const fs=require('fs');const code=fs.readFileSync('contracts/slaguard.py');fetch('https://studio.genlayer.com/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'gen_getContractSchemaForCode',params:['0x'+code.toString('hex')]})}).then(r=>r.json()).then(console.log)"
```
