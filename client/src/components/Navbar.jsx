import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  Bookmark,
  BookOpen,
  ChevronDown,
  FileText,
  FileWarning,
  LayoutDashboard,
  LocateFixed,
  LogIn,
  LogOut,
  Map,
  PanelLeftClose,
  Plus,
  Route,
  Settings,
  ShieldCheck,
  Truck,
  UserPlus,
  Users,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import NotificationMenu from "./NotificationMenu";
import Avatar from "./Avatar";
import BrandLogo from "./BrandLogo";
import ConfirmDialog from "./ConfirmDialog";
import ContributorBadge from "./ContributorBadge";

const iconProps = { size: 18, strokeWidth: 1.75, "aria-hidden": true };
const navLinks = [
  { to: "/", label: "Explore", Icon: Map, end: true, section: "primary" },
  { to: "/routes", label: "Routes", Icon: Route, section: "primary" },
  { to: "/saved", label: "Saved", Icon: Bookmark, requiresSession: true, section: "primary" },
  { to: "/people", label: "People", Icon: Users, requiresSession: true, section: "primary" },
  { to: "/locate", label: "Find a place", Icon: LocateFixed, section: "tools" },
  { to: "/settings", label: "Settings", Icon: Settings, requiresSession: true, section: "footer" },
  { to: "/rules", label: "Rules & Conditions", Icon: BookOpen, section: "footer" },
];
const adminLinks = [
  { to: "/admin", label: "Dashboard", Icon: LayoutDashboard, end: true },
  { to: "/admin/reports", label: "Reports", Icon: FileWarning },
  { to: "/admin/content", label: "Content", Icon: FileText },
  { to: "/admin/users", label: "Users", Icon: Users },
  { to: "/admin/ai-usage", label: "AI usage", Icon: Activity },
  { to: "/admin/transport-types", label: "Transport types", Icon: Truck },
];

function NavItem({
  to,
  label,
  Icon,
  onClick,
  end = false,
  className = "",
  collapsed = false,
  mobile = false,
  badge,
  badgeError = false,
}) {
  const title = collapsed
    ? badgeError ? `${label}: count unavailable` : badge != null ? `${label}: ${badge} open reports` : label
    : undefined;
  const accessibleLabel = badgeError
    ? `${label}, open report count unavailable`
    : badge != null
      ? `${label}, ${badge} open reports`
      : label;
  return (
    <NavLink
      to={to}
      end={end}
      title={title}
      aria-label={accessibleLabel}
      className={({ isActive }) => `${mobile ? "mobile-nav-link" : "sidebar-link"}${isActive ? " active" : ""}${className ? ` ${className}` : ""}`}
      onClick={onClick}
    >
      <Icon {...iconProps} />
      <span className={mobile ? "mobile-nav-label" : "sidebar-label"}>{label}</span>
      {badgeError && <span className={mobile ? "mobile-nav-count mobile-nav-count-error" : "sidebar-nav-count sidebar-nav-count-error"} aria-label="Could not load open reports count">!</span>}
      {badge != null && !badgeError && <span className={mobile ? "mobile-nav-count" : "sidebar-nav-count"} aria-label={`${badge} open reports`}>{badge > 99 ? "99+" : badge}</span>}
    </NavLink>
  );
}

function AccountAvatar({ profile, mobile = false }) {
  return (
    <Avatar
      src={profile?.avatar_url}
      name={profile?.full_name || profile?.username || "User"}
      className={mobile ? "mobile-user-avatar" : "sidebar-avatar-image"}
      fallbackClassName={mobile ? "mobile-user-avatar mobile-user-avatar-fallback" : "sidebar-avatar-fallback"}
    />
  );
}

function isTextEntryFocused() {
  return document.activeElement?.matches(
    "input, textarea, select, [contenteditable='true']"
  );
}

export default function Navbar({ children }) {
  const { session, profile, isAdmin, loading: authLoading, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(() => {
    try {
      const saved = localStorage.getItem("ruta-sidebar-collapsed-preference");
      if (saved !== null) return saved === "true";
    } catch {
      // Use the responsive default if storage is unavailable.
    }
    return false;
  });
  const [mobile, setMobile] = useState(() => window.matchMedia("(max-width: 767px)").matches);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileTabsHidden, setMobileTabsHidden] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [desktopAdminState, setDesktopAdminState] = useState(() => ({
    pathname: location.pathname,
    open: location.pathname.startsWith("/admin"),
  }));
  const [mobileAdminState, setMobileAdminState] = useState(() => ({
    pathname: location.pathname,
    open: location.pathname.startsWith("/admin"),
  }));
  const [openReports, setOpenReports] = useState({ count: null, error: "" });
  const sidebarNavRef = useRef(null);
  const mobileMenuRef = useRef(null);
  const mobileMenuButtonRef = useRef(null);
  const logoutReturnFocusRef = useRef(null);
  const wasMobileMenuOpenRef = useRef(false);
  const restoreMobileMenuFocusRef = useRef(true);
  const previousPathRef = useRef(location.pathname);
  const username = profile?.username || "User";
  const isAdminRoute = location.pathname.startsWith("/admin");
  const showAdmin = !authLoading && isAdmin;
  const desktopAdminOpen = desktopAdminState.pathname === location.pathname
    ? desktopAdminState.open
    : isAdminRoute;
  const mobileAdminOpen = mobileAdminState.pathname === location.pathname
    ? mobileAdminState.open
    : isAdminRoute;
  const reportBadge = openReports.error ? undefined : openReports.count;
  const ownProfilePath = username !== "User" && location.pathname === `/u/${encodeURIComponent(username)}`;
  const profileActive = location.pathname === "/profile" || ownProfilePath;
  const isMapPage = location.pathname === "/" ||
    location.pathname === "/search" ||
    location.pathname === "/locate" ||
    (/^\/routes\/[^/]+$/.test(location.pathname) && location.pathname !== "/routes/new");

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = (event) => {
      setMobile(event.matches);
      if (!event.matches) {
        restoreMobileMenuFocusRef.current = false;
        setMobileMenuOpen(false);
      }
    };
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!mobile || isMapPage) {
      Promise.resolve().then(() => {
        if (!cancelled) setMobileTabsHidden(false);
      });
      return () => { cancelled = true; };
    }

    let previousScrollY = window.scrollY;
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      if (currentScrollY <= 8) {
        setMobileTabsHidden(false);
        previousScrollY = currentScrollY;
      } else if (currentScrollY > previousScrollY + 4) {
        setMobileTabsHidden(true);
        previousScrollY = currentScrollY;
      } else if (currentScrollY < previousScrollY - 4) {
        setMobileTabsHidden(false);
        previousScrollY = currentScrollY;
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    Promise.resolve().then(() => {
      if (!cancelled) setMobileTabsHidden(false);
    });
    return () => {
      cancelled = true;
      window.removeEventListener("scroll", handleScroll);
    };
  }, [isMapPage, location.pathname, mobile]);

  useEffect(() => {
    if (previousPathRef.current === location.pathname) return undefined;
    previousPathRef.current = location.pathname;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        restoreMobileMenuFocusRef.current = true;
        setMobileMenuOpen(false);
      }
    });
    return () => { cancelled = true; };
  }, [location.pathname]);

  // Always start the sidebar list from the top after navigating, so Explore
  // (and the Admin group) are never left scrolled out of view.
  useEffect(() => {
    sidebarNavRef.current?.scrollTo?.({ top: 0 });
  }, [location.pathname]);

  useEffect(() => {
    if (authLoading || !isAdmin) return undefined;
    let cancelled = false;
    const loadOpenReports = () => {
      api("/admin/reports/count")
        .then((stats) => {
          if (!cancelled) setOpenReports({ count: stats.count ?? 0, error: "" });
        })
        .catch((error) => {
          if (!cancelled) setOpenReports({ count: null, error: error.message });
        });
    };
    Promise.resolve().then(loadOpenReports);

    const refresh = () => {
      if (document.visibilityState === "visible") loadOpenReports();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("ruta-admin-reports-updated", loadOpenReports);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("ruta-admin-reports-updated", loadOpenReports);
    };
  }, [authLoading, isAdmin]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return undefined;
    const updateKeyboardState = () => {
      const keyboardHeight = window.innerHeight - viewport.height;
      setKeyboardOpen(
        window.matchMedia("(max-width: 767px)").matches &&
        isTextEntryFocused() &&
        keyboardHeight > 120
      );
    };
    Promise.resolve().then(updateKeyboardState);
    viewport.addEventListener("resize", updateKeyboardState);
    viewport.addEventListener("scroll", updateKeyboardState);
    document.addEventListener("focusin", updateKeyboardState);
    document.addEventListener("focusout", updateKeyboardState);
    return () => {
      viewport.removeEventListener("resize", updateKeyboardState);
      viewport.removeEventListener("scroll", updateKeyboardState);
      document.removeEventListener("focusin", updateKeyboardState);
      document.removeEventListener("focusout", updateKeyboardState);
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) {
      if (wasMobileMenuOpenRef.current) {
        if (restoreMobileMenuFocusRef.current) mobileMenuButtonRef.current?.focus();
        wasMobileMenuOpenRef.current = false;
        restoreMobileMenuFocusRef.current = true;
      }
      return undefined;
    }

    wasMobileMenuOpenRef.current = true;
    Promise.resolve().then(() => {
      mobileMenuRef.current?.querySelector("a[href], button:not(:disabled)")?.focus();
    });

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMobileMenu();
        return;
      }
      if (event.key !== "Tab" || !mobileMenuRef.current) return;
      const focusable = [...mobileMenuRef.current.querySelectorAll(
        "a[href], button:not(:disabled), [tabindex]:not([tabindex='-1'])"
      )].filter((element) => element.getClientRects().length > 0);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (
        document.activeElement === first ||
        !mobileMenuRef.current.contains(document.activeElement)
      )) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (
        document.activeElement === last ||
        !mobileMenuRef.current.contains(document.activeElement)
      )) {
        event.preventDefault();
        first.focus();
      }
    }

    function handleOutsidePointer(event) {
      if (mobileMenuRef.current?.contains(event.target) || mobileMenuButtonRef.current?.contains(event.target)) return;
      closeMobileMenu();
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handleOutsidePointer);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handleOutsidePointer);
    };
  }, [mobileMenuOpen]);

  function closeMobileMenu(restoreFocus = true) {
    restoreMobileMenuFocusRef.current = restoreFocus;
    setMobileMenuOpen(false);
  }

  function toggleSidebar() {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem("ruta-sidebar-collapsed-preference", String(next));
    } catch {
      // Keep the current preference for this page session.
    }
  }

  function requestLogout(event, fromMobileMenu = false) {
    logoutReturnFocusRef.current = fromMobileMenu ? mobileMenuButtonRef.current : event.currentTarget;
    setLogoutError("");
    setLogoutDialogOpen(true);
    if (fromMobileMenu) closeMobileMenu(false);
  }

  function cancelLogout() {
    setLogoutError("");
    setLogoutDialogOpen(false);
  }

  async function confirmLogout() {
    if (logoutBusy) return;
    setLogoutBusy(true);
    setLogoutError("");
    try {
      await logout();
      closeMobileMenu(false);
      setLogoutDialogOpen(false);
      navigate("/login", { replace: true, state: { loggedOut: true } });
    } catch (error) {
      setLogoutError(error?.message || "Could not log out. Please try again.");
    } finally {
      setLogoutBusy(false);
    }
  }

  function toggleMobileMenu() {
    restoreMobileMenuFocusRef.current = true;
    setMobileMenuOpen((open) => !open);
  }

  function toggleDesktopAdmin() {
    setDesktopAdminState({ pathname: location.pathname, open: !desktopAdminOpen });
  }

  function toggleMobileAdmin() {
    setMobileAdminState({ pathname: location.pathname, open: !mobileAdminOpen });
  }

  function renderAdminLinks(onClick) {
    return adminLinks.map(({ to, label, Icon, end }) => (
      <NavItem
        key={to}
        to={to}
        label={label}
        Icon={Icon}
        end={end}
        onClick={onClick}
        collapsed={collapsed}
        mobile={onClick != null}
        badge={to === "/admin/reports" ? reportBadge : undefined}
        badgeError={to === "/admin/reports" && Boolean(openReports.error)}
      />
    ));
  }

  return (
    <div className={`app-shell${collapsed ? " sidebar-collapsed" : ""}${mobile ? " app-mobile" : ""}${keyboardOpen ? " keyboard-open" : ""}`}>
      <header className={`mobile-topbar${mobileTabsHidden && !isMapPage ? " tabs-hidden" : ""}${isMapPage ? " map-page" : ""}`}>
        <div className="mobile-topbar-row">
          <Link to="/" className="mobile-topbar-brand" aria-label="Ruta PH home">
            <BrandLogo className="mobile-topbar-logo" />
            <strong>Ruta PH</strong>
          </Link>
          <span className="mobile-topbar-spacer" aria-hidden="true" />
          {session ? (
            <div className="mobile-topbar-actions">
              <NotificationMenu key={session.user?.id || "signed-in"} mobile active={mobile} />
              <NavLink to="/routes/new" className="mobile-topbar-post" aria-label="Post a route" title="Post a route">
                <Plus size={20} strokeWidth={1.75} aria-hidden="true" />
              </NavLink>
              <button
                ref={mobileMenuButtonRef}
                type="button"
                className="mobile-topbar-avatar-button"
                aria-label={mobileMenuOpen ? "Close account and navigation menu" : "Open account and navigation menu"}
                aria-haspopup="dialog"
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-nav-panel"
                onClick={toggleMobileMenu}
              >
                <AccountAvatar profile={profile} mobile />
              </button>
            </div>
          ) : (
            <div className="mobile-topbar-guest-actions">
              <Link to="/login" className="mobile-topbar-login">Log in</Link>
              <Link to="/register" className="mobile-topbar-register">Register</Link>
            </div>
          )}
        </div>
        <nav className="mobile-primary-tabs" aria-label="Primary navigation">
          {navLinks
            .filter(({ section, requiresSession }) => section === "primary" && (!requiresSession || session))
            .map(({ to, label, Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => `mobile-tab-link${isActive ? " active" : ""}`}
                aria-label={label}
              >
                <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
        </nav>
      </header>
      <aside id="app-sidebar" className="app-sidebar" aria-label="Sidebar navigation">
        <div className="sidebar-brand-row">
          <Link
            to="/"
            className="app-brand"
            aria-label={collapsed ? "Expand sidebar" : "Ruta PH home"}
            title={collapsed ? "Expand sidebar" : undefined}
            onClick={(event) => {
              if (collapsed) {
                event.preventDefault();
                toggleSidebar();
              }
            }}
          >
            <span className="app-brand-mark"><BrandLogo /></span>

            <span className="sidebar-brand-copy">
              <strong>Ruta PH</strong>
              <small>Commute smarter.</small>
            </span>
          </Link>
          {!collapsed && (
            <button
              type="button"
              className="sidebar-toggle desktop-sidebar-toggle"
              aria-label="Collapse sidebar"
              aria-expanded="true"
              aria-controls="app-sidebar"
              onClick={toggleSidebar}
            >
              <PanelLeftClose {...iconProps} />
            </button>
          )}
        </div>

        <nav ref={sidebarNavRef} className="sidebar-navigation" aria-label="Primary navigation">
          {/* Admin group: first item in the sidebar (admins only) */}
          {showAdmin && (
            <section className="sidebar-nav-group sidebar-admin-group">
              <button
                type="button"
                className={`sidebar-group-toggle${isAdminRoute ? " active" : ""}`}
                title={collapsed ? "Admin navigation" : undefined}
                aria-label={desktopAdminOpen ? "Collapse Admin navigation" : "Expand Admin navigation"}
                aria-expanded={desktopAdminOpen}
                aria-controls="desktop-admin-links"
                onClick={toggleDesktopAdmin}
              >
                <ShieldCheck {...iconProps} />
                <span className="sidebar-group-label">Admin</span>
                <ChevronDown {...iconProps} className={desktopAdminOpen ? "group-chevron open" : "group-chevron"} />
              </button>
              {desktopAdminOpen && (
                <div className="sidebar-admin-links" id="desktop-admin-links">
                  {renderAdminLinks()}
                </div>
              )}
            </section>
          )}

          <div className="sidebar-primary-group">
            {navLinks.filter((item) => item.section === "primary" && (!item.requiresSession || session)).map(({ to, label, Icon, end }) => (
              <NavItem key={to} to={to} label={label} Icon={Icon} end={end} collapsed={collapsed} />
            ))}
            {session && <NotificationMenu collapsed={collapsed} active={!mobile} />}
          </div>

          {session && (
            <NavLink to="/routes/new" className="sidebar-post-action" aria-label="Post a route" title={collapsed ? "Post a route" : undefined}>
              <Plus {...iconProps} />
              <span className="sidebar-label">Post a route</span>
            </NavLink>
          )}

          <div className="sidebar-nav-group">
            <span className="sidebar-group-label">Tools</span>
            {navLinks.filter((item) => item.section === "tools").map(({ to, label, Icon, end }) => (
              <NavItem key={to} to={to} label={label} Icon={Icon} end={end} collapsed={collapsed} />
            ))}
          </div>
        </nav>

        <footer className="sidebar-footer">
          {session ? (
            <>
              <Link
                to="/profile"
                className={`sidebar-user-card${profileActive ? " active" : ""}`}
                title={collapsed ? `Profile: ${username}` : undefined}
                aria-label={`View profile for ${username}`}
                aria-current={profileActive ? "page" : undefined}
              >
                <AccountAvatar profile={profile} />
                <span className="sidebar-account-copy">
                  <strong className="user-card-name">{username}<ContributorBadge level={profile?.contributor_level} size="sm" /></strong>
                  <small>View profile</small>
                </span>
              </Link>
              {navLinks.filter((item) => item.section === "footer").map(({ to, label, Icon, end }) => (
                <NavItem key={to} to={to} label={label} Icon={Icon} end={end} collapsed={collapsed} />
              ))}
              <button type="button" className="sidebar-link sidebar-logout" aria-label="Log out" title={collapsed ? "Log out" : undefined} onClick={requestLogout}>
                <LogOut {...iconProps} />
                <span className="sidebar-label">Log out</span>
              </button>
            </>
          ) : (
            <div className="sidebar-guest-actions">
              <Link to="/login" className="btn btn-secondary" title={collapsed ? "Log in" : undefined}><LogIn {...iconProps} /> Log in</Link>
              <Link to="/register" className="btn" title={collapsed ? "Register" : undefined}><UserPlus {...iconProps} /> Register</Link>
            </div>
          )}
        </footer>
      </aside>

      <div className={`app-content${isMapPage ? " app-content-map" : ""}`}>{children}</div>

      <div className={`mobile-nav-layer${mobileMenuOpen ? " open" : ""}`} aria-hidden={!mobileMenuOpen} inert={!mobileMenuOpen}>
        <button
          type="button"
          className="mobile-nav-backdrop"
          aria-label="Close navigation menu"
          tabIndex={-1}
          onClick={() => closeMobileMenu()}
        />
        <nav
          ref={mobileMenuRef}
          className="mobile-nav-panel"
          id="mobile-nav-panel"
          aria-label="Account and app menu"
          aria-modal="true"
          role="dialog"
        >
          <Link
            to="/profile"
            className={`mobile-nav-user${profileActive ? " active" : ""}`}
            aria-current={profileActive ? "page" : undefined}
            onClick={() => closeMobileMenu()}
          >
            <AccountAvatar profile={profile} mobile />
            <span className="mobile-nav-user-copy">
              <strong>{profile?.full_name || username}<ContributorBadge level={profile?.contributor_level} size="sm" /></strong>
              <small>{session?.user?.email || `@${username}`}</small>
            </span>
          </Link>
          <div className="mobile-nav-divider" />
          {showAdmin && (
            <>
              <section className="mobile-nav-admin-group">
                <button
                  type="button"
                  className={`mobile-nav-link mobile-nav-admin-toggle${isAdminRoute ? " active" : ""}`}
                  aria-expanded={mobileAdminOpen}
                  aria-controls="mobile-admin-links"
                  onClick={toggleMobileAdmin}
                >
                  <ShieldCheck {...iconProps} />
                  <span className="mobile-nav-label">Admin</span>
                  <ChevronDown {...iconProps} className={mobileAdminOpen ? "group-chevron open" : "group-chevron"} />
                </button>
                {mobileAdminOpen && (
                  <div className="mobile-nav-admin-links" id="mobile-admin-links">
                    {adminLinks.map(({ to, label, Icon, end }) => (
                      <NavItem
                        key={to}
                        to={to}
                        label={label}
                        Icon={Icon}
                        end={end}
                        mobile
                        onClick={() => closeMobileMenu()}
                        badge={to === "/admin/reports" ? reportBadge : undefined}
                        badgeError={to === "/admin/reports" && Boolean(openReports.error)}
                      />
                    ))}
                  </div>
                )}
              </section>
              <div className="mobile-nav-divider" />
            </>
          )}
          <div className="mobile-nav-links">
            {navLinks.filter(({ section, requiresSession }) => section !== "primary" && (!requiresSession || session)).map(({ to, label, Icon, end }) => (
              <NavItem
                key={to}
                to={to}
                label={label}
                Icon={Icon}
                end={end}
                mobile
                onClick={() => closeMobileMenu()}
              />
            ))}
          </div>
          <div className="mobile-nav-divider" />
          <button type="button" className="mobile-nav-link mobile-nav-logout" onClick={(event) => requestLogout(event, true)}>
            <LogOut {...iconProps} />
            <span className="mobile-nav-label">Log out</span>
          </button>
        </nav>
      </div>
      <ConfirmDialog
        open={logoutDialogOpen}
        title="Are you sure you want to log out?"
        message="You can log back in at any time."
        error={logoutError}
        confirmLabel="Log out"
        busy={logoutBusy}
        returnFocusRef={logoutReturnFocusRef}
        onCancel={cancelLogout}
        onConfirm={confirmLogout}
      />
    </div>
  );
}