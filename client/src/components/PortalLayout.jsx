import { useEffect, useState } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BookOpen, CalendarDays, ClipboardList, CreditCard, FileText, GraduationCap, LayoutDashboard,
  KeyRound, LogOut, UserPlus, Megaphone, Menu, NotebookPen, Settings, Sparkles, UserRound, Users, X, Layers, Globe,
} from "lucide-react";
import Logo from "./Logo";
import { Avatar, Spinner } from "./ui";
import { useAuth } from "../lib/auth";

const NAV = {
  student: [
    { title: "Overview", items: [["/student", "Dashboard", LayoutDashboard], ["/student/advisor", "AI Advisor", Sparkles]] },
    { title: "Academics", items: [
      ["/student/registration", "Registration", NotebookPen],
      ["/student/schedule", "My schedule", CalendarDays],
      ["/student/grades", "Grades & transcript", GraduationCap],
      ["/student/degree", "Degree progress", BookOpen],
    ] },
    { title: "Services", items: [
      ["/student/finance", "Finance", CreditCard],
      ["/student/requests", "Requests", ClipboardList],
      ["/student/profile", "Profile", UserRound],
    ] },
  ],
  admin: [
    { title: "Overview", items: [["/admin", "Dashboard", LayoutDashboard]] },
    { title: "Academics", items: [
      ["/admin/students", "Students", Users],
      ["/admin/courses", "Courses", BookOpen],
      ["/admin/sections", "Sections", Layers],
      ["/admin/gradebook", "Gradebook", GraduationCap],
    ] },
    { title: "Operations", items: [
      ["/admin/applications", "Applications", UserPlus],
      ["/admin/requests", "Requests", ClipboardList],
      ["/admin/finance", "Finance", CreditCard],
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

  const name = `${user.firstName} ${user.lastName}`;
  const signOut = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className={`portal ${open ? "nav-open" : ""}`}>
      <aside className="sidebar">
        <div className="sidebar-top">
          <Logo light to={`/${role}`} subtitle={role === "admin" ? "Administration" : "Student portal"} />
          <button className="icon-btn sidebar-close" onClick={() => setOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>
        <nav aria-label="Portal">
          {NAV[role].map((group) => (
            <div key={group.title} className="nav-group">
              <p>{group.title}</p>
              {group.items.map(([to, label, Icon]) => (
                <NavLink key={to} to={to} end={to === `/${role}`}>
                  <Icon size={18} /> {label}
                  {label === "AI Advisor" && <span className="nav-new">AI</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <Link to="/"><Globe size={18} /> University website</Link>
          {role === "admin" && <Link to="/change-password"><KeyRound size={18} /> Change password</Link>}
          <button onClick={signOut}><LogOut size={18} /> Sign out</button>
        </div>
      </aside>
      <div className="scrim" onClick={() => setOpen(false)} />

      <div className="portal-main">
        <header className="topbar">
          <button className="icon-btn menu-btn" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu />
          </button>
          <div className="topbar-title">
            <FileText size={16} /> {role === "admin" ? "Registrar & Finance Office" : "Student services"}
          </div>
          <div className="topbar-user">
            <div className="who">
              <strong>{name}</strong>
              <small>{user.email}</small>
            </div>
            <Avatar name={name} />
          </div>
        </header>
        <main className="portal-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
