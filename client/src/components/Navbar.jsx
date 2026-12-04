import { useEffect, useRef, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import {
  Bookmark,
  CircleUserRound,
  ChevronRight,
  LayoutDashboard,
  LogIn,
  LogOut,
  Map,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Route,
  Settings,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import NotificationMenu from "./NotificationMenu";

const iconProps = { size: 18, strokeWidth: 1.75, "aria-hidden": true };

function NavItem({ to, label, Icon, onClick, end = false }) {
  return (
    <NavLink
      to={to}
      end={end}
      title={label}
      aria-label={label}
      className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}`}
      onClick={onClick}
    >
      <Icon {...iconProps} />
      <span className="sidebar-label">{label}</span>
    </NavLink>
  );
}

function AccountAvatar({ profile }) {
  return profile?.avatar_url ? (
    <img className="sidebar-avatar-image" src={profile.avatar_url} alt="" aria-hidden="true" />
  ) : (
    <span className="sidebar-avatar-fallback" aria-hidden="true">
      <CircleUserRound {...iconProps} />
    </span>
  );
}

export default function Navbar({ children }) {
  const { session, profile, isAdmin, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem("ruta-sidebar-collapsed") === "true"; } catch { return false; }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const sidebarRef = useRef(null);
  const mobileButtonRef = useRef(null);
  const accountRef = useRef(null);
  const accountButtonRef = useRef(null);
  const username = profile?.username || "User";

  useEffect(() => {
    try { localStorage.setItem("ruta-sidebar-collapsed", String(collapsed)); } catch { /* Keep the current page preference only. */ }
  }, [collapsed]);

  useEffect(() => {
    if (!mobileOpen && !accountOpen) return undefined;
    function handlePointerDown(event) {
      if (mobileOpen && !sidebarRef.current?.contains(event.target)) setMobileOpen(false);
      if (accountOpen && !accountRef.current?.contains(event.target)) setAccountOpen(false);
    }
    function handleKeyDown(event) {
      if (event.key !== "Escape") return;
      if (accountOpen) {
        setAccountOpen(false);
        accountButtonRef.current?.focus();
      }
      if (mobileOpen) {
        setMobileOpen(false);
        mobileButtonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileOpen, accountOpen]);

  function closeNavigation() {
    setMobileOpen(false);
    setAccountOpen(false);
  }

  async function signOut() {
    closeNavigation();
    await logout();
  }

  return (
    <div className={`app-shell${collapsed ? " sidebar-collapsed" : ""}${mobileOpen ? " mobile-navigation-open" : ""}`}>
      {mobileOpen && <button type="button" className="sidebar-backdrop" aria-label="Close navigation menu" onClick={closeNavigation} />}
      <aside id="app-sidebar" ref={sidebarRef} className={`app-sidebar${mobileOpen ? " open" : ""}`} aria-label="Main navigation">
        <div className="sidebar-brand-row">
          <Link to="/" className="app-brand" aria-label="Ruta PH home" onClick={closeNavigation}>
            <span className="app-brand-mark"><Route {...iconProps} /></span>
            <span className="sidebar-brand-copy">
              <strong>Ruta PH</strong>
              <small>People. Routes. A Brighter PH.</small>
            </span>
          </Link>
          <button
            type="button"
            className="sidebar-toggle desktop-sidebar-toggle"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            aria-controls="app-sidebar"
            onClick={() => setCollapsed((current) => !current)}
          >
            {collapsed ? <PanelLeftOpen {...iconProps} /> : <PanelLeftClose {...iconProps} />}
          </button>
          <button
            type="button"
            ref={mobileButtonRef}
            className="sidebar-toggle mobile-sidebar-toggle"
            aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={mobileOpen}
            aria-controls="app-sidebar"
            onClick={() => setMobileOpen((open) => !open)}
          >
            {mobileOpen ? <X {...iconProps} /> : <Menu {...iconProps} />}
          </button>
        </div>

        <nav className="sidebar-navigation">
          <NavItem to="/" label="Home" Icon={Map} end onClick={closeNavigation} />
          <NavItem to="/routes" label="Routes" Icon={Route} onClick={closeNavigation} />
          <NavItem to="/people" label="People" Icon={Users} onClick={closeNavigation} />
          {session && <>
            <NavItem to="/routes/new" label="Post a route" Icon={Plus} onClick={closeNavigation} />
            <NavItem to="/saved" label="Saved" Icon={Bookmark} onClick={closeNavigation} />
            <NotificationMenu collapsed={collapsed} />
            <NavItem to="/settings" label="Settings" Icon={Settings} onClick={closeNavigation} />
          </>}
          {isAdmin && <NavItem to="/admin" label="Admin" Icon={LayoutDashboard} onClick={closeNavigation} />}
        </nav>

        <div className="sidebar-footer">
          {session ? (
            <div className="account-menu" ref={accountRef}>
              <button
                ref={accountButtonRef}
                type="button"
                className="account-trigger sidebar-account-card"
                title={`Profile: ${username}`}
                aria-label={`Open profile menu for ${username}`}
                aria-expanded={accountOpen}
                aria-controls="account-dropdown"
                onClick={() => setAccountOpen((open) => !open)}
              >
                <AccountAvatar profile={profile} />
                <span className="sidebar-account-copy">
                  <strong>{profile?.full_name || username}</strong>
                  <small>{isAdmin ? "Admin" : "Commuter"}</small>
                  <span className="sidebar-online"><i aria-hidden="true" />Online</span>
                </span>
                <ChevronRight {...iconProps} className="account-chevron" />
              </button>
              {accountOpen && (
                <div className="account-dropdown" id="account-dropdown">
                  <Link to="/profile" onClick={closeNavigation}><CircleUserRound {...iconProps} /> My profile</Link>
                  <Link to="/saved" onClick={closeNavigation}><Bookmark {...iconProps} /> Saved routes</Link>
                  <Link to="/settings" onClick={closeNavigation}><Settings {...iconProps} /> Settings</Link>
                  {isAdmin && <Link to="/admin" onClick={closeNavigation}><LayoutDashboard {...iconProps} /> Admin</Link>}
                  <button type="button" className="dropdown-action" onClick={signOut}><LogOut {...iconProps} /><span>Log out</span></button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link to="/login" className="sidebar-link" title="Log in" aria-label="Log in" onClick={closeNavigation}><LogIn {...iconProps} /><span className="sidebar-label">Log in</span></Link>
              <Link to="/register" className="sidebar-link" title="Register" aria-label="Register" onClick={closeNavigation}><UserPlus {...iconProps} /><span className="sidebar-label">Register</span></Link>
            </>
          )}
        </div>
      </aside>
      <div className="app-content">{children}</div>
    </div>
  );
}
