import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Footer } from './Footer';
import { Navbar } from './Navbar';

const ROOM_ROUTE = /^\/(rooms|join)\/[^/]+\/?$/;

export function AppShell() {
  const location = useLocation();
  const isRoom = ROOM_ROUTE.test(location.pathname);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [location.pathname]);

  if (isRoom) {
    return (
      <div className="app app--room">
        <main className="app__main">
          <Outlet />
        </main>
      </div>
    );
  }

  return (
    <div className="app">
      <Navbar />
      <main className="app__main">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
