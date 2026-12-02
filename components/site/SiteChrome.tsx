"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";

export type ChromeLink = { href: string; label: string };
export type ChromeNavItem = ChromeLink & { children?: ChromeLink[] };
export type ChromeFooterGroup = { title?: string; label?: string; links?: ChromeLink[] };
export type ChromeConfig = {
  brandName?: string;
  brandLogo?: string;
  nav?: ChromeNavItem[];
  footerGroups?: ChromeFooterGroup[];
  footerNote?: string;
};

export function SiteHeader({ config, currentPath }: { config: ChromeConfig; currentPath?: string }) {
  const [open, setOpen] = useState(false);
  const nav = config.nav ?? [];
  const logo = config.brandLogo;

  const pathname = usePathname();
  const activePath = pathname ?? currentPath ?? "";
  const isCurrent = (href: string) => {
    if (!activePath) return false;
    const clean = href.split("#")[0].replace(/\/$/, "") || "/";
    const path = activePath.replace(/\/$/, "") || "/";
    return clean === path;
  };

  return (
    <>
      <div className="vr-skip-wrap"><a className="vr-skip" href="#main">
        Skip to the recorder
      </a></div>
      <header className="site-head">
        <div className="container head-in">
          <a className="brand" href="/">
            {logo ? <img src={logo} alt="" width={26} height={26} /> : null}
            <span>{config.brandName ?? "Voice Recorder"}</span>
          </a>
          <nav className="nav" aria-label="Main">
            {nav.map((item) => (
              <a key={item.href} href={item.href} aria-current={isCurrent(item.href) ? "page" : undefined}>
                {item.label}
              </a>
            ))}
          </nav>
          <div className="head-action">
            <a className="btn btn--quiet" href="/#recorder">
              Start recording
            </a>
          </div>
          <button
            type="button"
            className="vr-menu-toggle"
            aria-expanded={open}
            aria-controls="vr-menu"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? "Close" : "Menu"}
          </button>
        </div>
        <div className={`vr-menu${open ? " is-open" : ""}`} id="vr-menu">
          <div className="container">
            {nav.map((item) => (
              <a key={item.href} href={item.href} onClick={() => setOpen(false)}>
                {item.label}
              </a>
            ))}
            <a href="/#recorder" onClick={() => setOpen(false)}>
              Start recording
            </a>
          </div>
        </div>
      </header>
    </>
  );
}

export function SiteFooter({ config }: { config: ChromeConfig }) {
  const groups = config.footerGroups ?? [];
  const logo = config.brandLogo;

  return (
    <footer className="footer">
      <div className="container foot-in">
        <div>
          <p className="vr-foot-brand">
            {logo ? <img src={logo} alt="" width={26} height={26} /> : null}
            <span>{config.brandName ?? "Voice Recorder"}</span>
          </p>
          <p className="vr-foot-note">{config.footerNote ?? ""}</p>
        </div>
        {groups.map((group) => (
          <div key={group.title ?? group.label}>
            <h2 className="vr-foot-title">{group.title ?? group.label}</h2>
            <ul className="vr-foot-list">
              {(group.links ?? []).map((link) => (
                <li key={link.href}>
                  <a href={link.href}>{link.label}</a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="container">
        <p className="vr-small">© {new Date().getFullYear()} {config.brandName ?? "Voice Recorder"}.</p>
      </div>
    </footer>
  );
}
