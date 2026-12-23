import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter, Routes, Route, Navigate, useLocation} from 'react-router-dom';
import Shell from './components/Shell';
import Dialogs from './components/Dialogs';
import {Lounge, PersonalPage} from './pages/Lounge';
import {JoinPage, RoomPage, ReviewPage} from './pages/Room';
import QuizPage from './pages/QuizPage';
import {api, readSession, writeSession} from './lib/api';
import './styles.css';

function ScrollToTop() {
  const {pathname}=useLocation();
  useEffect(()=>{window.scrollTo(0,0);},[pathname]);
  return null;
}

function App() {
  const [session,setSession]=useState(readSession);
  const [modal,setModal]=useState(null);
  useEffect(()=>{
    const sync=()=>setSession(readSession());
    window.addEventListener('arena-session',sync);
    window.addEventListener('storage',sync);
    return ()=>{window.removeEventListener('arena-session',sync);window.removeEventListener('storage',sync);};
  },[]);
  const user=session?.user;
  async function signOut() {
    const refreshToken=session?.refreshToken;
    writeSession(null);setModal(null);
    if(refreshToken)api('/auth/logout',{method:'POST',body:{refreshToken},retry:false}).catch(()=>{});
  }
  const shared={user,open:setModal};
  return <>
    <ScrollToTop/>
    <Shell {...shared} onSignOut={signOut}>
      <Routes>
        <Route path="/" element={<Lounge {...shared}/>}/>
        <Route path="/explore" element={<Lounge {...shared} explore/>}/>
        <Route path="/my-quizzes" element={<PersonalPage key="quizzes" {...shared} kind="quizzes"/>}/>
        <Route path="/history" element={<PersonalPage key="history" {...shared} kind="history"/>}/>
        <Route path="/join/:code" element={<JoinPage {...shared}/>}/>
        <Route path="/room/:code" element={<RoomPage {...shared}/>}/>
        <Route path="/results/:code" element={<ReviewPage/>}/>
        <Route path="/quiz/:id" element={<QuizPage {...shared}/>}/>
        <Route path="*" element={<Navigate to="/" replace/>}/>
      </Routes>
    </Shell>
    <Dialogs modal={modal} setModal={setModal} user={user}/>
  </>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><App/></BrowserRouter>);
