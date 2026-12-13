const review=typeof window==='undefined'?null:new URLSearchParams(window.location.search).get('review')
export const ARCHIVE=review==='previous'?'Previous contract':review==='studio'?'Earlier test':review==='lifecycle'?'Test run':null
export const TEST_REVIEW=ARCHIVE!==null
export const ACTIVE_ADDRESS='0x44854147CfD941f0973c2CD6009A1Bc122eDb549'
export const CONTRACT_ADDRESS = review==='previous'?'0x37ac7347814C245318AbC6806ab30Cd6D7aab28D':
  review==='lifecycle'?'0x9DCeD1c0479c552aeC19c54C0d3d45DBe5639807':
  review==='studio'?'0x4C0c6C3110A7Ea2D5B53343cf60349939CceAd2d':ACTIVE_ADDRESS
export const STUDIO_RPC = 'https://studio.genlayer.com/api';
export const CHAIN_ID_DEC = 61999;
export const STUDIO_EXPLORER_URL = `https://studio.genlayer.com/contracts?import-contract=${CONTRACT_ADDRESS}`;




export type Verdict =
  | 'BREACH_CONFIRMED'
  | 'MAINTENANCE_EXEMPT'
  | 'NO_BREACH'
  | 'INSUFFICIENT_EVIDENCE';

export type Severity = 'NONE' | 'MINOR' | 'MAJOR' | 'CRITICAL';


export type TabId = 'overview' | 'claims' | 'agreements' | 'workbench';

export interface Agreement {
  agreement_id: number;
  provider_name: string;
  provider_address: string;
  client_address: string;
  allowed_domain: string;
  sla_policy: string;
  credit_budget: number;
  credits_paid: number;
  remaining_budget: number;
  active: boolean;
  total_claims: number;
  breach_claims: number;
  tx_hash: string;
  created_at: string;
}

export interface IncidentClaim {
  claim_id: number;
  agreement_id: number;
  provider_name: string;
  claimant: string;
  evidence_url: string;
  claimant_note: string;
  verdict: Verdict;
  severity: Severity;
  payout_bps: number;
  credit_awarded: number;
  rationale: string;
  appealed: boolean;
  appeal_url: string;
  appeal_verdict: string;
  appeal_severity: string;
  appeal_rationale: string;
  tx_hash: string;
  timestamp: string;
  is_live_onchain: boolean;
  validators_agreed: number;
  validators_total: number;
}

export function validateUrlAgainstDomain(
  rawUrl: string,
  allowedDomain: string
): { valid: boolean; host?: string; message: string } {
  const cleaned = rawUrl.trim();
  if (!cleaned) {
    return { valid: false, message: `Enter an https:// permalink inside ${allowedDomain}.` };
  }
  try {
    if (!/^https?:\/\/[^/]/i.test(cleaned) || /[\s\\]/u.test(cleaned)) {
      return { valid:false, message:'Enter a complete public URL without spaces or backslashes.' }
    }
    const parsed = new URL(cleaned);
    if (parsed.username || parsed.password || cleaned.split('/')[2].includes('@')) {
      return { valid:false, message:'Remove login details. Evidence URLs are public.' }
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, message: '[EXPECTED] Protocol must be https:// or http://.' };
    }
    const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
    const domain = allowedDomain.toLowerCase().replace(/\.$/, '');
    if (host === domain || host.endsWith('.' + domain)) {
      return {
        valid: true,
        host,
        message: 'Domain matches ('+host+'). Use a public incident link and specify its UTC window.',
      };
    }
    return {
      valid: false,
      host,
      message: `[EXPECTED] Host "${host}" rejected — outside whitelisted domain "${domain}".`,
    };
  } catch {
    return { valid: false, message: '[EXPECTED] Malformed URL — include https:// scheme.' };
  }
}

export function quoteCliArg(value: string): string {
  return "'"+value.replaceAll("'","''")+"'";
}
