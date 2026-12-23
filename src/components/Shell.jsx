import React, {useState} from 'react';
import {NavLink, useLocation} from 'react-router-dom';
import {LayoutDashboard, Compass, LibraryBig, History, CircleHelp, LogIn, UserRound, KeyRound, Menu, X} from 'lucide-react';

const links = [
  {to:'/', label:'Overview', icon:LayoutDashboard},
  {to:'/explore', label:'Explore quizzes', icon:Compass},
  {to:'/my-quizzes', label:'My quizzes', icon:LibraryBig},
  {to:'/history', label:'Game history', icon:History},
];
export function Brand() {
  return <span className="brand"><span className="brand-mark" aria-hidden="true">
    <svg viewBox="0 0 40 40" fill="none"><path d="M7 25 16 8h9l-9 17zM17 31 27 12h6L23 31z" fill="currentColor"/></svg>
  </span><span>Quiz Arena</span></span>;
}
export default function Shell({user, open, children, onSignOut}) {
  const [menu, setMenu] = useState(false);
  const {pathname} = useLocation();
  const label = links.find(l=>l.to === pathname)?.label || (pathname.startsWith('/room/') ? 'Live room' : pathname.startsWith('/join/') ? 'Join room' : 'Quiz lounge');
  return <div className="app-shell">
    {menu && <button className="nav-scrim" aria-label="Close navigation" onClick={()=>setMenu(false)}/>}
    <aside className={`sidebar ${menu ? 'sidebar-open' : ''}`}>
      <div className="sidebar-brand"><NavLink to="/" onClick={()=>setMenu(false)} aria-label="Quiz Arena home"><Brand/></NavLink>
        <button className="icon-button mobile-close" onClick={()=>setMenu(false)} aria-label="Close navigation"><X size={20}/></button>
      </div>
      <div className="nav-caption">Workspace</div>
      <nav className="side-nav" aria-label="Main navigation">
        {links.map(({to,label,icon:Icon})=><NavLink key={to} to={to} end={to==='/'} onClick={()=>setMenu(false)}
          className={({isActive})=>`nav-link ${isActive ? 'active' : ''}`}><Icon size={19} strokeWidth={1.85}/><span>{label}</span></NavLink>)}
      </nav>
      <div className="sidebar-bottom">
        <button className="help-link" onClick={()=>{setMenu(false);open({type:'help'});}}><CircleHelp size={19}/> Help & guide</button>
        <div className="account-block">
          <span className="avatar">{user ? user.username.slice(0,2).toUpperCase() : <UserRound size={20}/>}</span>
          <div className="account-copy"><strong>{user?.username || 'Guest player'}</strong><span>{user ? 'Player account' : 'Not signed in'}</span></div>
          <button className="account-action" title={user ? 'Account options' : 'Sign in'} aria-label={user ? 'Account options' : 'Sign in'}
            onClick={()=>open({type:user ? 'account' : 'auth'})}><LogIn size={18}/></button>
        </div>
        {user && <button className="signout-link" onClick={onSignOut}>Sign out</button>}
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={()=>setMenu(true)}><Menu size={21}/></button>
        <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>{label}</strong></div>
        <button className="button button-outline join-top" onClick={()=>open({type:'join'})}><KeyRound size={16}/> <span>Join with code</span></button>
      </header>
      <main className="main-content">{children}</main>
    </div>
  </div>;
}
