import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BookOpen, CalendarDays, ChevronsUpDown, ClipboardList, CreditCard, Globe, GraduationCap, House, KeyRound, Layers,
  LogOut, Megaphone, Menu, NotebookPen, Settings, Sparkles, Target, UserPlus, UserRound, Users, X,
} from "lucide-react";
import Logo from "./Logo";
import { Avatar, Spinner } from "./ui";
import { useAuth } from "../lib/auth";

const NAV = {
  student: [
    { items: [["/student", "Home", House], ["/student/advisor", "AI advisor", Sparkles]] },
    { title: "Studies", items: [
      ["/student/registration", "Registration", NotebookPen],
      ["/student/schedule", "Schedule", CalendarDays],
      ["/student/grades", "Grades", GraduationCap],
      ["/student/degree", "My degree", Target],
    ] },
    { title: "Services", items: [
      ["/student/finance", "Payments", CreditCard],
      ["/student/requests", "Requests", ClipboardList],
    ] },
  ],
  admin: [
    { items: [["/admin", "Home", House], ["/admin/students", "Students", Users]] },
    { title: "To review", items: [
      ["/admin/applications", "Applications", UserPlus],
      ["/admin/requests", "Requests", ClipboardList],
    ] },
    { title: "Teaching", items: [
      ["/admin/courses", "Courses", BookOpen],
      ["/admin/sections", "Sections", Layers],
      ["/admin/gradebook", "Gradebook", GraduationCap],
    ] },
    { title: "Office", items: [
      ["/admin/finance", "Payments", CreditCard],
      ["/admin/announcements", "Announcements", Megaphone],
      ["/admin/settings", "Settings", Settings],
    ] },
  ],
};

export default function PortalLayout({ role }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  if (user === undefined) return <Spinner label="Checking your session…" />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(pathname)}`} replace />;
  if (user.role !== role) return <Navigate to={`/${user.role}`} replace />;
  if (user.mustChangePassword) return <Navigate to="/change-password" replace />;

  const signOut = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className={`portal ${open ? "nav-open" : ""}`}>
      <aside className="sidebar">
        <div className="sidebar-top">
          <Logo to={`/${role}`} subtitle={role === "admin" ? "Administration" : "Student portal"} />
          <button className="icon-btn sidebar-close" onClick={() => setOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>
        <nav aria-label="Portal">
          {NAV[role].map((group, i) => (
            <div key={group.title ?? i} className="nav-group">
              {group.title && <p>{group.title}</p>}
              {group.items.map(([to, label, Icon]) => (
                <NavLink key={to} to={to} end={to === `/${role}`}>
                  <Icon size={19} /> {label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <AccountMenu key={pathname} user={user} role={role} onSignOut={signOut} />
      </aside>
      <div className="scrim" onClick={() => setOpen(false)} />

      <div className="portal-main">
        <header className="topbar">
          <button className="icon-btn" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu />
          </button>
          <Logo to={`/${role}`} subtitle={role === "admin" ? "Administration" : "Student portal"} />
        </header>
        <main className="portal-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

/** The signed-in person, with the things they need rarely: profile, password, public website and sign out. */
function AccountMenu({ user, role, onSignOut }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => (e.type === "keydown" ? e.key === "Escape" : !ref.current?.contains(e.target)) && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  const name = `${user.firstName} ${user.lastName}`;

  return (
    <div className="account" ref={ref}>
      {open && (
        <div className="account-menu">
          {role === "student" && <Link to="/student/profile"><UserRound size={18} /> My profile</Link>}
          {role === "admin" && <Link to="/change-password"><KeyRound size={18} /> Change password</Link>}
          <Link to="/"><Globe size={18} /> University website</Link>
          <button onClick={onSignOut}><LogOut size={18} /> Sign out</button>
        </div>
      )}
      <button className="account-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`Account menu for ${name}`}>
        <Avatar name={name} />
        <span className="grow">
          <strong>{name}</strong>
          <small>{user.email}</small>
        </span>
        <ChevronsUpDown size={16} />
      </button>
    </div>
  );
}
