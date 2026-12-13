# SLAGuard — Autonomous SLA Arbiter on GenLayer

**On-chain SLA adjudication and credit ledger powered by GenLayer validator consensus (GenVM v0.4.0 · Studio + Bradbury Testnet).**

[![Live dApp — Launch SLAGuard](slaguard-preview.png)](https://genlayer-slaguard.vercel.app/)

> **Live App:** [https://genlayer-slaguard.vercel.app/](https://genlayer-slaguard.vercel.app/)
> **Verified Breach & Appeal Test Run:** [https://genlayer-slaguard.vercel.app/?review=lifecycle](https://genlayer-slaguard.vercel.app/?review=lifecycle)
> **Full Audit Report:** [frontend/AUDIT.md](frontend/AUDIT.md)

---

## What SLAGuard Does

Web3 and cloud SLA agreements are written in natural language, while outage evidence lives across public status pages and incident post-mortems (`githubstatus.com`, `cloudflarestatus.com`, RPC status portals).

**SLAGuard** lets providers and clients bind natural-language SLA policies to strictly whitelisted status domains, adjudicate incident claims via independent multi-validator web + LLM consensus (`gl.vm.run_nondet`), handle single appeals with supplementary post-mortems, and settle deterministic SLA credit tiers on-chain — paired with a real-time operations console displaying live **Bradbury Testnet (Chain 4221)** validator telemetry and **GenLayer Studio (Chain 61999)** consensus proofs.

---

## Try It Live (Zero Setup Required)

1. Open **[https://genlayer-slaguard.vercel.app/](https://genlayer-slaguard.vercel.app/)** — immediately inspect live Bradbury validators (`47/49 active`, `18.28M GEN` staked), the 3D validator globe, and on-chain Studio contract proofs with no wallet required.
2. Open **[https://genlayer-slaguard.vercel.app/?review=lifecycle](https://genlayer-slaguard.vercel.app/?review=lifecycle)** to inspect a completed 6-transaction end-to-end lifecycle run (`BREACH_CONFIRMED / MAJOR`, `2,500 / 10,000 cr` awarded, no double-payout after appeal).
3. Click **Connect Wallet** to interact on-chain:
   - **Testnet Burner Key:** generates a Studio test signer with automatic test GEN funding.
   - **MetaMask:** connect your own EVM wallet to GenLayer Studio.

---

## Verified On-Chain Deployments (GenLayer Studio · GenVM v0.4.0)

- **Runner Pin:** `# v0.4.0` · `py-genlayer:kzybg95x1gn21dw72m7hyg0maaap04n4nx55j9yt6fkdqxtz6bz0`
- **Active Studio Contract:** [`0x44854147CfD941f0973c2CD6009A1Bc122eDb549`](https://explorer-studio.genlayer.com/address/0x44854147CfD941f0973c2CD6009A1Bc122eDb549)
- **Full-Lifecycle Verified Breach Contract:** [`0x9DCeD1c0479c552aeC19c54C0d3d45DBe5639807`](https://explorer-studio.genlayer.com/address/0x9DCeD1c0479c552aeC19c54C0d3d45DBe5639807)
  - Deploy (`FINALIZED`) → Register SLA (`FINALIZED`) → Pause (`FINALIZED`) → Resume (`FINALIZED`) → Submit Claim on real GitHub incident (`FINALIZED`, `BREACH_CONFIRMED / MAJOR`, `2,500 / 10,000 cr`) → Appeal (`FINALIZED`, no double credit).
- **Previous v1 Contract:** [`0x37ac7347814C245318AbC6806ab30Cd6D7aab28D`](https://explorer-studio.genlayer.com/address/0x37ac7347814C245318AbC6806ab30Cd6D7aab28D)

---

## Architecture & Equivalence Principle

1. **Strict Domain Whitelisting:** Each SLA pins an `allowed_domain` (e.g. `githubstatus.com`). `submit_claim` and `appeal_claim` reject URLs outside that domain, blocking spoofed status pages.
2. **Independent Comparative Validation (`gl.vm.run_nondet`):** Both leader and validators independently fetch the whitelisted incident URL via `gl.nondet.web.render(url, mode="text")`, evaluate untrusted text against the SLA policy, and produce normalized `{verdict, severity, rationale}` JSON. `validator_fn` enforces **exact agreement** on both `verdict` and `severity`.
3. **Canonical Error Classification:** Uses `[EXPECTED]`, `[EXTERNAL]`, `[TRANSIENT]`, and `[LLM_ERROR]` so 4xx/business errors require exact match, transient 5xx agree if both transient, and malformed LLM responses force leader rotation.
4. **Deterministic Payout Tiers:**
   - `BREACH_CONFIRMED` + `MINOR` → `1,000 bps` (10%)
   - `BREACH_CONFIRMED` + `MAJOR` → `2,500 bps` (25%)
   - `BREACH_CONFIRMED` + `CRITICAL` → `5,000 bps` (50%)
   - `MAINTENANCE_EXEMPT` / `NO_BREACH` / `INSUFFICIENT_EVIDENCE` → `0 bps`
5. **Single-Appeal Re-adjudication:** Either party can appeal once with a supplementary whitelisted post-mortem URL (`appeal_claim`); credits and `reliability_bps` reconcile deterministically on-chain.

---

## Repository Layout

- `contracts/slaguard.py` — GenVM v0.4.0 Intelligent Contract (`SLAGuard`)
- `tests/test_slaguard.py` — 9 unit tests covering domain whitelisting, JSON resilience, error classification, payout capping, and full claim + appeal reconciliation
- `frontend/` — React + Vite + Tailwind v4 live operations console with Vercel `/api/bradbury` and `/api/genlayer` RPC proxy functions
- `frontend/AUDIT.md` — Full live audit report & documented limitations

## Running Tests

```bash
python -m unittest discover -s tests -v
```
