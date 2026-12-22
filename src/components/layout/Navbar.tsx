import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  History,
  ListChecks,
  LogOut,
  Menu,
  Plus,
  UserRound,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Avatar } from '../ui/Avatar';
import { Logo } from '../ui/Logo';

export function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLSpanElement>(null);
  const [scrolled, setScrolled] = useState(false);

  // Glass nav condenses after scrolling; a hairline progress bar tracks the page.
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const y = window.scrollY;
      setScrolled(y > 14);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const progress = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
      progressRef.current?.style.setProperty('--scroll-progress', progress.toFixed(4));
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [location.pathname]);

  // Close menus after navigating.
  useEffect(() => {
    setMenuOpen(false);
    setUserMenuOpen(false);
  }, [location.pathname, location.search]);

  // Close the user dropdown on outside click or Escape.
  useEffect(() => {
    if (!userMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!userMenuRef.current?.contains(event.target as Node)) setUserMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setUserMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [userMenuOpen]);

  const handleLogout = async () => {
    setUserMenuOpen(false);
    setMenuOpen(false);
    await logout();
    toast.info('You have been logged out.');
    navigate('/');
  };

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `nav__link${isActive ? ' nav__link--active' : ''}`;

  const loginTo = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;
  const registerTo = `/register?next=${encodeURIComponent(location.pathname + location.search)}`;

  return (
    <header className={`nav${scrolled ? ' is-scrolled' : ''}`}>
      <div className="nav__inner container">
        <div className="nav__left">
          <Logo />
          <nav className="nav__links" aria-label="Main navigation">
            <NavLink to="/quizzes" className={navClass} end>
              Discover
            </NavLink>
            {isAuthenticated && (
              <>
                <NavLink to="/quizzes/mine" className={navClass}>
                  My quizzes
                </NavLink>
                <NavLink to="/history" className={navClass}>
                  History
                </NavLink>
              </>
            )}
          </nav>
        </div>

        <div className="nav__right">
          {isAuthenticated && user ? (
            <>
              <Link to="/quizzes/new" className="btn btn-primary btn-sm nav__create">
                <Plus size={16} aria-hidden="true" />
                Create quiz
              </Link>
              <div className="user-menu" ref={userMenuRef}>
                <button
                  type="button"
                  className="user-menu__trigger"
                  onClick={() => setUserMenuOpen((open) => !open)}
                  aria-haspopup="menu"
                  aria-expanded={userMenuOpen}
                >
                  <Avatar
                    username={user.username}
                    avatarUrl={user.avatarUrl}
                    seed={user.id}
                    size={30}
                  />
                  <span className="user-menu__name">{user.username}</span>
                  <ChevronDown size={15} aria-hidden="true" />
                </button>
                {userMenuOpen && (
                  <div className="user-menu__panel" role="menu">
                    <div className="user-menu__head">
                      <strong>{user.username}</strong>
                      <span>{user.email}</span>
                    </div>
                    <Link to="/profile" className="user-menu__item" role="menuitem">
                      <UserRound size={16} aria-hidden="true" /> Profile &amp; settings
                    </Link>
                    <Link to="/quizzes/mine" className="user-menu__item" role="menuitem">
                      <ListChecks size={16} aria-hidden="true" /> My quizzes
                    </Link>
                    <Link to="/history" className="user-menu__item" role="menuitem">
                      <History size={16} aria-hidden="true" /> Game history
                    </Link>
                    <button
                      type="button"
                      className="user-menu__item user-menu__item--danger"
                      role="menuitem"
                      onClick={handleLogout}
                    >
                      <LogOut size={16} aria-hidden="true" /> Log out
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="nav__auth">
              <Link to={loginTo} className="btn btn-ghost btn-sm">
                Log in
              </Link>
              <Link to={registerTo} className="btn btn-primary btn-sm" data-magnetic>
                Sign up
              </Link>
            </div>
          )}

          <button
            type="button"
            className="nav__toggle icon-btn"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>
      </div>

      <span ref={progressRef} className="nav__progress" aria-hidden="true" />

      {menuOpen && (
        <div className="nav__mobile">
          <div className="container nav__mobile-inner">
            <NavLink to="/quizzes" className={navClass} end>
              Discover
            </NavLink>
            {isAuthenticated ? (
              <>
                <NavLink to="/quizzes/mine" className={navClass}>
                  My quizzes
                </NavLink>
                <NavLink to="/history" className={navClass}>
                  History
                </NavLink>
                <NavLink to="/profile" className={navClass}>
                  Profile
                </NavLink>
                <Link to="/quizzes/new" className="btn btn-primary btn-block">
                  <Plus size={16} aria-hidden="true" /> Create quiz
                </Link>
                <button type="button" className="btn btn-secondary btn-block" onClick={handleLogout}>
                  <LogOut size={16} aria-hidden="true" /> Log out
                </button>
              </>
            ) : (
              <div className="nav__mobile-auth">
                <Link to={loginTo} className="btn btn-secondary btn-block">
                  Log in
                </Link>
                <Link to={registerTo} className="btn btn-primary btn-block">
                  Sign up
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
