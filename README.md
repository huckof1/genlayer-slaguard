# SLAGuard

**On-chain SLA adjudication and credit ledger powered by GenLayer validator consensus (GenVM v0.4.0).**

Web3 and cloud SLA agreements are written in natural language, while outage proof lives across heterogeneous public status pages and post-mortems (`githubstatus.com`, `cloudflarestatus.com`, RPC status portals). `SLAGuard` lets providers and clients bind natural-language SLA policies to whitelisted status domains, adjudicate incident claims via independent multi-validator web + LLM consensus, handle appeals with supplementary post-mortems, and settle deterministic SLA credit tiers on-chain.

---

## Live Deployment (GenLayer Studio · GenVM v0.4.0)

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
- `frontend/index.html` — Zero-dependency incident & SLA operations console (WCAG-compliant dark NOC interface)

---

## Running Tests

```bash
python -m unittest discover -s tests -v
```

## Dry-Run Schema Verification Against Studio

```bash
node -e "const fs=require('fs');const code=fs.readFileSync('contracts/slaguard.py');fetch('https://studio.genlayer.com/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'gen_getContractSchemaForCode',params:['0x'+code.toString('hex')]})}).then(r=>r.json()).then(console.log)"
```
