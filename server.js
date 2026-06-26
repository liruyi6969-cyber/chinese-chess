// ==================== 中国象棋联机服务器 ====================
// 启动: node server.js
// 端口: 3456（可通过 PORT 环境变量修改）
// 同时提供 HTTP 页面 + WebSocket 联机服务
// 监听 0.0.0.0，局域网内其他设备可直接连接

const http = require('http');
const { WebSocketServer } = require('ws');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const PORT = process.env.PORT || 3456;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) { fs.mkdirSync(DATA_DIR, { recursive: true }); }
const DATA_FILE = path.join(DATA_DIR, 'users.json');
const TOKEN_EXPIRY = 24 * 60 * 60 * 1000; // 24小时
const ROOM_EXPIRY = 30 * 60 * 1000; // 房间30分钟无活动自动清理

// ==================== 网络接口检测 ====================
function getLocalIPs() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const [name, addrs] of Object.entries(interfaces)) {
    for (const addr of addrs) {
      if (addr.family === 'IPv4' && !addr.internal) {
        ips.push({ name, ip: addr.address });
      }
    }
  }
  return ips;
}

// ==================== HTTP 服务器 ====================
const server = http.createServer((req, res) => {
  // CORS 头 — 允许任意来源访问（局域网场景必需）
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'GET' && req.url === '/manifest.json') {
    try {
      const data = fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(data);
    } catch (e) { res.writeHead(404); res.end('Not found'); }
  } else if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html' || req.url === '/chess.html')) {
    const htmlPath = path.join(__dirname, 'chess.html');
    try {
      const html = fs.readFileSync(htmlPath, 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    } catch (e) {
      res.writeHead(500);
      res.end('无法加载 chess.html');
    }
  } else if (req.method === 'GET' && req.url.startsWith('/tuli/')) {
    // 提供棋面背景图片（F:\JAVAlianxi\tuli）
    const filePath = path.join('F:\\', 'JAVAlianxi', 'tuli', path.basename(req.url));
    try {
      const ext = path.extname(filePath).toLowerCase();
      const mime = { '.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.gif':'image/gif','.webp':'image/webp' }[ext] || 'application/octet-stream';
      const data = fs.readFileSync(filePath);
      res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'max-age=3600' });
      res.end(data);
    } catch (e) { res.writeHead(404); res.end('Image not found'); }
  } else if (req.method === 'GET' && req.url.startsWith('/Pictures/')) {
    // 提供棋子图片
    const filePath = path.join(__dirname, req.url);
    try {
      const ext = path.extname(filePath).toLowerCase();
      const mime = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp' }[ext] || 'application/octet-stream';
      const data = fs.readFileSync(filePath);
      res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'max-age=3600' });
      res.end(data);
    } catch (e) {
      res.writeHead(404);
      res.end('File not found');
    }
  } else if (req.method === 'GET' && req.url === '/api/ip') {
    // 返回服务器局域网 IP，方便手机端获取连接地址
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ips: getLocalIPs(), port: PORT }));
  } else {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('🏯 中国象棋服务器运行中\nWebSocket: ws://' + req.headers.host + '\n');
  }
});

const wss = new WebSocketServer({ server });

// 监听 0.0.0.0 使局域网设备可连接
server.listen(PORT, '0.0.0.0', () => {
  console.log('╔══════════════════════════════════════╗');
  console.log('║   🏯 中国象棋联机服务器已启动      ║');
  console.log('╠══════════════════════════════════════╣');
  console.log(`║   页面: http://localhost:${PORT}`);

  const ips = getLocalIPs();
  if (ips.length > 0) {
    console.log('║   局域网地址:');
    ips.forEach(({ name, ip }) => {
      const url = `http://${ip}:${PORT}`;
      console.log(`║     ${name}: ${url}`);
    });
    console.log('║   📱 手机浏览器打开上述地址即可联机');
  } else {
    console.log('║   ⚠️  未检测到局域网IP，检查网络连接');
  }
  console.log('║   WebSocket: ws://0.0.0.0:' + PORT);
  console.log('╚══════════════════════════════════════╝');
});

// ==================== 心跳检测 ====================
// 20秒间隔，防止移动网络中间路由断开空闲连接
const heartbeat = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) { ws.terminate(); return; }
    ws.isAlive = false;
    ws.ping();
  });
}, 20000);

// ==================== 房间过期清理 ====================
setInterval(() => {
  const now = Date.now();
  for (const [roomId, room] of rooms) {
    if (now - room.createdAt > ROOM_EXPIRY) {
      // 通知双方房间过期
      if (room.host && room.host.readyState === 1) {
        send(room.host, { type: 'error', message: '房间已过期，请重新创建' });
      }
      if (room.guest && room.guest.readyState === 1) {
        send(room.guest, { type: 'error', message: '房间已过期，请重新创建' });
      }
      rooms.delete(roomId);
      console.log(`[${ts()}] 房间 ${roomId} 已过期清理`);
    }
  }
}, 60000); // 每分钟检查一次

// ==================== 用户管理 ====================
let users = {};

function loadUsers() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      users = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      console.log(`📋 已加载 ${Object.keys(users).length} 个用户`);
    }
  } catch (e) {
    console.error('加载用户数据失败:', e.message);
    users = {};
  }
}

function saveUsers() {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(users, null, 2), 'utf8');
  } catch (e) {
    console.error('保存用户数据失败:', e.message);
  }
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

function findUserByToken(token) {
  if (!token) return null;
  const now = Date.now();
  for (const [username, data] of Object.entries(users)) {
    if (data.token === token && data.tokenExpiry > now) {
      return { username, data };
    }
  }
  return null;
}

// 启动时加载
loadUsers();

// ==================== 房间管理 ====================
// Map<roomId, { host, guest, hostName, guestName, createdAt }>
const rooms = new Map();
const wsState = new Map();   // WebSocket -> { room, role, user }
const matchQueue = [];     // FIFO matchmaking queue

function generateRoom() {
  for (let i = 0; i < 100; i++) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    if (!rooms.has(code)) return code;
  }
  return null;
}

function tryMatch() {
  if (matchQueue.length < 2) return;

  const hostEntry = matchQueue.shift();
  const guestEntry = matchQueue.shift();

  // Verify both connections still alive
  if (hostEntry.ws.readyState !== 1 || guestEntry.ws.readyState !== 1) {
    if (hostEntry.ws.readyState === 1) {
      matchQueue.unshift(hostEntry);
      send(hostEntry.ws, { type: 'match_queued', position: 1 });
    }
    if (guestEntry.ws.readyState === 1) {
      matchQueue.unshift(guestEntry);
      send(guestEntry.ws, { type: 'match_queued', position: 1 });
    }
    return;
  }

  // Auto-create room
  const room = generateRoom();
  if (!room) {
    matchQueue.unshift(guestEntry);
    matchQueue.unshift(hostEntry);
    send(hostEntry.ws, { type: 'error', message: '服务器繁忙，请稍后再试' });
    send(guestEntry.ws, { type: 'error', message: '服务器繁忙，请稍后再试' });
    return;
  }

  rooms.set(room, {
    host: hostEntry.ws,
    guest: guestEntry.ws,
    hostName: hostEntry.username,
    hostNickname: hostEntry.nickname,
    hostAvatar: hostEntry.avatar,
    guestName: guestEntry.username,
    guestNickname: guestEntry.nickname,
    guestAvatar: guestEntry.avatar,
    hostStats: hostEntry.stats,
    guestStats: guestEntry.stats,
    createdAt: Date.now()
  });

  // Bind room/role to both connections via wsState
  const hostState = wsState.get(hostEntry.ws);
  if (hostState) { hostState.room = room; hostState.role = 'host'; }
  const guestState = wsState.get(guestEntry.ws);
  if (guestState) { guestState.room = room; guestState.role = 'guest'; }

  // Randomize red/black
  const hostRed = Math.random() < 0.5;
  const hostSide = hostRed ? 8 : 16;
  const guestSide = hostRed ? 16 : 8;

  const hostOppStats = guestEntry.stats || { gamesPlayed: 0, gamesWon: 0, rating: 1000 };
  const guestOppStats = hostEntry.stats || { gamesPlayed: 0, gamesWon: 0, rating: 1000 };

  send(hostEntry.ws, {
    type: 'match_found',
    room,
    playerSide: hostSide,
    opponentName: guestEntry.username,
    opponentNickname: guestEntry.nickname,
    opponentAvatar: guestEntry.avatar,
    opponentStats: hostOppStats
  });

  send(guestEntry.ws, {
    type: 'match_found',
    room,
    playerSide: guestSide,
    opponentName: hostEntry.username,
    opponentNickname: hostEntry.nickname,
    opponentAvatar: hostEntry.avatar,
    opponentStats: guestOppStats
  });

  console.log(`[${ts()}] 匹配成功 — 房间 ${room}: ${hostEntry.username || '匿名'} vs ${guestEntry.username || '匿名'}`);

  // If more than 2 in queue, keep matching
  if (matchQueue.length >= 2) tryMatch();
}

function send(ws, data) {
  if (ws && ws.readyState === 1) {
    try {
      ws.send(JSON.stringify(data));
    } catch (e) {
      console.error(`[${ts()}] 发送消息失败:`, e.message);
    }
  }
}

// ==================== 消息处理 ====================
wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  const state = { room: null, role: null, user: null };
  wsState.set(ws, state);

  console.log(`[${ts()}] 新连接`);

  // 发送服务器信息（局域网IP等）
  send(ws, {
    type: 'server_info',
    ips: getLocalIPs(),
    port: PORT
  });

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch (e) { return; }

    switch (msg.type) {

      // ==================== 认证 ====================

      case 'register': {
        const username = (msg.username || '').trim();
        const nickname = (msg.nickname || '').trim();
        const avatar = msg.avatar || 0;
        const password = msg.password || '';
        const phone = (msg.phone || '').trim();

        // 验证：用户名只能用英文字母
        if (!/^[a-zA-Z]+$/.test(username)) {
          send(ws, { type: 'register_result', success: false, message: '用户名只能用英文字母' });
          return;
        }
        if (username.length < 2) {
          send(ws, { type: 'register_result', success: false, message: '用户名至少2个字符' });
          return;
        }
        if (!nickname) {
          send(ws, { type: 'register_result', success: false, message: '请输入昵称' });
          return;
        }
        if (password.length < 4) {
          send(ws, { type: 'register_result', success: false, message: '密码至少4个字符' });
          return;
        }
        if (!/^\d{11}$/.test(phone)) {
          send(ws, { type: 'register_result', success: false, message: '请输入正确的11位手机号' });
          return;
        }
        if (users[username]) {
          send(ws, { type: 'register_result', success: false, message: '用户名已存在' });
          return;
        }

        const salt = crypto.randomBytes(16).toString('hex');
        const passwordHash = hashPassword(password, salt);
        users[username] = {
          nickname,
          avatar,
          passwordHash,
          salt,
          phone,
          createdAt: new Date().toISOString(),
          token: null,
          tokenExpiry: 0,
          gamesPlayed: 0,
          gamesWon: 0,
          rating: 1000
        };
        saveUsers();
        console.log(`[${ts()}] 新用户注册: ${username}（${nickname}）`);
        send(ws, { type: 'register_result', success: true, message: '注册成功！' });
        break;
      }

      case 'login': {
        const username = (msg.username || '').trim();
        const password = msg.password || '';

        if (!username || !password) {
          send(ws, { type: 'login_result', success: false, message: '请输入用户名和密码' });
          return;
        }
        const user = users[username];
        if (!user) {
          send(ws, { type: 'login_result', success: false, message: '用户名不存在' });
          return;
        }
        const h = hashPassword(password, user.salt);
        if (h !== user.passwordHash) {
          send(ws, { type: 'login_result', success: false, message: '密码错误' });
          return;
        }

        const token = generateToken();
        user.token = token;
        user.tokenExpiry = Date.now() + TOKEN_EXPIRY;
        saveUsers();
        state.user = username;
        console.log(`[${ts()}] 用户登录: ${username}`);
        send(ws, { type: 'login_result', success: true, username, nickname: user.nickname, avatar: user.avatar || 0, token, message: '登录成功！' });
        break;
      }

      case 'forgot_password': {
        const phone = (msg.phone || '').trim();
        if (!/^\d{11}$/.test(phone)) {
          send(ws, { type: 'forgot_password_result', success: false, message: '请输入正确的11位手机号' });
          return;
        }
        // 查找手机号对应的用户
        let found = null;
        for (const [uname, data] of Object.entries(users)) {
          if (data.phone === phone) { found = uname; break; }
        }
        if (!found) {
          send(ws, { type: 'forgot_password_result', success: false, message: '该手机号未注册' });
          return;
        }
        send(ws, { type: 'forgot_password_result', success: true, username: found, message: '验证成功' });
        break;
      }

      case 'reset_password': {
        const phone = (msg.phone || '').trim();
        const newPassword = msg.newPassword || '';

        if (newPassword.length < 4) {
          send(ws, { type: 'reset_password_result', success: false, message: '密码至少4个字符' });
          return;
        }
        // 查找用户
        let found = null;
        for (const [uname, data] of Object.entries(users)) {
          if (data.phone === phone) { found = uname; break; }
        }
        if (!found) {
          send(ws, { type: 'reset_password_result', success: false, message: '该手机号未注册' });
          return;
        }
        const user = users[found];
        const newSalt = crypto.randomBytes(16).toString('hex');
        user.salt = newSalt;
        user.passwordHash = hashPassword(newPassword, newSalt);
        user.token = null;
        user.tokenExpiry = 0;
        saveUsers();
        console.log(`[${ts()}] 用户 ${found} 重置密码`);
        send(ws, { type: 'reset_password_result', success: true, message: '密码重置成功！请重新登录' });
        break;
      }

      case 'logout': {
        if (state.user && users[state.user]) {
          users[state.user].token = null;
          users[state.user].tokenExpiry = 0;
          saveUsers();
        }
        state.user = null;
        send(ws, { type: 'logout_result' });
        console.log(`[${ts()}] 用户登出`);
        break;
      }

      case 'auth_reconnect': {
        const found = findUserByToken(msg.token);
        if (found) {
          state.user = found.username;
          send(ws, { type: 'auth_reconnect_result', success: true, username: found.username, nickname: found.data.nickname, avatar: found.data.avatar || 0 });
          console.log(`[${ts()}] 用户重连: ${found.username}`);
        } else {
          send(ws, { type: 'auth_reconnect_result', success: false, message: '令牌已过期，请重新登录' });
        }
        break;
      }

      // ==================== 匹配对战 ====================

      case 'match_queue': {
        if (state.room) { send(ws, { type: 'error', message: '你已在房间中' }); return; }
        // Prevent double-queue
        if (matchQueue.find(q => q.ws === ws)) {
          send(ws, { type: 'error', message: '你已在匹配队列中' });
          return;
        }
        const userData = state.user && users[state.user] ? users[state.user] : null;
        matchQueue.push({
          ws,
          username: state.user,
          nickname: userData ? userData.nickname : null,
          avatar: userData ? (userData.avatar || 0) : 0,
          stats: userData ? {
            gamesPlayed: userData.gamesPlayed || 0,
            gamesWon: userData.gamesWon || 0,
            rating: userData.rating || 1000,
            createdAt: userData.createdAt
          } : null,
          joinedAt: Date.now()
        });
        send(ws, { type: 'match_queued', position: matchQueue.length });
        console.log(`[${ts()}] 玩家 ${state.user || '匿名'} 加入匹配队列 (位置 ${matchQueue.length})`);
        tryMatch();
        break;
      }

      case 'match_cancel': {
        const idx = matchQueue.findIndex(q => q.ws === ws);
        if (idx !== -1) {
          matchQueue.splice(idx, 1);
          send(ws, { type: 'match_cancelled' });
          console.log(`[${ts()}] 玩家 ${state.user || '匿名'} 取消匹配`);
        }
        break;
      }

      // ==================== 房间 ====================

      case 'create_room': {
        if (state.room) { send(ws, { type: 'error', message: '你已在房间中' }); return; }
        const room = generateRoom();
        if (!room) { send(ws, { type: 'error', message: '服务器满，请稍后再试' }); return; }
        const hostData = state.user && users[state.user] ? users[state.user] : null;
        rooms.set(room, {
          host: ws,
          guest: null,
          hostName: state.user,
          hostNickname: hostData ? hostData.nickname : null,
          hostAvatar: hostData ? (hostData.avatar || 0) : 0,
          guestName: null,
          guestNickname: null,
          guestAvatar: 0,
          createdAt: Date.now()
        });
        state.room = room;
        state.role = 'host';
        send(ws, { type: 'room_created', room, playerSide: 8 }); // RED=8
        console.log(`[${ts()}] 房间 ${room} 已创建（${state.user || '匿名'}）`);
        break;
      }

      case 'join_room': {
        if (state.room) { send(ws, { type: 'error', message: '你已在房间中' }); return; }
        const room = msg.room;
        if (!room || !rooms.has(room)) {
          send(ws, { type: 'error', message: '房间不存在，请检查房间号' });
          return;
        }
        const r = rooms.get(room);
        if (r.guest) {
          send(ws, { type: 'error', message: '房间已满' });
          return;
        }
        r.guest = ws;
        r.guestName = state.user;
        r.createdAt = Date.now(); // 刷新活动时间
        state.room = room;
        state.role = 'guest';

        const guestData = state.user && users[state.user] ? users[state.user] : null;
        r.guestNickname = guestData ? guestData.nickname : null;
        r.guestAvatar = guestData ? (guestData.avatar || 0) : 0;
        r.guestStats = guestData ? { gamesPlayed: guestData.gamesPlayed||0, gamesWon: guestData.gamesWon||0, rating: guestData.rating||1000, createdAt: guestData.createdAt } : null;
        const hostData2 = users[r.hostName];
        r.hostStats = hostData2 ? { gamesPlayed: hostData2.gamesPlayed||0, gamesWon: hostData2.gamesWon||0, rating: hostData2.rating||1000, createdAt: hostData2.createdAt } : null;
        const oppStats = r.hostStats || { gamesPlayed:0, gamesWon:0, rating:1000 };
        const guestStatsForHost = r.guestStats || { gamesPlayed:0, gamesWon:0, rating:1000 };
        send(r.host, { type: 'opponent_joined', opponentName: state.user, opponentNickname: r.guestNickname, opponentAvatar: r.guestAvatar, opponentStats: guestStatsForHost });
        // 随机分配红黑方
        const hostRed = Math.random() < 0.5;
        const hostSide = hostRed ? 8 : 16;
        const guestSide = hostRed ? 16 : 8;
        send(r.host, { type: 'game_start', playerSide: hostSide, opponentName: r.guestName, opponentNickname: r.guestNickname, opponentAvatar: r.guestAvatar, opponentStats: guestStatsForHost });
        send(r.guest, { type: 'game_start', playerSide: guestSide, opponentName: r.hostName, opponentNickname: r.hostNickname, opponentAvatar: r.hostAvatar, opponentStats: oppStats });
        console.log(`[${ts()}] 房间 ${room} 对手加入（${state.user || '匿名'}），对局开始`);
        break;
      }

      case 'move': {
        if (!state.room) { send(ws, { type: 'error', message: '不在任何房间中' }); return; }
        const r = rooms.get(state.room);
        if (!r) return;
        r.createdAt = Date.now(); // 刷新活动时间
        const opponent = state.role === 'host' ? r.guest : r.host;
        if (opponent) {
          send(opponent, { type: 'move', fr: msg.fr, fc: msg.fc, tr: msg.tr, tc: msg.tc });
        }
        break;
      }

      case 'new_game': {
        if (!state.room) { send(ws, { type: 'error', message: '不在任何房间中' }); return; }
        const r = rooms.get(state.room);
        if (!r) return;
        r.createdAt = Date.now(); // 刷新活动时间
        // 随机分配红黑方
        const hostRed2 = Math.random() < 0.5;
        const hSide = hostRed2 ? 8 : 16;
        const gSide = hostRed2 ? 16 : 8;
        send(r.host, { type: 'new_game', playerSide: hSide });
        if (r.guest) send(r.guest, { type: 'new_game', playerSide: gSide });
        console.log(`[${ts()}] 房间 ${state.room} 新一局开始`);
        break;
      }

      case 'undo_request': {
        if (!state.room) return;
        const r = rooms.get(state.room);
        if (!r) return;
        r.createdAt = Date.now();
        const opponent = state.role === 'host' ? r.guest : r.host;
        if (opponent) {
          send(opponent, { type: 'undo_request', from: state.user || '对手' });
        }
        break;
      }

      case 'game_over': {
        if (!state.room) return;
        const r4 = rooms.get(state.room);
        if (!r4) return;
        const opp4 = state.role === 'host' ? r4.guest : r4.host;
        if (opp4) send(opp4, { type: 'game_over', reason: msg.reason, winner: msg.winner });
        break;
      }

      case 'side_switch_request': {
        if (!state.room) return;
        const r2 = rooms.get(state.room);
        if (!r2) return;
        r2.createdAt = Date.now();
        const opp2 = state.role === 'host' ? r2.guest : r2.host;
        if (opp2) {
          send(opp2, { type: 'side_switch_request', from: state.user || '对手' });
        }
        break;
      }

      case 'side_switch_response': {
        if (!state.room) return;
        const r3 = rooms.get(state.room);
        if (!r3) return;
        r3.createdAt = Date.now();
        const opp3 = state.role === 'host' ? r3.guest : r3.host;
        if (opp3) {
          send(opp3, { type: 'side_switch_response', accept: msg.accept });
        }
        break;
      }

      case 'undo_response': {
        if (!state.room) return;
        const r = rooms.get(state.room);
        if (!r) return;
        r.createdAt = Date.now();
        const opponent = state.role === 'host' ? r.guest : r.host;
        if (opponent) {
          send(opponent, { type: 'undo_response', accept: msg.accept });
        }
        break;
      }

      // ==================== WebRTC 信令转发（自动 P2P 协商） ====================
      case 'webrtc_offer':
      case 'webrtc_answer':
      case 'webrtc_ice': {
        if (!state.room) return;
        const r = rooms.get(state.room);
        if (!r) return;
        const opponent = state.role === 'host' ? r.guest : r.host;
        if (opponent) {
          send(opponent, { type: msg.type, data: msg.data });
        }
        break;
      }

      default:
        break;
    }
  });

  ws.on('close', () => {
    // Remove from matchmaking queue
    const qIdx = matchQueue.findIndex(q => q.ws === ws);
    if (qIdx !== -1) {
      matchQueue.splice(qIdx, 1);
      console.log(`[${ts()}] 匹配队列移除断线玩家 ${state.user || '匿名'}`);
    }
    wsState.delete(ws);
    if (state.room && rooms.has(state.room)) {
      const r = rooms.get(state.room);
      if (state.role === 'host') {
        if (r.guest) send(r.guest, { type: 'opponent_disconnected' });
        rooms.delete(state.room);
        console.log(`[${ts()}] 房间 ${state.room} 已关闭（房主离开）`);
      } else {
        if (r.host) send(r.host, { type: 'opponent_disconnected' });
        r.guest = null;
        r.guestName = null;
        console.log(`[${ts()}] 房间 ${state.room} 对手离开`);
      }
    }
    console.log(`[${ts()}] 连接断开${state.user ? ' (' + state.user + ')' : ''}`);
  });

  ws.on('error', (err) => {
    console.error(`[${ts()}] WebSocket 错误:`, err.message);
  });
});

function ts() {
  return new Date().toLocaleTimeString('zh-CN', { hour12: false });
}
