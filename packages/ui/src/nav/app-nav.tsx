'use client';

import type { ReactNode } from 'react';
import { TopNav } from './top-nav';
import { MobileNav } from './mobile-nav';
import type { NavItem } from './types';

type Props = {
  items: NavItem[];
  logo: ReactNode;
  isDark: boolean;
  onToggleTheme: () => void;
  account?: ReactNode;
};

/** Renders the desktop sticky top nav and the mobile floating drawer nav together. */
export function AppNav({ items, logo, isDark, onToggleTheme, account }: Props) {
  return (
    <>
      <TopNav items={items} logo={logo} isDark={isDark} onToggleTheme={onToggleTheme} account={account} />
      <MobileNav items={items} logo={logo} isDark={isDark} onToggleTheme={onToggleTheme} account={account} />
    </>
  );
}
