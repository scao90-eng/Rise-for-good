'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from '@/lib/actions/auth';

type Item = { href: string; label: string; ico: string; admin?: boolean; cnt?: number };

export default function Sidebar({ nome, ruolo, isAdmin, scadute, daFirmare }: { nome: string; ruolo: string; isAdmin: boolean; scadute: number; daFirmare: number }) {
  const pathname = usePathname();
  useEffect(() => {
    document.querySelector('.side-item.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [pathname]);

  const nav: { sec: string; items: Item[] }[] = [
    { sec: 'Ogni giorno', items: [
      { href: '/oggi', label: 'Oggi', ico: '☀', admin: true },
      { href: '/studentesse', label: 'Iscritti', ico: '❀' },
      { href: '/pagamenti', label: 'Pagamenti', ico: '◷', admin: true, cnt: scadute },
      { href: '/link', label: 'Link di iscrizione', ico: '⟡' },
      { href: '/documenti', label: 'Documenti e firme', ico: '✎', cnt: daFirmare },
    ] },
    { sec: 'Amministrazione', items: [
      { href: '/fatture', label: 'Fatture', ico: '▤', admin: true },
      { href: '/conti', label: 'Conto economico', ico: '€', admin: true },
      { href: '/assistente', label: 'Assistente Claude', ico: '✦', admin: true },
    ] },
    { sec: 'Configurazione', items: [
      { href: '/percorsi', label: 'Attività e percorsi', ico: '◈', admin: true },
      { href: '/impostazioni', label: 'Società e team', ico: '⚙', admin: true },
    ] },
  ];

  const initials = nome.split(/\s|@/).filter(Boolean).map((p) => p[0]).join('').slice(0, 2).toUpperCase() || 'L';
  return (
    <aside className="side">
      <div className="side-brand">
        <span className="side-word">Rise for Good</span>
        <small>LUCE · Bootcamp · Gestionale</small>
      </div>
      <form className="side-search" action="/studentesse" role="search">
        <input name="q" type="search" placeholder="Cerca persona…" aria-label="Cerca persona" />
      </form>
      <nav aria-label="Navigazione principale">
        {nav.map((g) => {
          const items = g.items.filter((i) => isAdmin || !i.admin);
          if (!items.length) return null;
          return (
            <div key={g.sec}>
              <div className="side-sec">{g.sec}</div>
              {items.map((i) => (
                <Link key={i.href} href={i.href} className={`side-item${pathname.startsWith(i.href) ? ' on' : ''}`}>
                  <span className="ico" aria-hidden>{i.ico}</span>{i.label}
                  {!!i.cnt && <span className="cnt">{i.cnt}</span>}
                </Link>
              ))}
            </div>
          );
        })}
      </nav>
      <div className="side-foot">
        <div className="avatar">{initials}</div>
        <div className="side-foot-id"><b>{nome}</b><small>{ruolo === 'admin' ? 'Amministrazione' : 'Collaboratore'}</small></div>
        <form action={signOut}><button className="side-out" type="submit">Esci</button></form>
      </div>
    </aside>
  );
}
