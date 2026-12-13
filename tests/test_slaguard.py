import importlib.util
import sys
import types
import unittest
from pathlib import Path


def _install_genlayer_stub():
    gl = types.ModuleType("genlayer")

    class _UserError(Exception):
        def __init__(self, data):
            super().__init__(str(data))
            self.data = data

    class _VMError(Exception):
        def __init__(self, message):
            super().__init__(message)
            self.message = message

    class _Result:
        pass

    class _Return(_Result):
        def __init__(self, calldata):
            self.calldata = calldata

    vm = types.SimpleNamespace(
        UserError=_UserError,
        VMError=_VMError,
        Result=_Result,
        Return=_Return,
        run_nondet=lambda leader_fn, validator_fn: leader_fn(),
    )

    class _Address:
        def __init__(self, hex_str: str):
            s = hex_str.strip()
            if not s.startswith("0x") or len(s) != 42:
                raise ValueError(f"Bad address: {hex_str}")
            int(s[2:], 16)
            self.as_hex = s.lower()

        def __eq__(self, other):
            return isinstance(other, _Address) and self.as_hex == other.as_hex

        def __hash__(self):
            return hash(self.as_hex)

    class _U256(int):
        def __new__(cls, v=0):
            iv = int(v)
            if iv < 0:
                raise ValueError("u256 cannot be negative")
            return super().__new__(cls, iv)

    class _DynArray(list):
        pass

    class _TreeMap(dict):
        pass

    class _Contract:
        pass

    gl.vm = vm
    gl.storage = types.SimpleNamespace(
        allow=lambda cls: cls,
        DynArray=_DynArray,
        TreeMap=_TreeMap,
    )
    gl.contract = types.SimpleNamespace(Contract=_Contract)
    gl.public = types.SimpleNamespace(view=lambda f: f, write=lambda f: f)
    gl.message = types.SimpleNamespace(
        sender_address=_Address("0x1111111111111111111111111111111111111111")
    )
    gl.nondet = types.SimpleNamespace(
        web=types.SimpleNamespace(render=lambda url, mode="text": ""),
        exec_prompt=lambda prompt, response_format="json": {},
    )

    types_mod = types.ModuleType("genlayer.types")
    types_mod.Address = _Address
    types_mod.u256 = _U256

    storage_mod = types.ModuleType("genlayer.storage")
    storage_mod.DynArray = _DynArray
    storage_mod.TreeMap = _TreeMap

    sys.modules["genlayer"] = gl
    sys.modules["genlayer.types"] = types_mod
    sys.modules["genlayer.storage"] = storage_mod
    return gl, _Address, _U256, _DynArray, _TreeMap


def _load_slaguard():
    gl, Address, u256, DynArray, TreeMap = _install_genlayer_stub()
    contract_path = Path(__file__).resolve().parent.parent / "contracts" / "slaguard.py"
    spec = importlib.util.spec_from_file_location("slaguard", contract_path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod, gl, Address, u256, DynArray, TreeMap


class TestSLAGuard(unittest.TestCase):
    def setUp(self):
        self.mod, self.gl, self.Address, self.u256, self.DynArray, self.TreeMap = _load_slaguard()
        self.contract = self.mod.SLAGuard.__new__(self.mod.SLAGuard)
        self.contract.agreements = self.TreeMap()
        self.contract.agreement_ids = self.DynArray()
        self.contract.claims = self.TreeMap()
        self.contract.claim_ids = self.DynArray()
        self.contract.provider_stats = self.TreeMap()
        self.contract.provider_names = self.DynArray()
        self.contract.__init__()

    def test_domain_whitelist_blocks_lookalikes(self):
        norm = self.mod._normalize_domain("https://www.githubstatus.com/incidents")
        self.assertEqual(norm, "www.githubstatus.com")

        root = self.mod._normalize_domain("githubstatus.com")
        self.assertEqual(
            self.mod._validate_url_against_domain("https://www.githubstatus.com/incidents/abc", root),
            "https://www.githubstatus.com/incidents/abc",
        )
        for bad in (
            "https://evil-githubstatus.com/incidents/abc",
            "https://githubstatus.com.attacker.io/incidents/abc",
            "ftp://githubstatus.com/incidents/abc",
        ):
            with self.assertRaises(self.gl.vm.UserError):
                self.mod._validate_url_against_domain(bad, root)

    def test_llm_json_cleanup_and_aliasing(self):
        messy = 'Here is the analysis:\n{"decision": "breach-confirmed", "tier": "major", "summary": "API outage 42m",}\nThanks!'
        d = self.mod._extract_json_dict(messy)
        v = self.mod._normalize_verdict(d)
        s = self.mod._normalize_severity(d, v)
        r = self.mod._normalize_rationale(d)
        self.assertEqual(v, "BREACH_CONFIRMED")
        self.assertEqual(s, "MAJOR")
        self.assertEqual(r, "API outage 42m")

        # Non-breach always forces severity NONE
        self.assertEqual(
            self.mod._normalize_severity({"severity": "CRITICAL"}, "MAINTENANCE_EXEMPT"),
            "NONE",
        )

    def test_payout_tiers_and_budget_cap(self):
        self.assertEqual(self.mod._payout_for_severity("BREACH_CONFIRMED", "MINOR", 10000, 10000), (1000, 1000))
        self.assertEqual(self.mod._payout_for_severity("BREACH_CONFIRMED", "MAJOR", 10000, 10000), (2500, 2500))
        self.assertEqual(self.mod._payout_for_severity("BREACH_CONFIRMED", "CRITICAL", 10000, 10000), (5000, 5000))
        # Capped at remaining budget
        self.assertEqual(self.mod._payout_for_severity("BREACH_CONFIRMED", "CRITICAL", 10000, 1200), (5000, 1200))
        self.assertEqual(self.mod._payout_for_severity("NO_BREACH", "CRITICAL", 10000, 10000), (0, 0))

    def test_validator_error_classification(self):
        def raise_transient():
            raise self.gl.vm.UserError("[TRANSIENT] 503 upstream")

        def raise_llm():
            raise self.gl.vm.UserError("[LLM_ERROR] bad json")

        def raise_expected():
            raise self.gl.vm.UserError("[EXPECTED] Invalid URL")

        self.assertTrue(
            self.mod._handle_leader_error(self.gl.vm.UserError("[TRANSIENT] timeout"), raise_transient)
        )
        self.assertFalse(
            self.mod._handle_leader_error(self.gl.vm.UserError("[LLM_ERROR] bad json"), raise_llm)
        )
        self.assertTrue(
            self.mod._handle_leader_error(self.gl.vm.UserError("[EXPECTED] Invalid URL"), raise_expected)
        )
        self.assertFalse(
            self.mod._handle_leader_error(self.gl.vm.UserError("[EXPECTED] Different"), raise_expected)
        )

    def test_full_claim_and_appeal_lifecycle(self):
        provider_addr = "0x2222222222222222222222222222222222222222"
        aid = self.contract.create_agreement(
            provider_name="GitHub Cloud",
            provider_address=provider_addr,
            allowed_domain="githubstatus.com",
            sla_policy="99.9% uptime. Unscheduled API or Actions outages breach SLA; planned maintenance is exempt.",
            credit_budget=10000,
        )
        self.assertEqual(aid, 1)

        # Mock web render & LLM returning MAJOR breach
        self.gl.nondet.web.render = lambda url, mode="text": "Incident: Degraded performance for GitHub Actions and API for 55 minutes."
        self.gl.nondet.exec_prompt = lambda prompt, response_format="json": {
            "verdict": "BREACH_CONFIRMED",
            "severity": "MAJOR",
            "rationale": "Unscheduled 55-minute degradation of Actions and API.",
        }

        res = self.contract.submit_claim(1, "https://www.githubstatus.com/incidents/demo-1", "Actions down 55m")
        self.assertEqual(res["verdict"], "BREACH_CONFIRMED")
        self.assertEqual(res["payout_bps"], 2500)
        self.assertEqual(res["credit_awarded"], 2500)

        ag = self.contract.get_agreement(1)
        self.assertEqual(ag["credits_paid"], 2500)
        self.assertEqual(ag["remaining_budget"], 7500)
        self.assertEqual(self.contract.get_provider_stats("GitHub Cloud")["reliability_bps"], 0)

        # Provider appeals with scheduled maintenance notice -> full refund of credit
        self.gl.message.sender_address = self.Address(provider_addr)
        self.gl.nondet.web.render = lambda url, mode="text": "Scheduled maintenance window announced 72 hours prior."
        self.gl.nondet.exec_prompt = lambda prompt, response_format="json": {
            "verdict": "MAINTENANCE_EXEMPT",
            "severity": "NONE",
            "rationale": "Confirmed pre-announced maintenance window exempt under SLA.",
        }
        app = self.contract.appeal_claim(1, "https://www.githubstatus.com/incidents/maint-1", "Scheduled window")
        self.assertEqual(app["verdict"], "MAINTENANCE_EXEMPT")
        self.assertEqual(app["credit_awarded"], 0)

        ag2 = self.contract.get_agreement(1)
        self.assertEqual(ag2["credits_paid"], 0)
        self.assertEqual(ag2["breach_claims"], 0)
        self.assertEqual(self.contract.get_provider_stats("GitHub Cloud")["reliability_bps"], 10000)


if __name__ == "__main__":
    unittest.main()
