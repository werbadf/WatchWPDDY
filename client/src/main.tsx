import React,{useEffect,useMemo,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {io,Socket} from 'socket.io-client';
import {Plus,LogIn,LogOut,Users,MessageCircle,Link as LinkIcon,Settings,Search,Bell,Play,Pause,Send,Copy,Trash2,Check,Heart,ThumbsUp,Smile,Shield} from 'lucide-react';
import './styles.css';

type User={id:string;username:string;avatar:string;status:string;lastSeen?:string};
type Video={id:string;url:string;provider:string;title?:string|null;position:number;adder?:User};
type Member={id:string;user:User;role:string;muted:boolean};
type Room={id:string;name:string;code:string;visibility:string;ownerId:string;settings:any;currentVideoId:string|null;currentTime:number;isPlaying:boolean;playbackRate:number;lastUpdated:string;members:Member[];videos:Video[]};
type Message={id:string;roomId:string;userId:string;message:string;timestamp?:number|null;createdAt:string;user:User;reactions?:{reaction:string;userId:string}[]};

const api=async(path:string,opts:RequestInit={})=>{const r=await fetch(path,{credentials:'include',headers:{'Content-Type':'application/json',...(opts.headers||{})},...opts});const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.error||'Request failed');return data;};
const avatars=Array.from({length:24},(_,i)=>`avatar-${String(i+1).padStart(2,'0')}`);
const avatarStyle=(a:string)=>({backgroundImage:`url('https://api.dicebear.com/9.x/shapes/svg?seed=${encodeURIComponent(a)}')`});

function App(){
 const [user,setUser]=useState<User|null>(null); const [view,setView]=useState<'landing'|'auth'|'dashboard'|'room'>('landing'); const [authMode,setAuthMode]=useState<'login'|'register'>('login');
 const [room,setRoom]=useState<Room|null>(null); const [toast,setToast]=useState(''); const [joinCode,setJoinCode]=useState(''); const [joinPassword,setJoinPassword]=useState('');
 useEffect(()=>{api('/api/auth/me').then(x=>{setUser(x.user);setView(location.hash.startsWith('#room/')?'room':'dashboard');}).catch(()=>{});},[]);
 useEffect(()=>{const h=()=>{const m=location.hash.match(/^#room\/(.+)$/);if(m&&user){api(`/api/rooms/${m[1]}`).then(x=>{setRoom(x);setView('room');}).catch(e=>setToast(e.message));}};window.addEventListener('hashchange',h);h();return()=>window.removeEventListener('hashchange',h)},[user]);
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(''),2800);return()=>clearTimeout(t)},[toast]);
 const logout=async()=>{await api('/api/auth/logout',{method:'POST'});setUser(null);setRoom(null);setView('landing');location.hash='';};
 if(view==='landing')return <Landing onAuth={(m)=>{setAuthMode(m);setView('auth')}} onEnter={()=>{if(user)setView('dashboard');else setView('auth')}}/>;
 if(view==='auth')return <Auth mode={authMode} onAuth={(u)=>{setUser(u);setView('dashboard')}} onBack={()=>setView(user?'dashboard':'landing')} />;
 if(view==='dashboard'&&user)return <Dashboard user={user} onOpenRoom={(r)=>{setRoom(r);location.hash='room/'+r.id;setView('room')}} onLogout={logout} toast={toast} setToast={setToast}/>;
 if(view==='room'&&user&&room)return <RoomView user={user} initialRoom={room} onBack={()=>{setView('dashboard');location.hash=''}} onLogout={logout} toast={toast} setToast={setToast}/>;
 return null;
}

function Landing({onAuth,onEnter}:{onAuth:(m:'login'|'register')=>void;onEnter:()=>void}){return <div className="landing"><nav><div className="brand">Watch<span>WPDDY</span></div><div className="nav-actions"><button className="ghost" onClick={()=>onAuth('login')}>Войти</button><button className="primary" onClick={()=>onAuth('register')}>Создать аккаунт</button></div></nav><main className="hero"><div className="eyebrow">REAL-TIME WATCH PARTY</div><h1>Watch together.<br/><span>Stay together.</span></h1><p>Создавайте комнаты, приглашайте друзей и смотрите видео синхронно — прямо в браузере.</p><div className="hero-actions"><button className="primary large" onClick={()=>{if(location.hash)location.hash='';onEnter()}}><Plus size={20}/> Создать комнату</button><button className="secondary large" onClick={()=>onAuth('login')}><LogIn size={20}/> Присоединиться</button></div><div className="feature-grid"><Feature title="Watch together" text="Play, pause и seek синхронно для всех участников."/><Feature title="Talk together" text="Чат в реальном времени, реакции и таймкоды."/><Feature title="Invite friends" text="Комната по ссылке или коду с серверной проверкой прав."/><Feature title="Build your queue" text="Добавляйте видео и собирайте очередь для вечера."/></div></main></div>}
function Feature({title,text}:{title:string;text:string}){return <div className="feature"><div className="feature-dot"/><div><h3>{title}</h3><p>{text}</p></div></div>}

function Auth({mode,onAuth,onBack}:{mode:'login'|'register';onAuth:(u:User)=>void;onBack:()=>void}){const [username,setUsername]=useState('');const [password,setPassword]=useState('');const [confirm,setConfirm]=useState('');const [avatar,setAvatar]=useState(avatars[0]);const [err,setErr]=useState('');const submit=async(e:React.FormEvent)=>{e.preventDefault();setErr('');try{const data=mode==='login'?await api('/api/auth/login',{method:'POST',body:JSON.stringify({username,password})}):await api('/api/auth/register',{method:'POST',body:JSON.stringify({username,password,confirmPassword:confirm,avatar})});onAuth(data.user)}catch(e:any){setErr(e.message)}};return <div className="auth-wrap"><div className="auth-card"><button className="back" onClick={onBack}>← Назад</button><div className="brand">Watch<span>WPDDY</span></div><h1>{mode==='login'?'С возвращением':'Создать аккаунт'}</h1><p className="muted">{mode==='login'?'Войдите, чтобы продолжить watch party.':'Без email и сторонних аккаунтов.'}</p><form onSubmit={submit}><label>Username<input value={username} onChange={e=>setUsername(e.target.value)} placeholder="alex_01"/></label><label>Пароль<input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="••••••••"/></label>{mode==='register'&&<><label>Подтвердите пароль<input type="password" value={confirm} onChange={e=>setConfirm(e.target.value)} placeholder="••••••••"/></label><div><label>Аватар</label><div className="avatar-pick">{avatars.map(a=><button key={a} type="button" className={avatar===a?'selected':''} onClick={()=>setAvatar(a)}><span className="avatar" style={avatarStyle(a)}/></button>)}</div></div></>}{err&&<div className="error">{err}</div>}<button className="primary full" type="submit">{mode==='login'?'Войти':'Зарегистрироваться'}</button></form><button className="linkish" onClick={()=>location.hash=''}>{mode==='login'?'Нужен аккаунт? Создать':'Уже есть аккаунт? Войти'}</button></div></div>}

function Dashboard({user,onOpenRoom,onLogout,setToast}:{user:User;onOpenRoom:(r:Room)=>void;onLogout:()=>void;toast:string;setToast:(s:string)=>void}){const [rooms,setRooms]=useState<any[]>([]);const [friends,setFriends]=useState<any>({friends:[],incoming:[]});const [q,setQ]=useState('');const [search,setSearch]=useState<User[]>([]);const [modal,setModal]=useState<'create'|'join'|'none'>('none');const load=async()=>{setRooms(await api('/api/rooms/mine'));setFriends(await api('/api/friends'))};useEffect(()=>{load()},[]);useEffect(()=>{const t=setTimeout(()=>{if(q)api('/api/users/search?q='+encodeURIComponent(q)).then(setSearch).catch(()=>{});else setSearch([])},250);return()=>clearTimeout(t)},[q]);
 const create=async(name:string,visibility:string,password:string)=>{const r=await api('/api/rooms',{method:'POST',body:JSON.stringify({name,visibility,password:password||undefined})});onOpenRoom(r)}; const join=async(code:string,password:string)=>{const x=await api(`/api/rooms/code/${encodeURIComponent(code)}`);const r=await api(`/api/rooms/${x.id}/join`,{method:'POST',body:JSON.stringify({password})});onOpenRoom(r)};
 return <div className="app-shell"><header className="topbar"><div className="brand" onClick={()=>location.hash=''}>Watch<span>WPDDY</span></div><div className="search"><Search size={18}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Поиск пользователей @username"/>{search.length>0&&<div className="search-pop">{search.map(u=><div className="search-row" key={u.id}><span className="avatar sm" style={avatarStyle(u.avatar)}/><b>{u.username}</b><button onClick={async()=>{await api('/api/friends/request',{method:'POST',body:JSON.stringify({username:u.username})});setToast('Заявка отправлена');}}>Добавить</button></div>)}</div>}</div><div className="top-actions"><Bell size={19}/><button className="profile-pill"><span className="avatar sm" style={avatarStyle(user.avatar)}/>{user.username}</button><button className="icon-btn" onClick={onLogout}><LogOut size={18}/></button></div></header><main className="dashboard"><div className="dash-head"><div><div className="eyebrow">DASHBOARD</div><h1>Привет, {user.username} 👋</h1><p>Готовы к совместному просмотру?</p></div><div className="head-actions"><button className="secondary" onClick={()=>setModal('join')}><LogIn size={18}/> Присоединиться</button><button className="primary" onClick={()=>setModal('create')}><Plus size={18}/> Создать комнату</button></div></div><section className="dash-grid"><div className="panel"><div className="panel-head"><h2>Мои комнаты</h2><span>{rooms.length}</span></div>{rooms.length===0?<Empty text="Пока нет комнат." action="Создать комнату" onClick={()=>setModal('create')}/>:<div className="room-list">{rooms.map(r=><button key={r.id} className="room-card" onClick={async()=>onOpenRoom(await api('/api/rooms/'+r.id))}><div><b>{r.name}</b><span>Код {r.code}</span></div><div><span>{r._count.members} участн.</span><span className="status-chip">{r.visibility}</span></div></button>)}</div>}</div><div className="panel"><div className="panel-head"><h2>Друзья</h2><span>{friends.friends.length}</span></div>{friends.incoming.length>0&&<div className="request"><b>Входящие заявки</b>{friends.incoming.map((x:any)=><div key={x.requestId} className="friend-row"><span className="avatar sm" style={avatarStyle(x.user.avatar)}/><span>{x.user.username}</span><button className="icon-btn" onClick={async()=>{await api('/api/friends/accept',{method:'POST',body:JSON.stringify({requestId:x.requestId})});load();}}>✓</button></div>)}</div>}{friends.friends.length===0?<Empty text="Добавьте друзей по username." action="" onClick={()=>{}}/>:<div>{friends.friends.map((u:User)=><div className="friend-row" key={u.id}><span className="avatar sm" style={avatarStyle(u.avatar)}/><span>{u.username}</span><span className={'dot '+(u.status==='online'?'on':'')}/></div>)}</div>}</div></section></main>{modal==='create'&&<CreateModal onClose={()=>setModal('none')} onCreate={create}/>} {modal==='join'&&<JoinModal onClose={()=>setModal('none')} onJoin={join}/>} {toast&&<div className="toast">{toast}</div>}</div>}
function Empty({text,action,onClick}:{text:string;action:string;onClick:()=>void}){return <div className="empty"><p>{text}</p>{action&&<button className="secondary" onClick={onClick}>{action}</button>}</div>}
function CreateModal({onClose,onCreate}:{onClose:()=>void;onCreate:(n:string,v:string,p:string)=>void}){const[n,setN]=useState('Вечер кино');const[v,setV]=useState('PRIVATE');const[p,setP]=useState('');return <Modal title="Создать комнату" onClose={onClose}><label>Название<input value={n} onChange={e=>setN(e.target.value)}/></label><label>Тип комнаты<select value={v} onChange={e=>setV(e.target.value)}><option value="PRIVATE">Private</option><option value="PUBLIC">Public</option></select></label><label>Пароль (необязательно)<input value={p} onChange={e=>setP(e.target.value)} placeholder="оставьте пустым без пароля"/></label><button className="primary full" onClick={()=>onCreate(n,v,p)}>Создать</button></Modal>}
function JoinModal({onClose,onJoin}:{onClose:()=>void;onJoin:(c:string,p:string)=>void}){const[c,setC]=useState('');const[p,setP]=useState('');const[e,setE]=useState('');return <Modal title="Присоединиться" onClose={onClose}><label>Код комнаты<input value={c} onChange={e=>setC(e.target.value.toUpperCase())} placeholder="WPDDY-8K4P"/></label><label>Пароль<input value={p} onChange={e=>setP(e.target.value)}/></label>{e&&<div className="error">{e}</div>}<button className="primary full" onClick={async()=>{try{await onJoin(c,p)}catch(x:any){setE(x.message)}}}>Войти в комнату</button></Modal>}
function Modal({title,onClose,children}:{title:string;onClose:()=>void;children:React.ReactNode}){return <div className="overlay" onMouseDown={e=>e.currentTarget===e.target&&onClose()}><div className="modal"><div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose}>×</button></div>{children}</div></div>}

function RoomView({user,initialRoom,onBack,onLogout,setToast}:{user:User;initialRoom:Room;onBack:()=>void;onLogout:()=>void;toast:string;setToast:(s:string)=>void}){
 const [room,setRoom]=useState(initialRoom);const [messages,setMessages]=useState<Message[]>([]);const [text,setText]=useState('');const socketRef=useRef<Socket|null>(null);const playerRef=useRef<any>(null);const videoRef=useRef<HTMLVideoElement|null>(null);const [syncState,setSyncState]=useState('Synced');const [inviteOpen,setInviteOpen]=useState(false);const [addOpen,setAddOpen]=useState(false);
 useEffect(()=>{api(`/api/rooms/${room.id}/messages`).then(setMessages);const s=io({withCredentials:true});socketRef.current=s;s.on('connect',()=>{s.emit('room:join',room.id)});s.on('room:state',(r)=>setRoom(r));s.on('room:updated',(r)=>setRoom(r));s.on('queue:updated',(r)=>setRoom(r));s.on('playback:state',(r)=>{setRoom(r);applyPlayback(r)});s.on('chat:message',(m)=>setMessages(x=>[...x,m]));s.on('chat:reaction',(x)=>setMessages(ms=>ms.map(m=>m.id===x.messageId?{...m,reactions:x.reactions}:m)));s.on('member:joined',()=>api(`/api/rooms/${room.id}`).then(setRoom));s.on('member:left',()=>api(`/api/rooms/${room.id}`).then(setRoom));return()=>{s.disconnect()};},[room.id]);
 const current=room.videos.find(v=>v.id===room.currentVideoId)||room.videos[0];
 const applyPlayback=(r:Room)=>{setSyncState('Syncing...');setTimeout(()=>{if(r.currentVideoId!==current?.id)return;const t=r.currentTime+(r.isPlaying?(Date.now()-new Date(r.lastUpdated).getTime())/1000:0); if(current?.provider==='direct'&&videoRef.current){videoRef.current.currentTime=t;if(r.isPlaying)videoRef.current.play().catch(()=>{});else videoRef.current.pause();} if(playerRef.current?.seekTo){playerRef.current.seekTo(t,true);r.isPlaying?playerRef.current.playVideo?.():playerRef.current.pauseVideo?.();}setSyncState('Synced')},0)};
 const emit=(action:'play'|'pause'|'seek',time?:number)=>socketRef.current?.emit('playback:command',{roomId:room.id,action,time});
 const send=async()=>{if(!text.trim())return;const msg=await api(`/api/rooms/${room.id}/messages`,{method:'POST',body:JSON.stringify({message:text,timestamp:videoRef.current?.currentTime??null})});setText('');setMessages(x=>x.some(m=>m.id===msg.id)?x:[...x,msg]);};
 const addVideo=async(url:string)=>{await api(`/api/rooms/${room.id}/videos`,{method:'POST',body:JSON.stringify({url})});setAddOpen(false);setToast('Видео добавлено в очередь')};
 const playVideo=async(v:Video)=>{await api(`/api/rooms/${room.id}/videos/${v.id}/play`,{method:'POST'});};
 const canControl=(room.settings?.controlMode||'OWNER_ONLY')==='EVERYONE'||room.ownerId===user.id;
 return <div className="room-shell">
  <header className="room-top">
    <button className="back" onClick={onBack}>← Dashboard</button>
    <div className="room-title"><b>{room.name}</b><span>{room.code}</span></div>
    <div className="room-actions">
      <button className="secondary small" onClick={()=>setInviteOpen(true)}><LinkIcon size={16}/> Invite</button>
      <button className="icon-btn" onClick={onLogout}><LogOut size={18}/></button>
    </div>
  </header>
  <main className="room-main">
    <section className="player-panel">
      <div className="player-frame">
        {current ? <VideoPlayer video={current} room={room} canControl={canControl} videoRef={videoRef} playerRef={playerRef} onCommand={emit}/> :
          <div className="player-empty"><Play size={42}/><h2>Очередь пуста</h2><p>Добавьте первое видео, чтобы начать.</p><button className="primary" onClick={()=>setAddOpen(true)}><Plus size={18}/> Добавить видео</button></div>}
      </div>
      <div className="player-bar">
        <div className="sync-pill"><span className="dot on"/> {syncState}</div>
        {canControl && <div className="player-buttons">
          <button className="icon-btn" onClick={()=>emit(room.isPlaying?'pause':'play',currentTimeOf(videoRef,playerRef))}>{room.isPlaying?<Pause size={18}/>:<Play size={18}/>}</button>
          <button className="secondary small" onClick={()=>applyPlayback(room)}>Sync with room</button>
        </div>}
      </div>
      <div className="queue-panel">
        <div className="panel-head"><h2>Up Next</h2><button className="secondary small" onClick={()=>setAddOpen(true)}><Plus size={16}/> Add video</button></div>
        {room.videos.length===0 ? <Empty text="Your queue is empty." action="Add a video" onClick={()=>setAddOpen(true)}/> :
          <div className="queue-list">
            {room.videos.map(v=><div className={'queue-item '+(v.id===room.currentVideoId?'active':'')} key={v.id} onClick={()=>canControl&&playVideo(v)}>
              <div className="thumb"><span>{v.provider.toUpperCase()}</span></div>
              <div className="q-info"><b>{v.title||v.url}</b><span>{v.provider} · {v.adder?.username||'user'}</span></div>
              {room.ownerId===user.id && <button className="icon-btn" onClick={async e=>{e.stopPropagation();await api(`/api/rooms/${room.id}/videos/${v.id}`,{method:'DELETE'});setToast('Видео удалено')}}><Trash2 size={16}/></button>}
            </div>)}
          </div>}
      </div>
    </section>
    <aside className="room-side">
      <div className="side-block">
        <div className="panel-head"><h2>Участники</h2><span>{room.members.length}</span></div>
        {room.members.map(m=><div className="member" key={m.id}>
          <span className="avatar sm" style={avatarStyle(m.user.avatar)}/>
          <div><b>{m.user.username}</b><span>{m.role==='OWNER'?'Owner':m.user.status}</span></div>
          {m.role==='OWNER'&&<span className="badge">OWNER</span>}
          <span className={'dot '+(m.user.status==='online'?'on':'')}/>
        </div>)}
      </div>
      <div className="chat-block">
        <div className="panel-head"><h2>Чат</h2><MessageCircle size={17}/></div>
        <div className="chat-scroll">
          {messages.length===0&&<div className="chat-empty">Start the conversation 👋</div>}
          {messages.map(m=><div className="message" key={m.id}>
            <span className="avatar xs" style={avatarStyle(m.user.avatar)}/>
            <div>
              <div className="msg-meta"><b>{m.user.username}</b><span>{new Date(m.createdAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</span></div>
              <div className="bubble">
                {m.timestamp!=null&&<button className="timestamp" onClick={()=>seekTo(m.timestamp!,videoRef,playerRef,emit)}>⏱ {fmt(m.timestamp!)}</button>}
                {' '}{m.message}
              </div>
              <div className="reactions">
                {['😂','❤️','👍'].map(r=><button key={r} onClick={async()=>{
                  const rr=await api(`/api/messages/${m.id}/reactions`,{method:'POST',body:JSON.stringify({reaction:r})});
                  setMessages(ms=>ms.map(x=>x.id===m.id?{...x,reactions:rr}:x));
                }}>{r}</button>)}
              </div>
            </div>
          </div>)}
        </div>
        <div className="chat-input">
          <input value={text} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')send()}} placeholder="Написать сообщение..."/>
          <button className="primary icon" onClick={send}><Send size={18}/></button>
        </div>
      </div>
    </aside>
  </main>
  {inviteOpen&&<InviteModal room={room} onClose={()=>setInviteOpen(false)} setToast={setToast}/>} 
  {addOpen&&<AddVideoModal onClose={()=>setAddOpen(false)} onAdd={addVideo}/>} 
</div>
}
function currentTimeOf(vr:React.RefObject<HTMLVideoElement|null>,pr:React.RefObject<any>){return vr.current?.currentTime??pr.current?.getCurrentTime?.()??0}
function seekTo(t:number,vr:React.RefObject<HTMLVideoElement|null>,pr:React.RefObject<any>,emit:(a:'play'|'pause'|'seek',t?:number)=>void){vr.current&&(vr.current.currentTime=t);pr.current?.seekTo?.(t,true);emit('seek',t)}
function fmt(sec:number){const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=Math.floor(sec%60);return `${h?String(h).padStart(2,'0')+':':''}${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`}
function VideoPlayer({video,room,canControl,videoRef,playerRef,onCommand}:{video:Video;room:Room;canControl:boolean;videoRef:React.RefObject<HTMLVideoElement|null>;playerRef:React.RefObject<any>;onCommand:(a:'play'|'pause'|'seek',t?:number)=>void}){
 if(video.provider==='direct')return <video ref={videoRef} className="video-el" src={video.url} controls playsInline onPlay={()=>canControl&&onCommand('play',videoRef.current?.currentTime||0)} onPause={()=>canControl&&onCommand('pause',videoRef.current?.currentTime||0)} onSeeked={()=>canControl&&onCommand('seek',videoRef.current?.currentTime||0)}/>;
 if(video.provider==='youtube'){const id=youtubeIdLocal(video.url);return <YouTubeEmbed id={id||''} playerRef={playerRef} room={room} canControl={canControl} onCommand={onCommand}/>}
 return <div className="embed-wrap"><iframe title="video" src={video.url} allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin"/><div className="embed-note"><Shield size={18}/><b>Внешний источник</b><span>Embedding зависит от политики источника. WatchWPDDY не скачивает и не проксирует видео.</span></div></div>
}
function youtubeIdLocal(raw:string){try{const u=new URL(raw);if(u.hostname==='youtu.be')return u.pathname.slice(1);if(u.pathname==='/watch')return u.searchParams.get('v')||'';const m=u.pathname.match(/\/shorts\/([^/]+)/);return m?.[1]||''}catch{return ''}}
function YouTubeEmbed({id,playerRef,room,canControl,onCommand}:{id:string;playerRef:React.RefObject<any>;room:Room;canControl:boolean;onCommand:(a:'play'|'pause'|'seek',t?:number)=>void}){const [ready,setReady]=useState(false);useEffect(()=>{let timer:number;const init=()=>{if((window as any).YT?.Player){playerRef.current=new (window as any).YT.Player('yt-player',{videoId:id,playerVars:{controls:1,rel:0,playsinline:1},events:{onReady:()=>setReady(true),onStateChange:(e:any)=>{if(!canControl)return;const S=(window as any).YT.PlayerState;if(e.data===S.PLAYING)onCommand('play',playerRef.current?.getCurrentTime?.()||0);if(e.data===S.PAUSED)onCommand('pause',playerRef.current?.getCurrentTime?.()||0);}}});}else timer=window.setTimeout(init,250)};if(!(window as any).YT){const s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';document.body.appendChild(s);(window as any).onYouTubeIframeAPIReady=init}else init();return()=>window.clearTimeout(timer)},[id]);return <div className="yt-wrap"><div id="yt-player" className="yt-player"/><>{!ready&&<div className="player-loading">Загрузка YouTube…</div>}</></div>}
function InviteModal({room,onClose,setToast}:{room:Room;onClose:()=>void;setToast:(s:string)=>void}){return <Modal title="Пригласить друзей" onClose={onClose}><div className="invite-line"><span>Invite link</span><b>{location.origin+location.pathname+'#room/'+room.id}</b><button className="secondary small" onClick={()=>{navigator.clipboard.writeText(location.origin+location.pathname+'#room/'+room.id);setToast('Link copied')}}><Copy size={15}/></button></div><div className="invite-line"><span>Room code</span><b>{room.code}</b><button className="secondary small" onClick={()=>{navigator.clipboard.writeText(room.code);setToast('Code copied')}}><Copy size={15}/></button></div></Modal>}
function AddVideoModal({onClose,onAdd}:{onClose:()=>void;onAdd:(u:string)=>void}){const[u,setU]=useState('');const provider=useMemo(()=>{try{const x=new URL(u);if(/youtube|youtu\.be/.test(x.hostname))return'YouTube';if(/vk\.com/.test(x.hostname))return'VK / VK Видео';if(/twitch\.tv/.test(x.hostname))return'Twitch';if(/\.(mp4|webm|ogg)$/i.test(x.pathname))return'Direct video';return'Unknown'}catch{return''}},[u]);return <Modal title="Add a video" onClose={onClose}><input autoFocus value={u} onChange={e=>setU(e.target.value)} placeholder="https://…"/><div className="detect">Detected source: <b>{provider||'—'}</b></div>{provider==='Unknown'&&<div className="error">We couldn't recognize this video link.</div>}<button className="primary full" disabled={!u||provider==='Unknown'} onClick={()=>onAdd(u)}>Добавить</button></Modal>}

createRoot(document.getElementById('root')!).render(<App/>);
