'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'motion/react';
import {
  CalendarCheck,
  CheckCircle2,
  GitBranch,
  ListTodo,
  LogOut,
} from 'lucide-react';
import { logoutAction } from '@/actions/auth';
import { BrandMark } from '@/components/ui/BrandMark';
import { SPRING_INDICATOR } from '@/lib/motion';

const NAV_ITEMS = [
  { href: '/hoje', label: 'Hoje', Icon: CheckCircle2 },
  { href: '/arvore', label: 'Árvore', Icon: GitBranch },
  { href: '/revisao', label: 'Revisão', Icon: CalendarCheck },
  { href: '/setup', label: 'Setup', Icon: ListTodo },
] as const;

interface AppNavigationProps {
  isTreeUnlocked: boolean;
}

export function AppNavigation({ isTreeUnlocked }: AppNavigationProps) {
  const pathname = usePathname();

  const isRouteActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      {/* Sidebar fixa no desktop (>= lg) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-white/[0.07] bg-[#0c0c0f] lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-white/[0.07] px-5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.1] bg-[#09090b] text-zinc-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
            <BrandMark className="h-4 w-4 shrink-0" />
          </div>
          <span className="truncate text-sm font-semibold tracking-tight text-zinc-100">
            Skill Tree
          </span>
        </div>

        <nav aria-label="Navegação principal" className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map(({ href, label, Icon }) => {
            const active = isRouteActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`pressable relative flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-white/25 ${
                  active
                    ? 'text-zinc-100'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
                }`}
              >
                {active ? (
                  <>
                    <motion.span
                      layoutId="sidebar-active-bg"
                      transition={SPRING_INDICATOR}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-lg border border-white/[0.08] bg-white/[0.07] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
                    />
                    <motion.span
                      layoutId="sidebar-active-rail"
                      transition={SPRING_INDICATOR}
                      aria-hidden="true"
                      className="absolute top-2 bottom-2 left-0 w-0.5 rounded-full bg-sky-400"
                    />
                  </>
                ) : null}
                <Icon
                  className={`relative z-10 h-4 w-4 shrink-0 transition-colors duration-150 ${
                    active ? 'text-zinc-100' : 'text-zinc-500'
                  }`}
                  aria-hidden="true"
                />
                <span className="relative z-10">{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2.5 border-t border-white/[0.07] p-4">
          <div className="flex items-center gap-2 px-1 text-xs text-zinc-400">
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                isTreeUnlocked ? 'status-dot-pulse bg-amber-400 text-amber-400' : 'bg-zinc-600'
              }`}
            />
            <span className={isTreeUnlocked ? 'font-medium text-amber-300' : 'text-zinc-400'}>
              {isTreeUnlocked ? 'Edição liberada' : 'Árvore travada'}
            </span>
          </div>

          <form action={logoutAction}>
            <button
              type="submit"
              className="btn-secondary flex min-h-9 w-full items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/25"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sair
            </button>
          </form>
        </div>
      </aside>

      {/* Header compacto fixo no mobile (< lg) */}
      <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between border-b border-white/[0.07] bg-[#0c0c0f]/92 px-4 backdrop-blur-md lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.1] bg-[#09090b] text-zinc-100">
            <BrandMark className="h-4 w-4 shrink-0" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-zinc-100">Skill Tree</span>
          <span className="inline-flex items-center gap-1.5 pl-1 text-[11px] text-zinc-400">
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                isTreeUnlocked ? 'status-dot-pulse bg-amber-400 text-amber-400' : 'bg-zinc-600'
              }`}
            />
            {isTreeUnlocked ? 'Editável' : 'Travada'}
          </span>
        </div>

        <form action={logoutAction}>
          <button
            type="submit"
            aria-label="Sair"
            className="pressable flex min-h-10 min-w-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/25"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </header>

      {/* Bottom bar fixa no mobile (< lg) */}
      <nav
        aria-label="Navegação móvel"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.07] bg-[#0c0c0f]/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <ul className="grid grid-cols-4">
          {NAV_ITEMS.map(({ href, label, Icon }) => {
            const active = isRouteActive(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={`pressable relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/25 ${
                    active ? 'text-zinc-100' : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  {active ? (
                    <>
                      <motion.span
                        layoutId="mobile-active-bg"
                        transition={SPRING_INDICATOR}
                        aria-hidden="true"
                        className="absolute inset-x-2 inset-y-1.5 rounded-lg bg-white/[0.06]"
                      />
                      <motion.span
                        layoutId="mobile-active-bar"
                        transition={SPRING_INDICATOR}
                        aria-hidden="true"
                        className="absolute top-0 left-1/2 h-0.5 w-7 -translate-x-1/2 rounded-full bg-sky-400"
                      />
                    </>
                  ) : null}
                  <Icon className="relative z-10 h-4.5 w-4.5" aria-hidden="true" />
                  <span className="relative z-10">{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
