import React, {useEffect, useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {ArrowRight, Plus, Trash2, BookOpen, Users, Play, Check, Pencil, Globe2, Lock, Trophy} from 'lucide-react';
import Modal from './Modal';
import {TopicArt} from './Artwork';
import {api, writeSession} from '../lib/api';
import {samples, artKind, titleCase} from '../lib/samples';

function ErrorMessage({error}) { return error && <p className="form-error" role="alert">{error}</p>; }
function AuthDialog({close, onSuccess}) {
  const [register,setRegister] = useState(false);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setError('');setBusy(true);
    const values = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const session = await api(register?'/auth/register':'/auth/login',{method:'POST',body:values});
      writeSession(session); onSuccess();
    } catch(e) {setError(e.message);} finally {setBusy(false);}
  }
  return <Modal title={register?'Create your account':'Sign in to Quiz Arena'} description={register?'Make an account to host rooms and save your games.':'Continue to your quizzes and game history.'} onClose={close}>
    <form className="form-stack" onSubmit={submit}>
      {register && <label>Username<input name="username" autoComplete="username" minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" required/></label>}
      <label>Email<input name="email" type="email" autoComplete="email" required/></label>
      <label>Password<input name="password" type="password" autoComplete={register?'new-password':'current-password'} minLength={register?8:1} maxLength={128} required/></label>
      <ErrorMessage error={error}/>
      <button className="button button-primary" disabled={busy}>{busy?'Please wait…':register?'Create account':'Sign in'} <ArrowRight size={16}/></button>
    </form>
    <p className="dialog-switch">{register?'Already have an account?':'New to Quiz Arena?'} <button onClick={()=>{setRegister(!register);setError('');}}>{register?'Sign in':'Create an account'}</button></p>
  </Modal>;
}
function JoinDialog({close}) {
  const navigate = useNavigate();
  const [code,setCode] = useState('');
  return <Modal title="Join a room" description="Enter the six-character code shared by your host." onClose={close}>
    <form className="form-stack" onSubmit={e=>{e.preventDefault();close();navigate('/join/'+code);}}>
      <label>Room code<input className="code-input" value={code} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6))} placeholder="ABC123" minLength={6} maxLength={6} required autoFocus/></label>
      <button className="button button-primary" disabled={code.length!==6}>Find room <ArrowRight size={16}/></button>
    </form>
  </Modal>;
}
function HostDialog({close, quiz, user, requestAuth}) {
  const navigate = useNavigate();
  const [items,setItems] = useState(quiz?[quiz]:[]);
  const [selected,setSelected] = useState(quiz?.id || '');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [loading,setLoading] = useState(!quiz);
  const [duration,setDuration] = useState(30);
  useEffect(()=>{
    if (quiz) return;
    const controller = new AbortController();
    Promise.all([api('/quizzes?limit=50',{signal:controller.signal}),api('/quizzes/mine?limit=50',{signal:controller.signal})])
      .then(([pub,mine])=>setItems([...new Map([...(mine.items||[]),...(pub.items||[])].map(q=>[q.id,q])).values()]))
      .catch(e=>{if(e.name!=='AbortError')setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[quiz]);
  if (!user) return <Modal title="Create a room" description="Sign in to host a live quiz room." onClose={close}>
    <button className="button button-primary full" onClick={()=>requestAuth({type:'host',quiz})}>Sign in to host <ArrowRight size={16}/></button>
  </Modal>;
  async function create(e) {
    e.preventDefault();setBusy(true);setError('');
    const form = new FormData(e.currentTarget);
    try {
      const data = await api('/rooms',{method:'POST',body:{quizId:selected,maxPlayers:Number(form.get('maxPlayers')),hostPlays:form.get('hostPlays')==='on',
        persistent:true,roomTimeLimitMin:duration}});
      close();navigate('/room/'+data.room.code,{state:{invite:data.invite?.link}});
    } catch(e) {setError(e.message);} finally {setBusy(false);}
  }
  return <Modal title="Create a room" description="Choose a quiz and set up your live lobby." onClose={close}>
    <form className="form-stack" onSubmit={create}>
      <label>Quiz<select value={selected} onChange={e=>setSelected(e.target.value)} required disabled={!!quiz || loading}>
        <option value="">{loading?'Loading quizzes…':'Choose a quiz'}</option>
        {items.map(q=><option value={q.id} key={q.id}>{q.title}</option>)}
      </select></label>
      {!loading && !items.length && <p className="muted">No quizzes available. Create one from My quizzes first.</p>}
      <label>Maximum players<input type="number" name="maxPlayers" min="1" max="100" defaultValue="20" required/></label>
      <label className="check-label"><input type="checkbox" name="hostPlays"/> Play alongside the room</label>
      <label>Room duration<select value={duration} onChange={e=>setDuration(Number(e.target.value))}>
        <option value={30}>30 minutes</option><option value={60}>1 hour</option>
      </select></label>
      <ErrorMessage error={error}/>
      <button className="button button-primary" disabled={!selected || busy}>{busy?'Creating room…':'Create room'} <ArrowRight size={16}/></button>
    </form>
  </Modal>;
}
function QuizDialog({quiz,close,open,user,onChanged}) {
  const sample = quiz.id.startsWith('sample-');
  const [detail,setDetail] = useState(sample?quiz:null);
  const [error,setError] = useState('');
  useEffect(()=>{
    if(sample) return;
    const controller = new AbortController();
    api('/quizzes/'+quiz.id,{signal:controller.signal}).then(d=>setDetail(d.quiz)).catch(e=>{if(e.name!=='AbortError')setError(e.message);});
    return ()=>controller.abort();
  },[quiz.id,sample]);
  const owned = user && detail?.owner===user.id;
  async function remove() {
    if (!window.confirm('Delete this quiz? This cannot be undone.')) return;
    try {await api('/quizzes/'+quiz.id,{method:'DELETE'});window.dispatchEvent(new Event('arena-quizzes-changed'));onChanged?.();close();} catch(e){setError(e.message);}
  }
  return <Modal title={quiz.title} description={titleCase(quiz.category)+' quiz'} onClose={close}>
    <div className={'detail-art quiz-illustration topic-'+artKind(quiz.category).replace(' ','-')}><TopicArt kind={artKind(quiz.category)}/></div>
    <p className="detail-description">{quiz.description || 'A quiz ready for your next live game.'}</p>
    <div className="detail-meta"><span><BookOpen size={16}/> {quiz.questionCount ?? detail?.questions?.length ?? 0} questions</span>
      <span>{quiz.visibility==='private'?<Lock size={16}/>:<Globe2 size={16}/>} {sample?'Sample quiz':titleCase(quiz.visibility || 'public')}</span></div>
    {!sample && <div className="quiz-id"><span>Quiz ID</span><Link to={'/quiz/'+quiz.id} onClick={close}>{quiz.id}</Link></div>}
    <ErrorMessage error={error}/>
    <div className="dialog-actions">
      <button className="button button-primary" disabled={!detail} onClick={()=>open(sample?{type:'practice',quiz}:{type:'host',quiz})}>
        {sample?<Play size={16}/>:<Users size={16}/>} {sample?'Practice quiz':'Host this quiz'}</button>
      {owned && <><button className="button button-outline" onClick={()=>open({type:'editor',quiz:detail,onSaved:onChanged})}><Pencil size={16}/> Edit</button>
      <button className="button button-outline" onClick={remove}><Trash2 size={16}/> Delete</button></>}
    </div>
  </Modal>;
}
function PracticeDialog({quiz,close}) {
  const [index,setIndex] = useState(0);
  const [answer,setAnswer] = useState(null);
  const [score,setScore] = useState(0);
  const done = index>=quiz.questions.length;
  const q = quiz.questions[index];
  function choose(i) {
    if(answer!==null) return;
    setAnswer(i); if(i===q.correctIndex)setScore(s=>s+1);
  }
  return <Modal title={done?'Practice complete':quiz.title} description={done?'Your practice result':`Question ${index+1} of ${quiz.questions.length}`} onClose={close}>
    {done ? <div className="practice-result"><Trophy size={34}/><strong>{score} / {quiz.questions.length} correct</strong>
      <button className="button button-primary" onClick={()=>{setIndex(0);setAnswer(null);setScore(0);}}>Practice again</button></div>
    : <><h3 className="question-title">{q.text}</h3><div className="answer-list">
      {q.options.map((option,i)=><button key={i} className={`answer-option ${answer!==null && i===q.correctIndex?'correct':''} ${answer===i && i!==q.correctIndex?'incorrect':''}`}
        disabled={answer!==null} onClick={()=>choose(i)}><span>{String.fromCharCode(65+i)}</span>{option}{answer!==null && i===q.correctIndex && <Check size={17}/>}</button>)}
      </div>{answer!==null && <button className="button button-primary full" onClick={()=>{setIndex(index+1);setAnswer(null);}}>Continue <ArrowRight size={16}/></button>}</>}
  </Modal>;
}
const blankQuestion = ()=>({text:'',options:['','','',''],correctIndex:0,timeLimitSec:20,points:1000});
function EditorDialog({quiz,close,onSaved}) {
  const [title,setTitle] = useState(quiz?.title || '');
  const [description,setDescription] = useState(quiz?.description || '');
  const [category,setCategory] = useState(quiz?.category || '');
  const [visibility,setVisibility] = useState(quiz?.visibility || 'private');
  const [questions,setQuestions] = useState(quiz?.questions?.map(q=>({text:q.text,options:q.options,correctIndex:q.correctIndex ?? 0,timeLimitSec:q.timeLimitSec,points:q.points})) || [blankQuestion()]);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  function update(i,changes) {setQuestions(old=>old.map((q,n)=>n===i?{...q,...changes}:q));}
  async function submit(e) {
    e.preventDefault();setBusy(true);setError('');
    try {
      await api(quiz?'/quizzes/'+quiz.id:'/quizzes',{method:quiz?'PATCH':'POST',body:{title,description,category,visibility,questions}});
      window.dispatchEvent(new Event('arena-quizzes-changed'));onSaved?.();close();
    } catch(e){setError(e.message);} finally {setBusy(false);}
  }
  return <Modal title={quiz?'Edit quiz':'Create a quiz'} description="Write your questions and mark the correct answers." onClose={close} wide>
    <form className="form-stack" onSubmit={submit}>
      <label>Quiz title<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={100} required/></label>
      <label>Description<textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={500} rows={2}/></label>
      <div className="form-columns"><label>Topic<input value={category} onChange={e=>setCategory(e.target.value)} maxLength={50} placeholder="e.g. science"/></label>
      <label>Visibility<select value={visibility} onChange={e=>setVisibility(e.target.value)}><option value="private">Private</option><option value="public">Public</option></select></label></div>
      {questions.map((q,i)=><fieldset className="question-editor" key={i}><legend>Question {i+1}</legend>
        <label>Question text<input value={q.text} onChange={e=>update(i,{text:e.target.value})} required maxLength={300}/></label>
        <p className="muted">Select the correct answer.</p>
        {q.options.map((o,j)=><div className="option-editor" key={j}><input type="radio" name={'correct'+i} checked={q.correctIndex===j} onChange={()=>update(i,{correctIndex:j})} aria-label={`Correct answer ${j+1}`}/>
          <input value={o} placeholder={`Answer ${j+1}`} aria-label={`Question ${i+1} answer ${j+1}`} maxLength={200} required onChange={e=>update(i,{options:q.options.map((v,k)=>k===j?e.target.value:v)})}/>
          {q.options.length>2 && <button type="button" className="icon-button" aria-label="Remove answer" onClick={()=>update(i,{options:q.options.filter((_,k)=>k!==j),correctIndex:q.correctIndex===j?0:q.correctIndex>j?q.correctIndex-1:q.correctIndex})}><Trash2 size={16}/></button>}</div>)}
        {q.options.length<4 && <button type="button" className="text-link" onClick={()=>update(i,{options:[...q.options,'']})}><Plus size={15}/> Add answer</button>}
        <div className="form-columns"><label>Time (seconds)<input type="number" min="5" max="120" value={q.timeLimitSec} onChange={e=>update(i,{timeLimitSec:Number(e.target.value)})} required/></label>
        <label>Points<input type="number" min="1" max="100000" value={q.points} onChange={e=>update(i,{points:Number(e.target.value)})} required/></label></div>
        {questions.length>1 && <button type="button" className="text-link" onClick={()=>setQuestions(old=>old.filter((_,n)=>n!==i))}><Trash2 size={15}/> Remove question</button>}
      </fieldset>)}
      {questions.length<50 && <button type="button" className="button button-outline" onClick={()=>setQuestions(old=>[...old,blankQuestion()])}><Plus size={16}/> Add question</button>}
      <ErrorMessage error={error}/><button className="button button-primary" disabled={busy}>{busy?'Saving…':'Save quiz'}</button>
    </form>
  </Modal>;
}
function AccountDialog({close,user}) {
  const [name,setName] = useState(user.username);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  async function save(e) {
    e.preventDefault();setBusy(true);
    try {const {user:updated}=await api('/users/me',{method:'PATCH',body:{username:name}});const session=JSON.parse(localStorage.getItem('quiz-arena-session'));writeSession({...session,user:updated});close();}
    catch(e){setError(e.message);} finally{setBusy(false);}
  }
  return <Modal title="Player account" description={user.email} onClose={close}><form className="form-stack" onSubmit={save}>
    <label>Username<input value={name} onChange={e=>setName(e.target.value)} minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" required/></label>
    <ErrorMessage error={error}/><button className="button button-primary" disabled={busy}>Save changes</button>
  </form></Modal>;
}
export default function Dialogs({modal,setModal,user}) {
  const close=()=>setModal(null);
  const requestAuth=after=>setModal({type:'auth',after});
  if (!modal) return null;
  switch(modal.type) {
    case 'auth': return <AuthDialog close={close} onSuccess={()=>setModal(modal.after || null)}/>;
    case 'join': return <JoinDialog close={close}/>;
    case 'host': return <HostDialog close={close} quiz={modal.quiz} user={user} requestAuth={requestAuth}/>;
    case 'quiz': return <QuizDialog key={modal.quiz.id} quiz={modal.quiz} close={close} open={setModal} user={user} onChanged={modal.onChanged}/>;
    case 'practice': return <PracticeDialog quiz={modal.quiz} close={close}/>;
    case 'editor': return <EditorDialog quiz={modal.quiz} close={close} onSaved={modal.onSaved}/>;
    case 'account': return user ? <AccountDialog user={user} close={close}/> : null;
    case 'help': return <Modal title="How Quiz Arena works" description="Get a live game going in three steps." onClose={close}>
      <ol className="guide-list"><li><span>1</span><div><strong>Pick a quiz</strong><p>Explore public quizzes or create your own in My quizzes.</p></div></li>
      <li><span>2</span><div><strong>Create a room</strong><p>Sign in, choose a quiz, and share your room code or invite link.</p></div></li>
      <li><span>3</span><div><strong>Start the game</strong><p>Players join from their devices. Correct, quick answers earn points.</p></div></li></ol>
      <button className="button button-primary full" onClick={close}>Got it</button>
    </Modal>;
    default: return null;
  }
}
