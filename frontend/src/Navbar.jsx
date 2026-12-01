import { useEffect, useRef, useState } from "react";

// Main tools stay in the bar. Account-related pages live inside the user menu,
// so the bar never gets crowded no matter who is logged in.
export const PRIMARY_LINKS = [
  { path: "/interview", label: "Interview", icon: "🎙️" },
  { path: "/resume", label: "Resume", icon: "📄" },
  { path: "/job-match", label: "Job Match", icon: "🎯" },
  { path: "/roadmap", label: "Roadmap", icon: "🗺️" }
];

function initialOf(name) {
  const s = String(name || "").trim();
  return (s[0] || "U").toUpperCase();
}

export default function Navbar({ user, route, scrolled, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false); // user dropdown
  const [drawerOpen, setDrawerOpen] = useState(false); // mobile menu
  const menuRef = useRef(null);
  const menuBtnRef = useRef(null);
  const drawerBtnRef = useRef(null);

  const accountLinks = [
    { path: "/history", label: "My History", icon: "📊" },
    { path: "/settings", label: "Settings", icon: "⚙️" },
    ...(user?.is_admin ? [{ path: "/admin", label: "Admin", icon: "🛡️" }] : [])
  ];

  // Close everything when the page changes.
  useEffect(() => {
    setMenuOpen(false);
    setDrawerOpen(false);
  }, [route]);

  // Click outside + Escape close the open menu.
  useEffect(() => {
    if (!menuOpen && !drawerOpen) return undefined;

    const onDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      if (menuOpen) {
        setMenuOpen(false);
        menuBtnRef.current?.focus();
      }
      if (drawerOpen) {
        setDrawerOpen(false);
        drawerBtnRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen, drawerOpen]);

  // Leaving the mobile size closes the drawer.
  useEffect(() => {
    const mq = window.matchMedia?.("(min-width: 961px)");
    if (!mq) return undefined;
    const onChange = (e) => e.matches && setDrawerOpen(false);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  const logout = () => {
    setMenuOpen(false);
    setDrawerOpen(false);
    onLogout();
  };

  const linkClass = (path) => (route === path ? "pm-link on" : "pm-link");

  return (
    <header className={`pm-nav ${scrolled ? "scrolled" : ""}`}>
      <div className="pm-bar">
        <a className="brand" href="#/" aria-label="PrepMate AI home">
          <span className="brand-mark">P</span>
          <span>
            PrepMate <i>AI</i>
          </span>
        </a>

        <nav className="pm-links" aria-label="Main navigation">
          <a
            href="#/"
            className={route === "/" || !route ? "pm-link on" : "pm-link"}
            aria-current={route === "/" ? "page" : undefined}
          >
            Home
          </a>
          {PRIMARY_LINKS.map((l) => (
            <a
              key={l.path}
              href={"#" + l.path}
              className={linkClass(l.path)}
              aria-current={route === l.path ? "page" : undefined}
            >
              <span aria-hidden="true">{l.icon}</span>
              {l.label}
            </a>
          ))}
          <a
            href="#/contact"
            className={linkClass("/contact")}
            aria-current={route === "/contact" ? "page" : undefined}
          >
            <span aria-hidden="true">📞</span>
            Contact
          </a>
        </nav>

        <div className="pm-right">
          {user ? (
            <div className="pm-user" ref={menuRef}>
              <button
                type="button"
                ref={menuBtnRef}
                className="pm-user-btn"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label={`Account menu for ${user.name}`}
                onClick={() => setMenuOpen((v) => !v)}
              >
                <span className="pm-avatar" aria-hidden="true">
                  {initialOf(user.name)}
                </span>
                <span className="pm-user-name">{user.name}</span>
                <svg
                  className="pm-chevron"
                  width="12"
                  height="12"
                  viewBox="0 0 12 12"
                  aria-hidden="true"
                >
                  <path
                    d="M2.5 4.5 6 8l3.5-3.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>

              {menuOpen && (
                <div className="pm-menu" role="menu" aria-label="Account">
                  <div className="pm-menu-head">
                    <span className="pm-avatar lg" aria-hidden="true">
                      {initialOf(user.name)}
                    </span>
                    <div>
                      <b>{user.name}</b>
                      <small>{user.email}</small>
                    </div>
                  </div>

                  {accountLinks.map((l) => (
                    <a
                      key={l.path}
                      href={"#" + l.path}
                      role="menuitem"
                      className={route === l.path ? "pm-item on" : "pm-item"}
                    >
                      <span aria-hidden="true">{l.icon}</span>
                      {l.label}
                    </a>
                  ))}

                  <div className="pm-sep" role="separator" />
                  <button
                    type="button"
                    role="menuitem"
                    className="pm-item danger"
                    onClick={logout}
                  >
                    <span aria-hidden="true">↩</span>
                    Logout
                  </button>
                </div>
              )}
            </div>
          ) : (
            <a className="pm-login" href="#/account">
              Login / Sign Up
            </a>
          )}

          <button
            type="button"
            ref={drawerBtnRef}
            className="pm-burger"
            aria-label={drawerOpen ? "Close menu" : "Open menu"}
            aria-expanded={drawerOpen}
            aria-controls="pm-drawer"
            onClick={() => setDrawerOpen((v) => !v)}
          >
            <span className={drawerOpen ? "open" : ""} aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </button>
        </div>
      </div>

      {drawerOpen && (
        <div id="pm-drawer" className="pm-drawer">
          <a href="#/" className={route === "/" ? "pm-d-link on" : "pm-d-link"}>
            <span aria-hidden="true">🏠</span>Home
          </a>
          {PRIMARY_LINKS.map((l) => (
            <a
              key={l.path}
              href={"#" + l.path}
              className={route === l.path ? "pm-d-link on" : "pm-d-link"}
            >
              <span aria-hidden="true">{l.icon}</span>
              {l.label}
            </a>
          ))}
          <a href="#/contact" className={route === "/contact" ? "pm-d-link on" : "pm-d-link"}>
            <span aria-hidden="true">📞</span>Contact
          </a>

          {user ? (
            <>
              <div className="pm-d-sep">
                <span className="pm-avatar" aria-hidden="true">
                  {initialOf(user.name)}
                </span>
                <div>
                  <b>{user.name}</b>
                  <small>{user.email}</small>
                </div>
              </div>
              {accountLinks.map((l) => (
                <a
                  key={l.path}
                  href={"#" + l.path}
                  className={route === l.path ? "pm-d-link on" : "pm-d-link"}
                >
                  <span aria-hidden="true">{l.icon}</span>
                  {l.label}
                </a>
              ))}
              <button
                type="button"
                className="pm-d-link danger"
                onClick={logout}
              >
                <span aria-hidden="true">↩</span>Logout
              </button>
            </>
          ) : null}
        </div>
      )}
    </header>
  );
}
