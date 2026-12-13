import {TEST_REVIEW} from '../data/slaguard'
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  LayoutGrid,
  FileCheck2,
  ShieldCheck,
  Terminal,
  RefreshCw,
  ArrowUpRight,
  Wallet,
  KeyRound,
  LogOut,
  ChevronDown,
  Loader2,
} from 'lucide-react';
import {
  CONTRACT_ADDRESS,
  STUDIO_EXPLORER_URL,
  type TabId,
} from '../data/slaguard';
import type { WalletSession } from '../lib/genlayer';
import { BrandMark } from './BrandMark';

interface TopNavProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  rpcStatus: 'idle' | 'checking' | 'online' | 'fallback';
  blockNumber: number;
  wallet: WalletSession | null;
  isConnectingWallet: boolean;
  onConnectStudio: () => void;
  onConnectMetaMask: () => void;
  onDisconnectWallet: () => void;
  onPingRpc: () => void;
  onCopyAddress: () => void;
}

const TABS: Array<{ id: TabId; label: string; icon: typeof LayoutGrid }> = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'claims', label: 'Claims', icon: FileCheck2 },
  { id: 'agreements', label: 'Agreements', icon: ShieldCheck },
  { id: 'workbench', label: 'Workbench', icon: Terminal },
];

export function TopNav({
  activeTab,
  onTabChange,
  rpcStatus,
  blockNumber,
  wallet,
  isConnectingWallet,
  onConnectStudio,
  onConnectMetaMask,
  onDisconnectWallet,
  onPingRpc,
  onCopyAddress,
}: TopNavProps) {
  const [walletMenuOpen, setWalletMenuOpen] = useState(false);
  const hasInjectedWallet =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { ethereum?: unknown }).ethereum);

  useEffect(() => {
    if (!walletMenuOpen) return;
    const close = () => setWalletMenuOpen(false);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [walletMenuOpen]);

  return (
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-2.5 sm:px-6">
      {/* Official GenLayer Brand Lockup + SLAGuard */}
      <button
        type="button"
        onClick={() => onTabChange('overview')}
        className="pressable flex items-center gap-2.5 rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
      >
        <BrandMark size={32} />
        <div className="flex items-baseline gap-2">
          <span className="text-[16px] font-semibold tracking-[-0.025em] text-white">
            GenLayer
          </span>
          <span className="text-zinc-600">/</span>
          <span className="text-[14.5px] font-medium text-[#C4B5FD]">SLAGuard</span>
        </div>
      </button>

      {/* Center Floating Segmented Pill Switcher */}
      <nav aria-label="Primary navigation" className="flex items-center">
        <div className="relative inline-flex items-center rounded-full border border-white/[0.08] bg-[#13141A]/90 p-0.5">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onTabChange(tab.id)}
                className={`pressable relative z-10 flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors duration-150 ${
                  isActive ? 'text-[#0B0B0F]' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="slaguardActiveTabPill"
                    transition={{ type: 'spring', duration: 0.34, bounce: 0.14 }}
                    className="absolute inset-0 -z-10 rounded-full bg-white shadow-[0_2px_10px_rgba(255,255,255,0.2)]"
                  />
                )}
                <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={isActive ? 2.2 : 1.8} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Right Utility Cluster: Live Block + Contract + Sync + Real Wallet Connect */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onCopyAddress}
          title={`Copy deployed contract ${CONTRACT_ADDRESS}`}
          className="pressable hidden items-center gap-2 rounded-full border border-white/[0.08] bg-[#14151B] px-3 py-1.5 font-mono-tech text-[10.5px] text-zinc-300 hover:border-white/[0.18] hover:text-white xl:inline-flex"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              rpcStatus === 'online' ? 'bg-[#8BE832]' : 'bg-[#A38BFF]'
            } animate-live-pulse`}
          />
          <span>
            {blockNumber > 0 ? `Studio #${blockNumber.toLocaleString('en-US')} · ` : ''}{CONTRACT_ADDRESS.slice(0,6)}…{CONTRACT_ADDRESS.slice(-4)}
          </span>
        </button>

        <button
          type="button"
          onClick={onPingRpc}
          title="Refresh Studio and Bradbury snapshots"
          aria-label="Sync live blockchain state"
          className="circle-action !h-8 !w-8"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${rpcStatus === 'checking' ? 'animate-spin text-[#A38BFF]' : ''}`}
          />
        </button>

        {/* Real Wallet Connect Dropdown */}
        <div className="relative" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            disabled={TEST_REVIEW||isConnectingWallet}
            onClick={() => setWalletMenuOpen((o) => !o)}
            className={`pressable inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium ${
              wallet
                ? 'border border-[#8BE832]/35 bg-[#8BE832]/12 text-[#D6FFA8] hover:border-[#8BE832]/55'
                : 'btn-violet-glow text-white'
            }`}
          >
            {TEST_REVIEW?"Read only":isConnectingWallet ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Wallet className="h-3.5 w-3.5" />
            )}
            <span className={wallet ? 'font-mono-tech text-[11px]' : ''}>
              {TEST_REVIEW?null:isConnectingWallet
                ? 'Connecting…'
                : wallet
                  ? `${wallet.kind === 'studio' ? 'Burner ' : ''}${wallet.address.slice(0, 6)}…${wallet.address.slice(-4)} · ${wallet.balanceGen} tGEN`
                  : 'Connect Wallet'}
            </span>
            <ChevronDown className="h-3 w-3 opacity-75" />
          </button>

          <AnimatePresence>
            {walletMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.97 }}
                transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
                style={{ transformOrigin: 'top right' }}
                className="absolute right-0 top-10 z-50 w-76 rounded-2xl border border-white/[0.12] bg-[#12131A]/98 p-2 shadow-2xl backdrop-blur-xl"
              >
                {wallet ? (
                  <div className="space-y-2 p-1.5">
                    <div className="rounded-xl border border-white/[0.08] bg-black/40 p-3">
                      <div className="flex items-center justify-between font-mono-tech text-[10px] text-zinc-400">
                        <span>{wallet.label}</span>
                        <span className="text-[#8BE832]">{wallet.balanceGen} tGEN</span>
                      </div>
                      <div className="mt-1 break-all font-mono-tech text-[10.5px] text-white">
                        {wallet.address}
                      </div>
                      {wallet.kind === 'studio' && (
                        <div className="mt-1.5 text-[10px] leading-snug text-zinc-500">
                          Studio test key stored in this browser. Disconnect keeps the key for reconnection.
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setWalletMenuOpen(false);
                        onDisconnectWallet();
                      }}
                      className="pressable flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] py-2 text-[12px] text-zinc-300 hover:border-[#F04D29]/40 hover:text-[#FF7A59]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Disconnect Wallet</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="px-2 py-1 text-[11px] leading-snug text-zinc-400">
                      Reading data needs no wallet. Connect a signer only to submit claims or create SLAs on GenLayer Studio:
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setWalletMenuOpen(false);
                        onConnectStudio();
                      }}
                      className="pressable flex w-full items-start gap-2.5 rounded-xl border border-[#8B5CF6]/35 bg-[#8B5CF6]/14 p-2.5 text-left hover:bg-[#8B5CF6]/24"
                    >
                      <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-[#B59CFF]" />
                      <div>
                        <div className="text-[12.5px] font-medium text-white">
                          Testnet Burner Key (Studio Faucet)
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          Reuse or create a local test key · Studio faucet if needed
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setWalletMenuOpen(false);
                        onConnectMetaMask();
                      }}
                      className="pressable flex w-full items-start gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5 text-left hover:bg-white/[0.08]"
                    >
                      <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-zinc-300" />
                      <div>
                        <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-white">
                          <span>MetaMask / Browser Wallet</span>
                          {!hasInjectedWallet && (
                            <span className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono-tech text-[9px] text-zinc-400">
                              Not detected here
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          {hasInjectedWallet
                            ? 'Connect extension & switch to GenLayer Studio (61999)'
                            : 'Open 127.0.0.1:5173 in Chrome/Brave with MetaMask installed'}
                        </div>
                      </div>
                    </button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <a
          href={STUDIO_EXPLORER_URL}
          target="_blank"
          rel="noopener noreferrer"
          title="Open live contract in GenLayer Studio Explorer"
          className="circle-action !h-8 !w-8"
          aria-label="Open contract in GenLayer Studio Explorer"
        >
          <ArrowUpRight className="h-3.5 w-3.5" />
        </a>
      </div>
    </header>
  );
}
