import { useEffect, useRef, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import {
  Bookmark,
  ChevronDown,
  LogOut,
  Map,
  Menu,
  Plus,
  Route,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const iconProps = { size: 18, strokeWidth: 1.75, "aria-hidden": true };

function NavigationLink({ to, end = false, children, icon: Icon, onClick }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
      onClick={onClick}
    >
      {Icon && <Icon {...iconProps} />}
      <span>{children}</span>
    </NavLink>
  );
}

export default function Navbar() {
  const { session, profile, isAdmin, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef(null);
  const accountButtonRef = useRef(null);
  const username = profile?.username || session?.user?.email || "User";

  useEffect(() => {
    if (!accountOpen) return undefined;

    function handlePointerDown(event) {
      if (!accountRef.current?.contains(event.target)) {
        setAccountOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setAccountOpen(false);
        accountButtonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [accountOpen]);

  function closeMenu() {
    setMenuOpen(false);
    setAccountOpen(false);
  }

  return (
    <nav className="navbar" aria-label="Main navigation">
      <div className="navbar-inner">
        <Link to="/" className="brand" onClick={closeMenu}>
          <span className="brand-mark"><Route {...iconProps} /></span>
          <span>Ruta PH</span>
        </Link>

        <button
          type="button"
          className="nav-toggle"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={menuOpen}
          aria-controls="navbar-content"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X {...iconProps} /> : <Menu {...iconProps} />}
        </button>

        <div
          id="navbar-content"
          className={`navbar-content${menuOpen ? " open" : ""}`}
        >
          <div className="navbar-links">
            <NavigationLink to="/" end icon={Map} onClick={closeMenu}>Home</NavigationLink>
            <NavigationLink to="/routes" icon={Route} onClick={closeMenu}>Routes</NavigationLink>
            <NavigationLink to="/people" icon={Users} onClick={closeMenu}>People</NavigationLink>
            {session && (
              <>
                <NavigationLink to="/routes/new" icon={Plus} onClick={closeMenu}>Post a route</NavigationLink>
                <NavigationLink to="/saved" icon={Bookmark} onClick={closeMenu}>Saved</NavigationLink>
              </>
            )}
          </div>

          <div className="navbar-account">
            {session ? (
              <div className="account-menu" ref={accountRef}>
                <button
                  ref={accountButtonRef}
                  type="button"
                  className="account-trigger"
                  aria-label={`Open account menu for ${username}`}
                  aria-expanded={accountOpen}
                  aria-controls="account-dropdown"
                  onClick={() => setAccountOpen((open) => !open)}
                >
                  <span className="avatar" aria-hidden="true">{username.slice(0, 1).toUpperCase()}</span>
                  <ChevronDown {...iconProps} />
                </button>
                <div className="account-dropdown" id="account-dropdown" hidden={!accountOpen}>
                  <NavigationLink to="/profile" onClick={closeMenu}>Profile</NavigationLink>
                  <NavigationLink to="/saved" onClick={closeMenu}>Saved</NavigationLink>
                  {isAdmin && <NavigationLink to="/admin" onClick={closeMenu}>Admin</NavigationLink>}
                  <button
                    type="button"
                    className="dropdown-action"
                    onClick={() => { closeMenu(); logout(); }}
                  >
                    <LogOut {...iconProps} />
                    <span>Log out</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <Link to="/login" className="btn-ghost nav-login" onClick={closeMenu}>Log in</Link>
                <Link to="/register" className="btn nav-register" onClick={closeMenu}>Register</Link>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
