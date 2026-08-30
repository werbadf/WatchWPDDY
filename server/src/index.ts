import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { Server } from 'socket.io';
import { PrismaClient, RoomRole, RoomVisibility, FriendStatus, NotificationType } from '@prisma/client';

const prisma = new PrismaClient();
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173', credentials: true } });
const PORT = Number(process.env.PORT || 3001);
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

const avatarList = Array.from({length: 24}, (_,i)=>`avatar-${String(i+1).padStart(2,'0')}`);
const userSelect = { id:true, username:true, avatar:true, status:true, lastSeen:true } as const;

function sign(userId:string){ return jwt.sign({userId}, JWT_SECRET, {expiresIn:'30d'}); }
function auth(req:express.Request,res:express.Response,next:express.NextFunction){
  try { const token = req.cookies?.watchwpddy_session; if(!token) return res.status(401).json({error:'Unauthorized'}); (req as any).userId = (jwt.verify(token,JWT_SECRET) as any).userId; next(); }
  catch { return res.status(401).json({error:'Unauthorized'}); }
}
function providerFor(raw:string){
  try {
    const u=new URL(raw); const h=u.hostname.replace(/^www\./,'').toLowerCase();
    if (h==='youtube.com'||h==='m.youtube.com'||h==='youtu.be') return 'youtube';
    if (h==='vk.com'||h.endsWith('.vk.com')) return 'vk';
    if (h==='rutube.ru'||h.endsWith('.rutube.ru')) return 'rutube';
    if (h==='twitch.tv'||h.endsWith('.twitch.tv')) return 'twitch';
    if (/\.(mp4|webm|ogg)$/i.test(u.pathname)) return 'direct';
    return 'unknown';
  } catch { return 'unknown'; }
}
function youtubeId(raw:string){
  try{ const u=new URL(raw); if(u.hostname==='youtu.be') return u.pathname.slice(1); if(u.pathname==='/watch') return u.searchParams.get('v'); const m=u.pathname.match(/\/shorts\/([^/]+)/); return m?.[1]||null; }catch{return null}
}
async function notify(userId:string,type:NotificationType,data:any){ const n=await prisma.notification.create({data:{userId,type,data}}); io.to(`user:${userId}`).emit('notification',n); return n; }
async function roomState(roomId:string){
  const room=await prisma.room.findUnique({where:{id:roomId},include:{owner:{select:userSelect},members:{include:{user:{select:userSelect}}},videos:{orderBy:{position:'asc'},include:{adder:{select:userSelect}}}}});
  if(!room) return null;
  return { id:room.id,name:room.name,code:room.code,visibility:room.visibility,ownerId:room.ownerId,settings:room.settings,currentVideoId:room.currentVideoId,currentTime:room.currentTime,isPlaying:room.isPlaying,playbackRate:room.playbackRate,lastUpdated:room.lastUpdated,members:room.members,videos:room.videos };
}
function broadcastRoom(roomId:string,event:string,payload:any){ io.to(`room:${roomId}`).emit(event,payload); }

app.get('/api/avatars',(_,res)=>res.json(avatarList));
app.post('/api/auth/register',async(req,res)=>{
  const s=z.object({username:z.string().min(3).max(24).regex(/^[A-Za-z0-9_]+$/),password:z.string().min(8).max(72),confirmPassword:z.string(),avatar:z.string()}).safeParse(req.body);
  if(!s.success) return res.status(400).json({error:'Invalid registration data'});
  const {username,password,confirmPassword,avatar}=s.data; if(password!==confirmPassword)return res.status(400).json({error:'Passwords do not match'}); if(!avatarList.includes(avatar))return res.status(400).json({error:'Invalid avatar'});
  if(await prisma.user.findUnique({where:{username}}))return res.status(409).json({error:'Username already taken'});
  const user=await prisma.user.create({data:{username,passwordHash:await bcrypt.hash(password,12),avatar,status:'online'}});
  res.cookie('watchwpddy_session',sign(user.id),{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',maxAge:1000*60*60*24*30});
  res.json({user:{id:user.id,username:user.username,avatar:user.avatar,status:'online'}});
});
app.post('/api/auth/login',async(req,res)=>{
  const s=z.object({username:z.string(),password:z.string()}).safeParse(req.body); if(!s.success)return res.status(400).json({error:'Invalid login data'});
  const user=await prisma.user.findUnique({where:{username:s.data.username}}); if(!user||!(await bcrypt.compare(s.data.password,user.passwordHash)))return res.status(401).json({error:'Incorrect username or password'});
  await prisma.user.update({where:{id:user.id},data:{status:'online',lastSeen:new Date()}});
  res.cookie('watchwpddy_session',sign(user.id),{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',maxAge:1000*60*60*24*30}); res.json({user:{id:user.id,username:user.username,avatar:user.avatar,status:'online'}});
});
app.post('/api/auth/logout',auth,async(req,res)=>{await prisma.user.update({where:{id:(req as any).userId},data:{status:'offline',lastSeen:new Date()}}); res.clearCookie('watchwpddy_session'); res.json({ok:true});});
app.get('/api/auth/me',auth,async(req,res)=>{const user=await prisma.user.findUnique({where:{id:(req as any).userId},select:userSelect}); res.json({user});});

app.get('/api/users/search',auth,async(req,res)=>{const q=String(req.query.q||'').replace(/^@/,''); if(!q)return res.json([]); const users=await prisma.user.findMany({where:{username:{contains:q,mode:'insensitive'},NOT:{id:(req as any).userId}},select:userSelect,take:12}); res.json(users);});
app.get('/api/friends',auth,async(req,res)=>{
  const id=(req as any).userId;
  const [a,b,pending,received]=await Promise.all([
    prisma.friendship.findMany({where:{userId:id},include:{friend:{select:userSelect}}}),
    prisma.friendship.findMany({where:{friendId:id},include:{user:{select:userSelect}}}),
    prisma.friendRequest.findMany({where:{senderId:id,status:FriendStatus.PENDING},include:{receiver:{select:userSelect}}}),
    prisma.friendRequest.findMany({where:{receiverId:id,status:FriendStatus.PENDING},include:{sender:{select:userSelect}}})
  ]);
  const friends=[...a.map(x=>x.friend),...b.map(x=>x.user)]; res.json({friends,pending:pending.map(x=>x.receiver),incoming:received.map(x=>({requestId:x.id,user:x.sender}))});
});
app.post('/api/friends/request',auth,async(req,res)=>{const s=z.object({username:z.string()}).safeParse(req.body);if(!s.success)return res.status(400).json({error:'Invalid username'}); const id=(req as any).userId; const receiver=await prisma.user.findUnique({where:{username:s.data.username}}); if(!receiver||receiver.id===id)return res.status(404).json({error:'User not found'}); const exists=await prisma.friendship.findFirst({where:{OR:[{userId:id,friendId:receiver.id},{userId:receiver.id,friendId:id}]}}); if(exists)return res.status(400).json({error:'Already friends'}); const dup=await prisma.friendRequest.findFirst({where:{senderId:id,receiverId:receiver.id,status:FriendStatus.PENDING}}); if(dup)return res.status(400).json({error:'Request already sent'}); const r=await prisma.friendRequest.create({data:{senderId:id,receiverId:receiver.id}}); await notify(receiver.id,NotificationType.FRIEND_REQUEST,{requestId:r.id,username:(await prisma.user.findUnique({where:{id},select:{username:true}}))!.username}); res.json(r);});
app.post('/api/friends/accept',auth,async(req,res)=>{const s=z.object({requestId:z.string()}).safeParse(req.body);if(!s.success)return res.status(400).json({error:'Invalid request'}); const r=await prisma.friendRequest.findUnique({where:{id:s.data.requestId}});if(!r||r.receiverId!==(req as any).userId)return res.status(404).json({error:'Request not found'}); await prisma.$transaction([prisma.friendRequest.update({where:{id:r.id},data:{status:FriendStatus.ACCEPTED}}),prisma.friendship.create({data:{userId:r.senderId,friendId:r.receiverId}}),prisma.friendship.create({data:{userId:r.receiverId,friendId:r.senderId}})]); await notify(r.senderId,NotificationType.FRIEND_ACCEPTED,{username:(await prisma.user.findUnique({where:{id:(req as any).userId},select:{username:true}}))!.username}); res.json({ok:true});});
app.delete('/api/friends/:id',auth,async(req,res)=>{const id=(req as any).userId, friendId=req.params.id; await prisma.$transaction([prisma.friendship.deleteMany({where:{OR:[{userId:id,friendId},{userId:friendId,friendId:id}]}}),prisma.friendRequest.deleteMany({where:{OR:[{senderId:id,receiverId:friendId},{senderId:friendId,receiverId:id}]}})]);res.json({ok:true});});

app.get('/api/notifications',auth,async(req,res)=>{const n=await prisma.notification.findMany({where:{userId:(req as any).userId},orderBy:{createdAt:'desc'},take:30}); res.json(n);});
app.post('/api/notifications/read-all',auth,async(req,res)=>{await prisma.notification.updateMany({where:{userId:(req as any).userId,read:false},data:{read:true}});res.json({ok:true});});

app.post('/api/rooms',auth,async(req,res)=>{
  const s=z.object({name:z.string().min(1).max(80),visibility:z.enum(['PRIVATE','PUBLIC']).default('PRIVATE'),password:z.string().max(100).optional(),settings:z.any().optional()}).safeParse(req.body);if(!s.success)return res.status(400).json({error:'Invalid room data'});
  const code='WPDDY-'+Math.random().toString(36).slice(2,6).toUpperCase()+Math.random().toString(36).slice(2,4).toUpperCase(); const id=(req as any).userId;
  const room=await prisma.room.create({data:{name:s.data.name,code,passwordHash:s.data.password?await bcrypt.hash(s.data.password,12):null,visibility:s.data.visibility==='PUBLIC'?RoomVisibility.PUBLIC:RoomVisibility.PRIVATE,ownerId:id,settings:s.data.settings||{controlMode:'OWNER_ONLY',whoCanAdd:'EVERYONE',whoCanChat:'EVERYONE',whoCanInvite:'MEMBERS',autoPlayNext:true}}});
  await prisma.roomMember.create({data:{roomId:room.id,userId:id,role:RoomRole.OWNER}}); res.json(await roomState(room.id));
});
app.get('/api/rooms/mine',auth,async(req,res)=>{const id=(req as any).userId; const rooms=await prisma.room.findMany({where:{members:{some:{userId:id}}},orderBy:{updatedAt:'desc'},take:20,select:{id:true,name:true,code:true,visibility:true,ownerId:true,createdAt:true,updatedAt:true,_count:{select:{members:true}}}});res.json(rooms);});
app.get('/api/rooms/code/:code',auth,async(req,res)=>{const room=await prisma.room.findUnique({where:{code:req.params.code}});if(!room)return res.status(404).json({error:'Room not found'});res.json({id:room.id,name:room.name,code:room.code,visibility:room.visibility,requiresPassword:!!room.passwordHash});});
app.get('/api/rooms/:id',auth,async(req,res)=>{const id=(req as any).userId;const m=await prisma.roomMember.findUnique({where:{roomId_userId:{roomId:req.params.id,userId:id}}});if(!m)return res.status(403).json({error:'Not a room member'});res.json(await roomState(req.params.id));});
app.post('/api/rooms/:id/join',auth,async(req,res)=>{const id=(req as any).userId, room=await prisma.room.findUnique({where:{id:req.params.id}});if(!room)return res.status(404).json({error:'Room not found'}); if(room.passwordHash){const p=String(req.body?.password||'');if(!(await bcrypt.compare(p,room.passwordHash)))return res.status(401).json({error:'Incorrect room password'});} const existing=await prisma.roomMember.findUnique({where:{roomId_userId:{roomId:room.id,userId:id}}});if(!existing)await prisma.roomMember.create({data:{roomId:room.id,userId:id}});const u=await prisma.user.findUnique({where:{id},select:userSelect});broadcastRoom(room.id,'member:joined',{user:u});res.json(await roomState(room.id));});
app.post('/api/rooms/:id/leave',auth,async(req,res)=>{const id=(req as any).userId, roomId=req.params.id;const m=await prisma.roomMember.findUnique({where:{roomId_userId:{roomId,userId:id}}});if(!m)return res.status(404).json({error:'Not a member'}); await prisma.roomMember.delete({where:{id:m.id}}); broadcastRoom(roomId,'member:left',{userId:id}); res.json({ok:true});});
app.patch('/api/rooms/:id',auth,async(req,res)=>{const id=(req as any).userId, room=await prisma.room.findUnique({where:{id:req.params.id}});if(!room||room.ownerId!==id)return res.status(403).json({error:'Owner only'});const s=z.object({name:z.string().min(1).max(80).optional(),visibility:z.enum(['PRIVATE','PUBLIC']).optional(),settings:z.any().optional(),password:z.string().max(100).nullable().optional()}).safeParse(req.body);if(!s.success)return res.status(400).json({error:'Invalid settings'});const data:any={};if(s.data.name)data.name=s.data.name;if(s.data.visibility)data.visibility=s.data.visibility;if(s.data.settings)data.settings=s.data.settings;if(s.data.password!==undefined)data.passwordHash=s.data.password?await bcrypt.hash(s.data.password,12):null;await prisma.room.update({where:{id:room.id},data});broadcastRoom(room.id,'room:updated',await roomState(room.id));res.json(await roomState(room.id));});

app.post('/api/rooms/:id/videos',auth,async(req,res)=>{
  const id=(req as any).userId, room=await prisma.room.findUnique({where:{id:req.params.id},include:{members:true}});if(!room||!room.members.some(m=>m.userId===id))return res.status(403).json({error:'Forbidden'});const s=z.object({url:z.string().url(),title:z.string().max(200).optional()}).safeParse(req.body);if(!s.success)return res.status(400).json({error:'Invalid URL'});const provider=providerFor(s.data.url); if(provider==='unknown')return res.status(400).json({error:'This video source is not supported'});const count=await prisma.video.count({where:{roomId:room.id}});const v=await prisma.video.create({data:{roomId:room.id,url:s.data.url,provider,title:s.data.title||null,position:count,addedBy:id}});broadcastRoom(room.id,'queue:updated',await roomState(room.id));res.json(v);});
app.delete('/api/rooms/:id/videos/:videoId',auth,async(req,res)=>{const id=(req as any).userId, room=await prisma.room.findUnique({where:{id:req.params.id}});if(!room||room.ownerId!==id)return res.status(403).json({error:'Owner only'});await prisma.video.delete({where:{id:req.params.videoId}});broadcastRoom(room.id,'queue:updated',await roomState(room.id));res.json({ok:true});});
app.post('/api/rooms/:id/videos/:videoId/play',auth,async(req,res)=>{const id=(req as any).userId, room=await prisma.room.findUnique({where:{id:req.params.id}});if(!room||room.ownerId!==id)return res.status(403).json({error:'Owner only'});const video=await prisma.video.findUnique({where:{id:req.params.videoId}});if(!video||video.roomId!==room.id)return res.status(404).json({error:'Video not found'});await prisma.room.update({where:{id:room.id},data:{currentVideoId:video.id,currentTime:0,isPlaying:true,lastUpdated:new Date()}});broadcastRoom(room.id,'playback:state',await roomState(room.id));res.json(await roomState(room.id));});

app.get('/api/rooms/:id/messages',auth,async(req,res)=>{const id=(req as any).userId,m=await prisma.roomMember.findUnique({where:{roomId_userId:{roomId:req.params.id,userId:id}}});if(!m)return res.status(403).json({error:'Forbidden'});const msgs=await prisma.chatMessage.findMany({where:{roomId:req.params.id},orderBy:{createdAt:'asc'},take:100,include:{user:{select:userSelect},reactions:true}});res.json(msgs);});
app.post('/api/rooms/:id/messages',auth,async(req,res)=>{const id=(req as any).userId,m=await prisma.roomMember.findUnique({where:{roomId_userId:{roomId:req.params.id,userId:id}}});if(!m||m.muted)return res.status(403).json({error:'Chat is unavailable'});const s=z.object({message:z.string().trim().min(1).max(1000),timestamp:z.number().min(0).max(86400).nullable().optional()}).safeParse(req.body);if(!s.success)return res.status(400).json({error:'Invalid message'});const msg=await prisma.chatMessage.create({data:{roomId:req.params.id,userId:id,message:s.data.message,timestamp:s.data.timestamp??null},include:{user:{select:userSelect},reactions:true}});broadcastRoom(req.params.id,'chat:message',msg);res.json(msg);});
app.post('/api/messages/:messageId/reactions',auth,async(req,res)=>{const s=z.object({reaction:z.string().min(1).max(3)}).safeParse(req.body);if(!s.success)return res.status(400).json({error:'Invalid reaction'});const message=await prisma.chatMessage.findUnique({where:{id:req.params.messageId}});if(!message)return res.status(404).json({error:'Message not found'});const id=(req as any).userId;const ex=await prisma.reaction.findUnique({where:{messageId_userId_reaction:{messageId:message.id,userId:id,reaction:s.data.reaction}}});if(ex)await prisma.reaction.delete({where:{id:ex.id}});else await prisma.reaction.create({data:{messageId:message.id,userId:id,reaction:s.data.reaction}});const reactions=await prisma.reaction.findMany({where:{messageId:message.id}});broadcastRoom(message.roomId,'chat:reaction',{messageId:message.id,reactions});res.json(reactions);});

io.use((socket,next)=>{try{const cookie=socket.handshake.headers.cookie||'';const m=cookie.match(/watchwpddy_session=([^;]+)/);if(!m)return next(new Error('Unauthorized'));const p=jwt.verify(decodeURIComponent(m[1]),JWT_SECRET) as any;(socket.data as any).userId=p.userId;next();}catch{next(new Error('Unauthorized'));}});
io.on('connection',async socket=>{const userId=socket.data.userId as string;socket.join(`user:${userId}`);await prisma.user.update({where:{id:userId},data:{status:'online',lastSeen:new Date()}});socket.on('room:join',async(roomId:string)=>{const m=await prisma.roomMember.findUnique({where:{roomId_userId:{roomId,userId}}});if(m){socket.join(`room:${roomId}`);socket.emit('room:state',await roomState(roomId));}});
  socket.on('playback:command',async(payload:{roomId:string,action:'play'|'pause'|'seek'|'sync',time?:number})=>{const room=await prisma.room.findUnique({where:{id:payload.roomId}});if(!room)return;const m=await prisma.roomMember.findUnique({where:{roomId_userId:{roomId:room.id,userId}}});if(!m)return;const settings:any=room.settings||{};if(settings.controlMode!=='EVERYONE'&&room.ownerId!==userId)return;const data:any={lastUpdated:new Date()};if(typeof payload.time==='number')data.currentTime=Math.max(0,payload.time);if(payload.action==='play')data.isPlaying=true;if(payload.action==='pause')data.isPlaying=false;await prisma.room.update({where:{id:room.id},data});broadcastRoom(room.id,'playback:state',await roomState(room.id));
  });
  socket.on('disconnect',async()=>{const count=io.sockets.sockets.values();let online=false;for(const s of count){if(s.data.userId===userId){online=true;break;}}if(!online){await prisma.user.update({where:{id:userId},data:{status:'offline',lastSeen:new Date()}});}});
});

const clientDist = path.resolve(process.cwd(),'client/dist');
app.use(express.static(clientDist));
app.use((req,res,next)=>{if(req.path.startsWith('/api'))return res.status(404).end();next();});
app.use((req,res)=>{res.sendFile(path.join(clientDist,'index.html'));});

server.listen(PORT,()=>console.log(`WatchWPDDY server listening on http://localhost:${PORT}`));
