import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { ArrowRight, Mail, MapPin, Menu, Phone, X } from "lucide-react";
import Logo from "./Logo";
import { useAuth } from "../lib/auth";
import { contact } from "../content/site";

const links = [
  ["/programs", "Programs"],
  ["/courses", "Courses"],
  ["/admissions", "Admissions"],
  ["/tuition", "Tuition"],
  ["/about", "About"],
];

export default function PublicLayout() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();
  const { user } = useAuth();
  const portal = user ? `/${user.role}` : "/login";

  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const transparent = pathname === "/" && !scrolled && !open;

  return (
    <div className="site">
      <header className={`site-nav ${transparent ? "is-transparent" : ""}`}>
        <div className="container nav-inner">
          <Logo light={transparent} />
          <nav className={`nav-links ${open ? "open" : ""}`} aria-label="Main">
            {links.map(([to, label]) => (
              <NavLink key={to} to={to}>
                {label}
              </NavLink>
            ))}
            <Link className="btn btn-gold nav-cta" to={portal}>
              {user ? "My portal" : "Student portal"} <ArrowRight size={16} />
            </Link>
          </nav>
          <button className="icon-btn nav-toggle" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open}>
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </header>

      <main>
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="container footer-grid">
          <div>
            <Logo light />
            <p className="footer-tag">Knowledge opens possibilities. Five schools, nine Lebanese campuses and an AI advisor that helps every student plan ahead.</p>
          </div>
          <div>
            <h4>Study</h4>
            <Link to="/programs">Programs</Link>
            <Link to="/courses">Course catalog</Link>
            <Link to="/admissions">Admissions</Link>
            <Link to="/tuition">Tuition & fees</Link>
          </div>
          <div>
            <h4>University</h4>
            <Link to="/about">About LIU</Link>
            <Link to="/about#campuses">Campuses</Link>
            <Link to="/login">Student portal</Link>
          </div>
          <div>
            <h4>Contact</h4>
            <p><Mail size={15} /> {contact.email}</p>
            <p><Phone size={15} /> {contact.phone}</p>
            <p><MapPin size={15} /> {contact.address}</p>
          </div>
        </div>
        <div className="container footer-bottom">
          <span>© {new Date().getFullYear()} LIU · CSCI426 Information System Development project</span>
          <span>Built with React, Node.js, Express & SQLite</span>
        </div>
      </footer>
    </div>
  );
}
