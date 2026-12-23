import React, {useEffect, useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {Plus, CirclePlay, ArrowRight, Search, RefreshCw, BookOpen, CalendarDays, LibraryBig} from 'lucide-react';
import ArenaStage from '../components/ArenaStage';
import QuizCard from '../components/QuizCard';
import {api} from '../lib/api';
import {samples, categories} from '../lib/samples';

export function PageHeading({title, subtitle, children}) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{subtitle}</p></div>{children}</div>;
}
export function Lounge({explore = false, open, user}) {
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState([]);
  const [mode, setMode] = useState('loading');
  const [category, setCategory] = useState('All topics');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(()=>{
    const controller = new AbortController();
    const params = new URLSearchParams({limit:explore?'12':'50', page:String(explore?page:1)});
    if (explore && category!=='All topics') params.set('category',category.toLowerCase());
    if (explore && search.trim()) params.set('search',search.trim());
    setFetching(true);
    const timer = setTimeout(()=>{
      api('/quizzes?'+params, {signal:controller.signal}).then(data=>{
        const filteredRequest = explore && (category!=='All topics' || search.trim());
        if (!data.items?.length && !filteredRequest && page===1) {
          setQuizzes(samples);setMode('samples');setHasMore(false);
        } else {
          setQuizzes(old=>explore && page>1 ? [...old,...(data.items || [])] : (data.items || []));
          setMode('live');setHasMore(Boolean(data.hasMore));
        }
      }).catch(error=>{
        if(error.name!=='AbortError') {setQuizzes(samples);setMode('offline');setHasMore(false);}
      }).finally(()=>{if(!controller.signal.aborted)setFetching(false);});
    }, explore && search ? 250 : 0);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[reload,explore,category,search,page]);
  useEffect(()=>{
    const refresh=()=>{setPage(1);setReload(n=>n+1);};
    window.addEventListener('arena-quizzes-changed',refresh);
    return ()=>window.removeEventListener('arena-quizzes-changed',refresh);
  },[]);
  const filtered = explore && mode==='live' ? quizzes : quizzes.filter(q=>(category==='All topics' || q.category?.toLowerCase()===category.toLowerCase())
    && (!search || `${q.title} ${q.category} ${q.tags?.join(' ') || ''}`.toLowerCase().includes(search.toLowerCase())));
  return <>
    {explore ? <PageHeading title="Explore quizzes" subtitle="Find your next round by topic or search."/> :
      <><PageHeading title="Arena overview" subtitle="Your lounge for live quizzes and friendly competition."/>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy"><h2 id="hero-title">Host a live quiz.</h2>
          <p>Pick a quiz, bring your players together, and let the best answers win.</p>
          <div className="hero-actions">
            <button className="button button-cream" onClick={()=>open({type:'host'})}><Plus size={18}/> Create a room</button>
            <button className="hero-guide" onClick={()=>open({type:'help'})}><CirclePlay size={19}/> How it works</button>
          </div>
        </div><ArenaStage/>
      </section></>}
    <section className={`discover-section ${explore ? 'explore-section' : ''}`}>
      {!explore && <div className="section-heading"><div><h2>Discover quizzes</h2><p>Find a topic for your next game.</p></div>
        <button className="text-link" onClick={()=>navigate('/explore')}>Browse all <ArrowRight size={16}/></button></div>}
      <div className="filter-row">
        <div className="topic-filters" aria-label="Filter quizzes by topic">
          {categories.map(c=><button key={c} className={`filter-chip ${c===category?'selected':''}`} aria-pressed={c===category} onClick={()=>{setCategory(c);setPage(1);}}>{c}</button>)}
        </div>
        {explore && <label className="search-field"><Search size={17}/><input value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} placeholder="Search quizzes" aria-label="Search quizzes"/></label>}
      </div>
      {mode === 'loading' ? <div className="loading-line" role="status">Loading quizzes…</div> : <>
        {mode !== 'live' && <div className="preview-note"><span className="preview-dot"/>{mode==='offline' ? 'Preview collection · Server offline' : 'Preview collection · No public quizzes yet'}
          <button onClick={()=>setReload(n=>n+1)} aria-label="Refresh quizzes" title="Refresh quizzes"><RefreshCw size={13}/></button></div>}
        {filtered.length ? <div className="quiz-grid">{(explore ? filtered : filtered.slice(0,3)).map(q=><QuizCard key={q.id} quiz={q} onOpen={quiz=>open({type:'quiz',quiz})}/>)}</div>
        : <div className="empty-state"><BookOpen size={24}/><h3>No quizzes found</h3><p>Try another topic or search term.</p><button className="button button-outline" onClick={()=>{setCategory('All topics');setSearch('');setPage(1);}}>Clear filters</button></div>}
        {explore && mode==='live' && hasMore && <div className="load-more"><button className="button button-outline" disabled={fetching} onClick={()=>setPage(n=>n+1)}>{fetching?'Loading…':'Load more quizzes'}</button></div>}
      </>}
    </section>
    {!explore && <section className="activity-strip">
      <div className="activity-icon"><CalendarDays size={22}/></div><div><h3>Your game history</h3><p>{user ? 'Review your past games and scores.' : 'Sign in to keep track of your games and scores.'}</p></div>
      <button className="text-link" onClick={()=>user ? navigate('/history') : open({type:'auth'})}>{user ? 'View history' : 'Sign in'} <ArrowRight size={16}/></button>
    </section>}
  </>;
}
export function PersonalPage({kind, user, open}) {
  const [items,setItems] = useState([]);
  const [loading,setLoading] = useState(Boolean(user));
  const [error,setError] = useState('');
  const [revision,setRevision] = useState(0);
  useEffect(()=>{
    if (!user) return;
    const controller = new AbortController();
    setLoading(true);setError('');
    api(kind==='quizzes' ? '/quizzes/mine?limit=50' : '/users/me/games?limit=50',{signal:controller.signal})
      .then(data=>setItems(data.items || [])).catch(e=>{if(e.name!=='AbortError')setError(e.message);})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[kind,user,revision]);
  const mine = kind==='quizzes';
  return <>
    <PageHeading title={mine?'My quizzes':'Game history'} subtitle={mine?'Create and manage your quiz collection.':'Your completed games and scores.'}>
      {mine && user && <button className="button button-primary" onClick={()=>open({type:'editor',onSaved:()=>setRevision(n=>n+1)})}><Plus size={17}/> Create quiz</button>}
    </PageHeading>
    {!user ? <div className="empty-state large"><div className="empty-icon">{mine?<LibraryBig size={25}/>:<CalendarDays size={25}/>}</div>
      <h3>Sign in to continue</h3><p>{mine?'Your quizzes will appear here.':'Your game results will appear here.'}</p>
      <button className="button button-primary" onClick={()=>open({type:'auth'})}>Sign in</button></div>
    : loading ? <p role="status">Loading…</p> : error ? <div className="empty-state"><p role="alert">{error}</p><button className="button button-outline" onClick={()=>setRevision(n=>n+1)}>Try again</button></div>
    : !items.length ? <div className="empty-state large"><h3>{mine?'No quizzes yet':'No games yet'}</h3><p>{mine?'Create your first quiz to get started.':'Play a live game to see your results here.'}</p>
      {mine && <button className="button button-primary" onClick={()=>open({type:'editor',onSaved:()=>setRevision(n=>n+1)})}><Plus size={17}/> Create quiz</button>}</div>
    : mine ? <div className="quiz-grid">{items.map(q=><QuizCard key={q.id} quiz={q} onOpen={quiz=>open({type:'quiz',quiz,onChanged:()=>setRevision(n=>n+1)})}/>)}</div>
    : <div className="history-list">{items.map((g,i)=><div className="history-item" key={g.code+'-'+i}><div><strong>{g.quizTitle}</strong><p>{new Date(g.finishedAt || g.playedAt).toLocaleDateString()}</p></div><span>Rank {g.rank} of {g.totalPlayers}</span><b>{(g.score ?? 0).toLocaleString()} pts</b><Link className="text-link" to={'/results/'+g.code+(g.roundId?'?round='+g.roundId:'')}>Review <ArrowRight size={15}/></Link></div>)}</div>}
  </>;
}
