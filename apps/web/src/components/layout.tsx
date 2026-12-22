import * as React from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell, Building2, Car, CheckCheck, ChevronDown, ClipboardList, Command, FileBarChart2, Gauge, Globe, Home, LayoutDashboard,
  LifeBuoy, LogOut, Menu, MessageSquare, Moon, PlusCircle, Search, Settings, ShieldAlert, ShieldCheck, Sparkles, Store, Sun,
  Users, X, Siren, RefreshCw, BarChart3, ScrollText, UserRound, CornerDownLeft,
} from 'lucide-react';
import { cn, timeAgo } from '@/lib/utils';
import { LANGUAGES, useT } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';
import { useAppStore } from '@/store/useAppStore';
import { useLiveAuth } from '@/store/useLiveAuth';
import { useSession } from '@/lib/selectors';
import type { Notification, Role } from '@/lib/types';
import { Avatar, Badge, Button } from './ui/primitives';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, Popover, PopoverContent, PopoverTrigger } from './ui/overlays';
import { Logo, BrandMark } from './shared';
import { portalLoginPath } from '@/lib/portals';

interface NavItem {
  to: string;
  labelKey: string;
  icon: React.ReactNode;
  end?: boolean;
}

const NAV: Record<Role, NavItem[]> = {
  customer: [
    { to: '/app/home', labelKey: 'nav.home', icon: <Home />, end: true },
    { to: '/app/shop', labelKey: 'nav.shop', icon: <Store /> },
    { to: '/app/vehicles', labelKey: 'nav.vehicles', icon: <Car /> },
    { to: '/app/raise', labelKey: 'nav.raise', icon: <PlusCircle /> },
    { to: '/app/complaints', labelKey: 'nav.track', icon: <ClipboardList /> },
    { to: '/app/profile', labelKey: 'nav.profile', icon: <Users /> },
  ],
  dealership_owner: [
    { to: '/app/dealership', labelKey: 'nav.dashboard', icon: <LayoutDashboard />, end: true },
    { to: '/app/dealership/complaints', labelKey: 'nav.complaints', icon: <ClipboardList /> },
    { to: '/app/dealership/inspections', labelKey: 'nav.inspections', icon: <Gauge /> },
    { to: '/app/dealership/escalations', labelKey: 'nav.escalations', icon: <ShieldAlert /> },
    { to: '/app/messages', labelKey: 'nav.messages', icon: <MessageSquare /> },
    { to: '/app/dealership/reports', labelKey: 'nav.reports', icon: <FileBarChart2 /> },
    { to: '/app/settings', labelKey: 'nav.settings', icon: <Settings /> },
  ],
  manufacturer_owner: [
    { to: '/app/manufacturer', labelKey: 'nav.overview', icon: <LayoutDashboard />, end: true },
    { to: '/app/manufacturer/dealerships', labelKey: 'nav.dealerships', icon: <Store /> },
    { to: '/app/manufacturer/complaints', labelKey: 'nav.complaints', icon: <ClipboardList /> },
    { to: '/app/manufacturer/escalations', labelKey: 'nav.escalations', icon: <ShieldAlert /> },
    { to: '/app/manufacturer/warranty', labelKey: 'nav.warranty', icon: <ShieldCheck /> },
    { to: '/app/manufacturer/analytics', labelKey: 'nav.analytics', icon: <BarChart3 /> },
    { to: '/app/manufacturer/reports', labelKey: 'nav.reports', icon: <FileBarChart2 /> },
    { to: '/app/settings', labelKey: 'nav.settings', icon: <Settings /> },
  ],
  super_admin: [
    { to: '/app/admin', labelKey: 'nav.overview', icon: <LayoutDashboard />, end: true },
    { to: '/app/admin/users', labelKey: 'nav.users', icon: <Users /> },
    { to: '/app/admin/manufacturers', labelKey: 'nav.manufacturers', icon: <Building2 /> },
    { to: '/app/admin/dealerships', labelKey: 'nav.dealerships', icon: <Store /> },
    { to: '/app/admin/vehicles', labelKey: 'nav.vehicles', icon: <Car /> },
    { to: '/app/admin/complaints', labelKey: 'nav.complaints', icon: <ClipboardList /> },
    { to: '/app/admin/analytics', labelKey: 'nav.analytics', icon: <BarChart3 /> },
    { to: '/app/notifications', labelKey: 'nav.notifications', icon: <Bell /> },
    { to: '/app/admin/audit', labelKey: 'nav.audit', icon: <ScrollText /> },
    { to: '/app/admin/settings', labelKey: 'nav.system', icon: <Settings /> },
  ],
};

const ROLE_HOME: Record<Role, string> = {
  customer: '/app/home',
  dealership_owner: '/app/dealership',
  manufacturer_owner: '/app/manufacturer',
  super_admin: '/app/admin',
};

const ROLE_BADGE: Record<Role, { label: string; className: string }> = {
  customer: { label: 'Customer', className: 'border-primary/20 bg-primary/10 text-primary' },
  dealership_owner: { label: 'Dealership', className: 'border-[hsl(var(--info)/0.25)] bg-[hsl(var(--info)/0.1)] text-[hsl(var(--info))]' },
  manufacturer_owner: { label: 'Manufacturer', className: 'border-[#5E7DA3]/25 bg-[#5E7DA3]/10 text-[#3E5675] dark:text-[#A9C0DA]' },
  super_admin: { label: 'Super Admin', className: 'border-[hsl(var(--success)/0.25)] bg-[hsl(var(--success)/0.1)] text-[hsl(var(--success))]' },
};

export { ROLE_BADGE, ROLE_HOME };

const DEMO_USERS: Array<{ id: string; name: string; role: Role; detail: string }> = [
  { id: 'u_cust_1', name: 'Arjun Kumar', role: 'customer', detail: 'Coimbatore · Nexon.ev, Tiago.ev' },
  { id: 'u_dealer_cbe', name: 'Ramesh Selvam', role: 'dealership_owner', detail: 'Sree Renga Motors, Coimbatore' },
  { id: 'u_dealer_chn', name: 'Arun Prakash', role: 'dealership_owner', detail: 'KUN Motors, Chennai' },
  { id: 'u_mfr_1', name: 'Neha Deshmukh', role: 'manufacturer_owner', detail: 'Tata Motors Electric Vehicles' },
  { id: 'u_admin', name: 'Vikram Nair', role: 'super_admin', detail: 'EV Care 360 Platform' },
];

const SEARCH_BASE: Record<Role, string> = {
  customer: '/app/complaints',
  dealership_owner: '/app/dealership/complaints',
  manufacturer_owner: '/app/manufacturer/complaints',
  super_admin: '/app/admin/complaints',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, role, db, userId, ctx } = useSession();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const t = useT();
  const toggleTheme = useTheme((s) => s.toggle);
  const theme = useTheme((s) => s.theme);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const signOut = useAppStore((s) => s.signOut);
  const signIn = useAppStore((s) => s.signIn);
  const liveMode = useAppStore((s) => s.mode) === 'live';
  const liveBackend = useAppStore((s) => s.liveBackend);
  const liveUser = useLiveAuth((s) => s.user);

  React.useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Command palette (⌘K / Ctrl+K)
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
      if (e.key === 'Escape') setPaletteOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!profile || !role || !ctx) return null;

  const items = NAV[role];
  const unread = db.notifications.filter((n) => n.user_id === userId && !n.is_read).length;
  const orgLabel =
    role === 'dealership_owner'
      ? db.dealerships.find((d) => d.id === ctx.dealershipId)?.name ?? 'Dealership'
      : role === 'manufacturer_owner'
        ? db.manufacturers.find((m) => m.id === ctx.manufacturerId)?.name ?? 'Manufacturer'
        : role === 'super_admin'
          ? 'EV Care 360 Platform'
          : 'EV Owner';

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-background">
      {/* Theme-aware sidebar — white in light mode, obsidian in dark mode */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden flex-col side-panel md:flex md:w-[76px] lg:w-[264px]">
        <SidebarContent items={items} role={role} unread={unread} orgLabel={orgLabel} rail />
      </aside>

      {/* Mobile drawer (staff roles) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-[#0A0C0E]/60" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[280px] flex-col side-panel shadow-lift">
            <button className="absolute right-3 top-4 rounded-[8px] p-1.5 side-muted hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-foreground)]" onClick={() => setMobileOpen(false)} aria-label="Close menu">
              <X className="size-4" />
            </button>
            <SidebarContent items={items} role={role} unread={unread} orgLabel={orgLabel} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col md:pl-[76px] lg:pl-[264px]">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border/80 bg-background/90 px-3 backdrop-blur-xl sm:gap-3 sm:px-6">
          {role !== 'customer' && (
            <button className="rounded-[8px] p-2 text-muted-foreground hover:bg-muted md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
              <Menu className="size-5" />
            </button>
          )}
          <Link to={ROLE_HOME[role]} className="md:hidden">
            <Logo compact />
          </Link>

          {/* Command search trigger */}
          <button
            onClick={() => setPaletteOpen(true)}
            className="hidden h-9 w-full max-w-sm items-center gap-2 rounded-[10px] border border-border/80 bg-card px-3 text-left text-[13px] text-muted-foreground transition-colors hover:border-foreground/20 sm:flex"
          >
            <Search className="size-4 stroke-[1.8]" />
            <span className="flex-1 truncate">{t('common.search')}</span>
            <span className="kbd">⌘K</span>
          </button>
          <button onClick={() => setPaletteOpen(true)} className="rounded-[8px] p-2 text-muted-foreground hover:bg-muted sm:hidden" aria-label="Search">
            <Search className="size-5" />
          </button>

          <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
            {role === 'customer' && (
              <Button asChild variant="outline" size="sm" className="hidden border-border text-foreground sm:inline-flex">
                <Link to="/app/emergency">
                  <Siren className="size-4 text-[hsl(var(--destructive))]" /> Emergency
                </Link>
              </Button>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Change language" className="size-9">
                  <Globe />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuLabel>{t('common.language')}</DropdownMenuLabel>
                {LANGUAGES.map((l) => (
                  <DropdownMenuItem key={l.code} onSelect={() => setLanguage(l.code)} className={cn(language === l.code && 'bg-muted font-semibold')}>
                    {l.native}
                    <span className="ml-auto text-xs text-muted-foreground">{l.label}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme" className="size-9">
              {theme === 'dark' ? <Sun /> : <Moon />}
            </Button>

            <NotificationBell />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="ml-1 flex items-center gap-2 rounded-[10px] p-1 pr-1.5 transition-colors hover:bg-muted">
                  <Avatar name={profile.full_name} src={profile.avatar_url} className="size-8 text-[11px]" />
                  <span className="hidden min-w-0 text-left lg:block">
                    <span className="block max-w-[130px] truncate text-[13px] font-medium leading-tight">{profile.full_name}</span>
                    <span className="block text-[11px] text-muted-foreground">{ROLE_BADGE[role].label}</span>
                  </span>
                  <ChevronDown className="hidden size-3.5 text-muted-foreground lg:block" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-64">
                <div className="flex items-center gap-3 px-2.5 py-2">
                  <Avatar name={profile.full_name} src={profile.avatar_url} />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold">{profile.full_name}</p>
                    <p className="truncate text-[11.5px] text-muted-foreground">{profile.email}</p>
                  </div>
                </div>
                <div className="px-2.5 pb-2">
                  <Badge variant="outline" className={ROLE_BADGE[role].className}>{ROLE_BADGE[role].label}</Badge>
                </div>
                <DropdownMenuSeparator />
                {role === 'customer' && (
                  <DropdownMenuItem asChild>
                    <Link to="/app/profile"><Users /> Profile &amp; preferences</Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem asChild>
                  <Link to="/app/notifications"><Bell /> Notification centre</Link>
                </DropdownMenuItem>
                {role !== 'customer' && (
                  <DropdownMenuItem asChild>
                    <Link to="/app/settings"><Settings /> Settings</Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                {liveMode ? (
                  <div className="px-2.5 pb-1.5 pt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                    <span className="flex items-center gap-1.5 font-semibold text-[hsl(var(--success))]"><ShieldCheck className="size-3.5" /> Live workspace</span>
                    Signed in via {liveUser?.provider === 'google.com' ? 'Google' : liveUser?.provider === 'phone' ? 'mobile OTP' : 'email'} · {liveBackend === 'supabase' ? 'role from PostgreSQL · RLS' : 'Firebase-only · local workspace'}
                  </div>
                ) : (
                  <>
                    <DropdownMenuLabel>Switch demo workspace</DropdownMenuLabel>
                    {DEMO_USERS.filter((u) => u.id !== userId).slice(0, 6).map((u) => (
                      <DropdownMenuItem key={u.id} onSelect={() => { signIn(u.id); navigate(ROLE_HOME[u.role]); }}>
                        <span className="flex size-6 items-center justify-center rounded-[6px] bg-muted text-[10px] font-bold">{u.name.split(' ').map((x) => x[0]).join('')}</span>
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-[13px]">{u.name}</span>
                          <span className="truncate text-[11px] text-muted-foreground">{ROLE_BADGE[u.role].label} · {u.detail}</span>
                        </span>
                      </DropdownMenuItem>
                    ))}
                  </>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive focus:bg-destructive/10" onSelect={() => { const target = portalLoginPath(role); signOut(); navigate(target); }}>
                  <LogOut /> {t('common.logout')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className={cn('flex-1 px-3 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7', role === 'customer' && 'pb-28 md:pb-8')}>
          <div key={location.pathname} className="page-enter mx-auto w-full max-w-[1360px]">{children}</div>
        </main>
      </div>

      {/* Phone bottom navigation (customer) */}
      {role === 'customer' && <CustomerBottomNav unread={unread} />}

      {/* Slim route progress indicator */}
      <span key={location.pathname} className="route-progress" aria-hidden />

      {/* Command palette */}
      {paletteOpen && (
        <CommandPalette
          role={role}
          onClose={() => setPaletteOpen(false)}
          onSearch={(q) => {
            setPaletteOpen(false);
            navigate(`${SEARCH_BASE[role]}${q ? `?q=${encodeURIComponent(q)}` : ''}`);
          }}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Command palette */
function CommandPalette({ role, onClose, onSearch }: { role: Role; onClose: () => void; onSearch: (q: string) => void }) {
  const [query, setQuery] = React.useState('');
  const [active, setActive] = React.useState(0);
  const navigate = useNavigate();
  const t = useT();
  const toggleTheme = useTheme((s) => s.toggle);
  const signOut = useAppStore((s) => s.signOut);
  const items = NAV[role];
  const q = query.trim().toLowerCase();
  const matched = items.filter((i) => t(i.labelKey).toLowerCase().includes(q));
  const actions = [
    { label: 'Search complaints', hint: '↵', run: () => onSearch(query.trim()) },
    { label: 'Toggle light / dark theme', run: toggleTheme },
    { label: 'Notification centre', run: () => navigate('/app/notifications') },
    ...(role === 'customer' ? [{ label: 'Emergency assistance', run: () => navigate('/app/emergency') }] : [{ label: 'Settings', run: () => navigate('/app/settings') }]),
    { label: 'Sign out', run: () => { const target = portalLoginPath(role); signOut(); navigate(target); } },
  ].filter((a) => a.label.toLowerCase().includes(q));
  const results: Array<{ kind: 'nav' | 'action'; label: string; icon?: React.ReactNode; hint?: string; run: () => void }> = [
    ...matched.map((item) => ({ kind: 'nav' as const, label: t(item.labelKey), icon: item.icon, run: () => navigate(item.to) })),
    ...actions.map((a) => ({ kind: 'action' as const, label: a.label, hint: a.hint, run: a.run })),
  ];
  const navCount = matched.length;
  const activeIndex = Math.min(active, Math.max(results.length - 1, 0));
  React.useEffect(() => { setActive(0); }, [query]);

  const choose = (index: number) => {
    const item = results[index];
    if (!item) {
      if (query.trim()) onSearch(query.trim());
      onClose();
      return;
    }
    item.run();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Command palette">
      <div className="absolute inset-0 bg-[#0A0C0E]/60 backdrop-blur-[2px]" onClick={onClose} />
      <div className="animate-in fade-in zoom-in-[0.98] relative w-full max-w-xl overflow-hidden rounded-[16px] border border-border bg-popover text-popover-foreground shadow-lift duration-150">
        <form onSubmit={(e) => { e.preventDefault(); choose(activeIndex); }} className="flex items-center gap-2.5 border-b border-border px-4">
          <Search className="size-4 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((i) => (results.length ? (i + 1) % results.length : 0));
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
              }
            }}
            placeholder="Search pages, actions or complaints…"
            className="h-12 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted-foreground/70"
            aria-activedescendant={results[activeIndex] ? 'cmd-item-' + activeIndex : undefined}
          />
          <div className="hidden items-center gap-1 sm:flex">
            <span className="kbd">↑</span>
            <span className="kbd">↓</span>
            <span className="kbd">↵</span>
          </div>
          <span className="kbd">Esc</span>
        </form>
        <div className="scrollbar-thin max-h-[52vh] overflow-y-auto p-2" role="listbox">
          {results.map((item, index) => {
            const isActive = index === activeIndex;
            const rowClass = 'flex w-full items-center gap-3 rounded-[8px] px-2.5 py-2 text-left text-[13.5px] transition-colors duration-100 ' + (isActive ? 'bg-muted text-foreground' : 'text-foreground/90');
            const header = index === navCount && item.kind === 'action'
              ? <p key="hdr-actions" className="px-2.5 pb-1.5 pt-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Actions</p>
              : null;
            return (
              <React.Fragment key={item.kind + '-' + item.label}>
                {index === 0 && navCount > 0 ? <p className="px-2.5 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Navigate</p> : null}
                {header}
                <button
                  id={'cmd-item-' + index}
                  role="option"
                  aria-selected={isActive}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(index)}
                  className={rowClass}
                >
                  <span className="text-muted-foreground [&_svg]:size-4 [&_svg]:stroke-[1.8]">{item.kind === 'nav' ? item.icon : <Command className="size-4 stroke-[1.8]" />}</span>
                  <span className="flex-1">{item.label}</span>
                  {item.hint ? <span className="kbd">{item.hint}</span> : null}
                  <CornerDownLeft className={isActive ? 'size-3.5 text-primary' : 'size-3.5 text-muted-foreground/40'} />
                </button>
              </React.Fragment>
            );
          })}
          {results.length === 0 && (
            <p className="px-3 py-8 text-center text-[13px] text-muted-foreground">No matches for “{query}”. Press Enter to search complaints.</p>
          )}
        </div>
        <div className="flex items-center justify-between border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
          <span>Navigate with ↑ ↓ · Enter to open</span>
          <span>{results.length} result{results.length === 1 ? '' : 's'}</span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Bottom nav (customer phones) */
function CustomerBottomNav({ unread }: { unread: number }) {
  const t = useT();
  const items: Array<{ to: string; labelKey: string; icon: React.ReactNode; end?: boolean; center?: boolean }> = [
    { to: '/app/home', labelKey: 'nav.home', icon: <Home />, end: true },
    { to: '/app/shop', labelKey: 'nav.shop', icon: <Store /> },
    { to: '/app/raise', labelKey: 'nav.raise', icon: <PlusCircle />, center: true },
    { to: '/app/complaints', labelKey: 'nav.track', icon: <ClipboardList /> },
    { to: '/app/profile', labelKey: 'nav.profile', icon: <Users /> },
  ];
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-card/95 backdrop-blur-xl md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      aria-label="Primary navigation"
    >
      <ul className="mx-auto flex max-w-lg items-stretch justify-between px-2">
        {items.map((item) => (
          <li key={item.to} className="min-w-0 flex-1">
            <NavLink
              to={item.to}
              end={item.end}
              className={({ isActive }) => cn('relative flex min-h-[56px] flex-col items-center justify-center gap-1 pb-1.5 pt-2 text-[10.5px] font-medium transition-colors duration-150', isActive ? 'text-primary' : 'text-muted-foreground')}
            >
              {({ isActive }) => (
                <>
                  {isActive && !item.center && <span className="absolute left-1/2 top-0 h-[2px] w-8 -translate-x-1/2 rounded-b-full bg-primary" />}
                  {item.center ? (
                    <span className="-mt-6 mb-0.5 flex size-12 items-center justify-center rounded-[14px] bg-primary text-primary-foreground shadow-lift [&_svg]:size-[22px] [&_svg]:stroke-[1.9]">
                      {item.icon}
                    </span>
                  ) : (
                    <span className={cn('relative flex h-7 w-12 items-center justify-center rounded-[10px] transition-colors duration-150 [&_svg]:size-[21px] [&_svg]:stroke-[1.75]', isActive && 'bg-primary/10')}>
                      {item.icon}
                      {item.labelKey === 'nav.track' && unread > 0 && <span className="absolute right-2.5 top-0 size-1.5 rounded-full bg-[hsl(var(--destructive))]" />}
                    </span>
                  )}
                  <span className="truncate">{t(item.labelKey)}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/* ------------------------------------------------------------------ Sidebar */
function SidebarContent({ items, role, unread, orgLabel, rail = false }: { items: NavItem[]; role: Role; unread: number; orgLabel: string; rail?: boolean }) {
  const t = useT();
  const { profile } = useSession();
  const mode = useAppStore((s) => s.mode);
  const liveBackend = useAppStore((s) => s.liveBackend);
  return (
    <>
      <div className={cn('flex h-14 shrink-0 items-center border-b side-border', rail ? 'justify-center lg:justify-start lg:px-5' : 'px-5')}>
        {rail ? (
          <>
            <span className="lg:hidden"><BrandMark size={34} /></span>
            <span className="hidden lg:inline-flex"><Logo /></span>
          </>
        ) : (
          <Logo />
        )}
      </div>

      {/* Account block (hidden on the tablet rail) */}
      <div className={cn('mx-4 mt-4 side-card rounded-[12px] p-3', rail && 'lg:block md:hidden')}>
        <div className="flex items-center gap-2.5">
          <Avatar name={profile?.full_name ?? 'EV'} src={profile?.avatar_url} className="size-9 text-[11px] ring-1 ring-[var(--sidebar-border)]" />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium text-[var(--sidebar-foreground)]">{profile?.full_name}</p>
            <p className="truncate text-[11px] side-muted">{orgLabel}</p>
          </div>
        </div>
        <div className="mt-2.5">
          <span className="side-chip inline-flex items-center gap-1.5 rounded-[6px] px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.08em]">
            <ShieldCheck className="size-3" /> {ROLE_BADGE[role].label}
          </span>
        </div>
      </div>

      <nav className={cn('scrollbar-thin mt-3 flex-1 space-y-0.5 overflow-y-auto pb-4', rail ? 'px-2 lg:px-3' : 'px-3')}>
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            title={t(item.labelKey)}
            className={({ isActive }) =>
              cn('side-link', rail ? 'justify-center px-0 lg:justify-start lg:px-3' : 'px-3', isActive && 'side-link-active')
            }
          >
            <span className="[&_svg]:size-[18px] [&_svg]:stroke-[1.75]">{item.icon}</span>
            <span className={cn('flex-1 truncate', rail && 'hidden lg:inline')}>{t(item.labelKey)}</span>
            {item.labelKey === 'nav.notifications' && unread > 0 && (
              <span className={cn('rounded-[5px] bg-[#C83232] px-1.5 py-0.5 text-[10px] font-semibold text-white', rail && 'hidden lg:inline')}>{unread}</span>
            )}
            {item.labelKey === 'nav.notifications' && unread > 0 && rail && <span className="absolute right-2 top-2 size-1.5 rounded-full bg-[#E15B5B] lg:hidden" />}
          </NavLink>
        ))}
      </nav>

      <div className={cn('shrink-0 border-t side-border p-3.5', rail && 'lg:block md:hidden')}>
        {role === 'customer' ? (
          <Link to="/app/emergency" className="flex items-center gap-3 rounded-[12px] border border-[#C83232]/30 bg-[#C83232]/10 p-3 transition-colors hover:bg-[#C83232]/15">
            <span className="flex size-9 items-center justify-center rounded-[9px] bg-[#C83232]/15 text-[#C83232] dark:bg-[#C83232]/20 dark:text-[#F1A3A3]">
              <LifeBuoy className="size-[18px] stroke-[1.8]" />
            </span>
            <div className="min-w-0">
              <p className="text-[12.5px] font-medium text-[var(--sidebar-foreground)]">{t('common.emergency')}</p>
              <p className="text-[11px] side-muted">24×7 helplines &amp; urgent reporting</p>
            </div>
          </Link>
        ) : (
          <div className="flex items-center gap-3 side-card rounded-[12px] p-3">
            <span className="flex size-9 items-center justify-center rounded-[9px] bg-[var(--sidebar-chip)] text-[var(--sidebar-foreground)]">
              <Sparkles className="size-4 stroke-[1.8]" />
            </span>
            <div className="min-w-0">
              <p className="text-[12.5px] font-medium text-[var(--sidebar-foreground)]">{mode === 'live' ? 'Live workspace' : 'Demo workspace'}</p>
              <p className="text-[11px] side-muted">{mode === 'live' ? (liveBackend === 'supabase' ? 'Firebase Auth · Supabase RLS' : 'Firebase Auth · local workspace') : 'Local seed · Supabase-ready'}</p>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ Notifications */
const NOTIFICATION_ICONS: Record<string, React.ReactNode> = {
  complaint_submitted: <ClipboardList />,
  complaint_acknowledged: <CheckCheck />,
  status_changed: <RefreshCw />,
  inspection_scheduled: <Gauge />,
  new_message: <MessageSquare />,
  repair_estimate: <FileBarChart2 />,
  manufacturer_escalation: <ShieldAlert />,
  warranty_decision: <ShieldCheck />,
  repair_completed: <Sparkles />,
  complaint_resolved: <CheckCheck />,
  feedback_request: <Sparkles />,
  sla_warning: <Gauge />,
  sla_breach: <Siren />,
  account: <Users />,
};

export function NotificationIcon({ kind }: { kind: string }) {
  return <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-border bg-card text-muted-foreground [&_svg]:size-4 [&_svg]:stroke-[1.75]">{NOTIFICATION_ICONS[kind] ?? <Bell className="size-4" />}</span>;
}

export function NotificationList({ notifications, onRead }: { notifications: Notification[]; onRead: (id: string) => void }) {
  const navigate = useNavigate();
  if (notifications.length === 0) {
    return <p className="px-4 py-8 text-center text-[13px] text-muted-foreground">You are all caught up.</p>;
  }
  return (
    <ul className="scrollbar-thin max-h-[420px] divide-y divide-border/70 overflow-y-auto">
      {notifications.map((n) => (
        <li key={n.id}>
          <button
            className={cn('flex w-full items-start gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-muted/50', !n.is_read && 'bg-primary/[0.025]')}
            onClick={() => {
              onRead(n.id);
              if (n.complaint_id) navigate(`/app/complaints/${n.complaint_id}`);
              else navigate('/app/notifications');
            }}
          >
            <NotificationIcon kind={n.kind} />
            <span className="min-w-0 flex-1">
              <span className="flex items-start justify-between gap-2">
                <span className={cn('text-[13px] leading-snug text-foreground', n.is_read ? 'font-normal' : 'font-medium')}>{n.title}</span>
                {!n.is_read && <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />}
              </span>
              <span className="mt-0.5 line-clamp-2 block text-[12px] leading-snug text-muted-foreground">{n.body}</span>
              <span className="mt-1 block text-[11px] text-muted-foreground/80">{timeAgo(n.created_at)}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function NotificationBell() {
  const { db, userId } = useSession();
  const markRead = useAppStore((s) => s.markNotificationRead);
  const markAll = useAppStore((s) => s.markAllNotificationsRead);
  const navigate = useNavigate();
  const mine = db.notifications.filter((n) => n.user_id === userId).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const unread = mine.filter((n) => !n.is_read).length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative size-9" aria-label="Notifications">
          <Bell />
          {unread > 0 && (
            <span className="absolute right-1.5 top-1.5 flex min-w-[15px] items-center justify-center rounded-full bg-[hsl(var(--destructive))] px-1 text-[9px] font-bold leading-4 text-white">{unread > 9 ? '9+' : unread}</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(92vw,380px)]">
        <div className="flex items-center justify-between border-b border-border/80 px-4 py-3">
          <div>
            <p className="font-display text-[14px] font-semibold">Notifications</p>
            <p className="text-[11px] text-muted-foreground">{unread} unread · live updates</p>
          </div>
          <Button variant="ghost" size="sm" onClick={markAll} disabled={unread === 0}>
            <CheckCheck /> Mark all read
          </Button>
        </div>
        <NotificationList notifications={mine.slice(0, 12)} onRead={markRead} />
        <div className="border-t border-border/80 p-2">
          <Button variant="ghost" size="sm" className="w-full" onClick={() => navigate('/app/notifications')}>
            Open notification centre
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function ShellHidden() {
  return <span className="hidden"><UserRound /></span>;
}
