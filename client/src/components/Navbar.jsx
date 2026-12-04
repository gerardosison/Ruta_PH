import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  Bookmark,
  BookOpen,
  ChevronDown,
  FileWarning,
  LayoutDashboard,
  LocateFixed,
  LogIn,
  LogOut,
  Map,
  MoreHorizontal,
  PanelLeftClose,
  Plus,
  Route,
  Settings,
  Truck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import NotificationMenu from "./NotificationMenu";
import Avatar from "./Avatar";
import BrandLogo from "./BrandLogo";
import ConfirmDialog from "./ConfirmDialog";

const iconProps = { size: 18, strokeWidth: 1.75, "aria-hidden": true };
const adminLinks = [
  { to: "/admin", label: "Dashboard", Icon: LayoutDashboard, end: true },
  { to: "/admin/reports", label: "Reports", Icon: FileWarning },
  { to: "/admin/content", label: "Content", Icon: Route },
  { to: "/admin/users", label: "Users", Icon: Users },
  { to: "/admin/transport-types", label: "Transport types", Icon: Truck },
  { to: "/admin/ai-usage", label: "AI usage", Icon: Activity },
  { to: "/settings", label: "Admin settings", Icon: Settings },
];

function NavItem({ to, label, Icon, onClick, end = false, className = "", collapsed = false }) {
  return (
    <NavLink
      to={to}
      end={end}
      title={collapsed ? label : undefined}
      aria-label={label}
      className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}${className ? ` ${className}` : ""}`}
      onClick={onClick}
    >
      <Icon {...iconProps} />
      <span className="sidebar-label">{label}</span>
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

function MoreItem({ to, label, Icon, onClick, end = false }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => `more-sheet-link${isActive ? " active" : ""}`}
      aria-label={label}
      onClick={onClick}
    >
      <Icon {...iconProps} />
      <span>{label}</span>
    </NavLink>
  );
}

function isTextEntryFocused() {
  return document.activeElement?.matches(
    "input, textarea, select, [contenteditable='true']"
  );
}

export default function Navbar({ children }) {
  const { session, profile, isAdmin, logout } = useAuth();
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
  const [moreOpen, setMoreOpen] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [desktopAdminOpen, setDesktopAdminOpen] = useState(true);
  const [mobileAdminOpen, setMobileAdminOpen] = useState(false);
  const sidebarRef = useRef(null);
  const moreSheetRef = useRef(null);
  const moreButtonRef = useRef(null);
  const moreCloseRef = useRef(null);
  const logoutReturnFocusRef = useRef(null);
  const wasMoreOpenRef = useRef(false);
  const restoreMoreFocusRef = useRef(true);
  const username = profile?.username || "User";
  const isMapPage = location.pathname === "/" ||
    location.pathname === "/search" ||
    location.pathname === "/locate" ||
    (/^\/routes\/[^/]+$/.test(location.pathname) && location.pathname !== "/routes/new");

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = (event) => {
      setMobile(event.matches);
      if (!event.matches) setMoreOpen(false);
    };
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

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
    if (!moreOpen) {
      if (wasMoreOpenRef.current) {
        if (restoreMoreFocusRef.current) moreButtonRef.current?.focus();
        wasMoreOpenRef.current = false;
        restoreMoreFocusRef.current = true;
      }
      return undefined;
    }

    wasMoreOpenRef.current = true;
    Promise.resolve().then(() => moreCloseRef.current?.focus());

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        restoreMoreFocusRef.current = true;
        setMoreOpen(false);
        return;
      }
      if (event.key !== "Tab" || !moreSheetRef.current) return;
      const focusable = [...moreSheetRef.current.querySelectorAll(
        "a[href], button:not(:disabled), [tabindex]:not([tabindex='-1'])"
      )].filter((element) => element.getClientRects().length > 0);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    function handleOutsidePointer(event) {
      if (moreSheetRef.current?.contains(event.target) || moreButtonRef.current?.contains(event.target)) return;
      restoreMoreFocusRef.current = false;
      setMoreOpen(false);
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handleOutsidePointer);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handleOutsidePointer);
      document.body.style.overflow = previousOverflow;
    };
  }, [moreOpen]);

  function closeMore(restoreFocus = true) {
    restoreMoreFocusRef.current = restoreFocus;
    setMoreOpen(false);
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

  function requestLogout(event, fromMoreSheet = false) {
    logoutReturnFocusRef.current = fromMoreSheet ? moreButtonRef.current : event.currentTarget;
    setLogoutError("");
    setLogoutDialogOpen(true);
    if (fromMoreSheet) closeMore(false);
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
      closeMore(false);
      setLogoutDialogOpen(false);
      navigate("/login", { replace: true, state: { loggedOut: true } });
    } catch (error) {
      setLogoutError(error?.message || "Could not log out. Please try again.");
    } finally {
      setLogoutBusy(false);
    }
  }

  function toggleMore() {
    restoreMoreFocusRef.current = true;
    setMoreOpen((open) => !open);
  }

  function renderAdminLinks(onClick) {
    return adminLinks.map(({ to, label, Icon, end }) => (
      <NavItem key={to} to={to} label={label} Icon={Icon} end={end} onClick={onClick} collapsed={collapsed} />
    ));
  }

  return (
    <div className={`app-shell${collapsed ? " sidebar-collapsed" : ""}${mobile ? " app-mobile" : ""}${keyboardOpen ? " keyboard-open" : ""}`}>
      {moreOpen && <div className="mobile-more-backdrop" aria-hidden="true" />}
      <aside id="app-sidebar" ref={sidebarRef} className="app-sidebar" aria-label="Main navigation">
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
              <small>Commute smarter, together.</small>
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

        <nav className="sidebar-navigation" aria-label="Primary navigation">
          <div className="sidebar-primary-group">
            <NavItem to="/" label="Explore" Icon={Map} end collapsed={collapsed} />
            <NavItem to="/routes" label="Routes" Icon={Route} collapsed={collapsed} />
            {session && <NavItem to="/saved" label="Saved" Icon={Bookmark} collapsed={collapsed} />}
            {session && <NotificationMenu collapsed={collapsed} active={!mobile} />}
            {session && <NavItem to="/people" label="People" Icon={Users} collapsed={collapsed} />}
          </div>

          {session && (
            <NavLink to="/routes/new" className="sidebar-post-action" aria-label="Post a route" title={collapsed ? "Post a route" : undefined}>
              <Plus {...iconProps} />
              <span className="sidebar-label">Post a route</span>
            </NavLink>
          )}

          <div className="sidebar-nav-group">
            <span className="sidebar-group-label">Tools</span>
            <NavItem to="/locate" label="Find a place" Icon={LocateFixed} collapsed={collapsed} />
          </div>

          {isAdmin && (
            <section className="sidebar-nav-group sidebar-admin-group">
              <button
                type="button"
                className="sidebar-group-toggle"
                title={collapsed ? "Admin navigation" : undefined}
                aria-label={desktopAdminOpen ? "Collapse Admin navigation" : "Expand Admin navigation"}
                aria-expanded={desktopAdminOpen}
                aria-controls="desktop-admin-links"
                onClick={() => setDesktopAdminOpen((open) => !open)}
              >
                <LayoutDashboard {...iconProps} />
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
        </nav>

        <footer className="sidebar-footer">
          {session ? (
            <>
              <Link
                to="/profile"
                className="sidebar-user-card"
                title={collapsed ? `Profile: ${username}` : undefined}
                aria-label={`View profile for ${username}`}
              >
                <AccountAvatar profile={profile} />
                <span className="sidebar-account-copy">
                  <strong>{username}</strong>
                  <small>View profile</small>
                </span>
              </Link>
              <NavItem to="/settings" label="Settings" Icon={Settings} collapsed={collapsed} />
              <NavItem to="/rules" label="Rules & Conditions" Icon={BookOpen} collapsed={collapsed} />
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

      <nav className="mobile-tab-bar" aria-label="Main navigation">
        <NavLink to="/" end className={({ isActive }) => `mobile-tab-item${isActive ? " active" : ""}`} aria-label="Explore" title="Explore">
          <Map {...iconProps} /><span>Explore</span>
        </NavLink>
        <NavLink to="/routes" className={({ isActive }) => `mobile-tab-item${isActive ? " active" : ""}`} aria-label="Routes" title="Routes">
          <Route {...iconProps} /><span>Routes</span>
        </NavLink>
        <NavLink to="/routes/new" className={({ isActive }) => `mobile-tab-item mobile-tab-post${isActive ? " active" : ""}`} aria-label="Post a route" title="Post a route">
          <span className="mobile-tab-post-icon"><Plus size={23} strokeWidth={2} aria-hidden="true" /></span>
          <span>Post</span>
        </NavLink>
        <NotificationMenu key={session?.user?.id || "signed-out"} mobile active={Boolean(session && mobile)} />
        <button
          ref={moreButtonRef}
          type="button"
          className={`mobile-tab-item mobile-tab-more${moreOpen ? " active" : ""}`}
          aria-label="More navigation"
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          aria-controls="mobile-more-sheet"
          onClick={toggleMore}
        >
          <MoreHorizontal {...iconProps} />
          <span>More</span>
        </button>
      </nav>

      {moreOpen && (
        <section
          ref={moreSheetRef}
          className="mobile-more-sheet"
          id="mobile-more-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-more-title"
        >
          <header className="mobile-more-header">
            <div className="mobile-more-heading">
              <BrandLogo className="mobile-more-logo" />
              <h2 id="mobile-more-title">More</h2>
            </div>
            <button ref={moreCloseRef} type="button" className="mobile-more-close" aria-label="Close More menu" onClick={() => closeMore()}>
              <X {...iconProps} />
            </button>
          </header>
          {session ? (
            <>
              <Link to="/profile" className="mobile-more-user-card" onClick={() => closeMore()}>
                <AccountAvatar profile={profile} mobile />
                <span><strong>{username}</strong><small>View profile</small></span>
              </Link>
              <nav className="mobile-more-links" aria-label="More destinations">
                <MoreItem to="/saved" label="Saved" Icon={Bookmark} onClick={() => closeMore()} />
                <MoreItem to="/people" label="People" Icon={Users} onClick={() => closeMore()} />
                <MoreItem to="/locate" label="Find a place" Icon={LocateFixed} onClick={() => closeMore()} />
                <MoreItem to="/settings" label="Settings" Icon={Settings} onClick={() => closeMore()} />
                <MoreItem to="/rules" label="Rules & Conditions" Icon={BookOpen} onClick={() => closeMore()} />
                {isAdmin && (
                  <section className="more-admin-group">
                    <button
                      type="button"
                      className="more-sheet-link more-admin-toggle"
                      aria-expanded={mobileAdminOpen}
                      aria-controls="mobile-admin-links"
                      onClick={() => setMobileAdminOpen((open) => !open)}
                    >
                      <LayoutDashboard {...iconProps} />
                      <span>Admin</span>
                      <ChevronDown {...iconProps} className={mobileAdminOpen ? "group-chevron open" : "group-chevron"} />
                    </button>
                    {mobileAdminOpen && (
                      <div className="more-admin-links" id="mobile-admin-links">
                        {adminLinks.map(({ to, label, Icon, end }) => (
                          <MoreItem key={to} to={to} label={label} Icon={Icon} end={end} onClick={() => closeMore()} />
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </nav>
              <button type="button" className="more-sheet-link more-sheet-logout" onClick={(event) => requestLogout(event, true)}>
                <LogOut {...iconProps} /><span>Log out</span>
              </button>
            </>
          ) : (
            <>
              <nav className="mobile-more-links" aria-label="More destinations">
                <MoreItem to="/" label="Explore" Icon={Map} end onClick={() => closeMore()} />
                <MoreItem to="/routes" label="Routes" Icon={Route} onClick={() => closeMore()} />
                <MoreItem to="/locate" label="Find a place" Icon={LocateFixed} onClick={() => closeMore()} />
              </nav>
              <div className="mobile-more-guest-actions">
                <Link to="/login" className="btn btn-secondary" onClick={() => closeMore()}><LogIn {...iconProps} /> Log in</Link>
                <Link to="/register" className="btn" onClick={() => closeMore()}><UserPlus {...iconProps} /> Register</Link>
              </div>
            </>
          )}
        </section>
      )}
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
