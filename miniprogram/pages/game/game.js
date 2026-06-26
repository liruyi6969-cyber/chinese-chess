const M = require('../../utils/engine');

Page({
  data: {
    statusText: '红方走棋',
    statusDetail: '',
    capturedText: '',
    aiLevels: ['简单', '中等', '困难'],
    aiLevel: 1,
    mode: 'pvp',
    onlineStatus: '',      // 联机状态文字
    showRoomPanel: false,  // 显示房间面板
    roomCode: '',          // 4位房号
    btnShareText: '分享给好友'
  },

  // 游戏状态
  board: null, currentSide: M.RED,
  selR: -1, selC: -1, gameOver: false,
  playerSide: M.RED, aiLevel: 1,
  history: [], capRed: [], capBlack: [],
  aiThinking: false,
  canvas: null, ctx: null, cw: 0, ch: 0, pad: 0,

  // 联机状态
  roomId: '',              // 云数据库文档ID
  roomWatcher: null,       // 数据库监听器
  isHost: false,

  onLoad(options) {
    const mode = options.mode || 'pvp';
    this.setData({ mode });
    if (mode === 'ai') this.playerSide = M.RED;
    if (mode === 'online' && options.roomId) {
      // 从分享链接进入，自动加入房间
      this.setData({ roomCode: options.roomId });
    }
    this.initGame();
    this.initCanvas();

    if (mode === 'online') {
      if (options.roomId) {
        this.joinRoom(options.roomId);
      }
    }
  },

  initGame() {
    this.board = M.initBoard();
    this.currentSide = M.RED;
    this.selR = -1; this.selC = -1;
    this.gameOver = false;
    this.history = [];
    this.capRed = []; this.capBlack = [];
    this.aiThinking = false;
    this.updateStatus();
  },

  initCanvas() {
    const query = wx.createSelectorQuery();
    query.select('#boardCanvas').fields({ node: true, size: true }).exec(res => {
      if (!res[0] || !res[0].node) return;
      const canvas = res[0].node;
      const ctx = canvas.getContext('2d');
      const dpr = wx.getSystemInfoSync().pixelRatio;
      canvas.width = res[0].width * dpr;
      canvas.height = res[0].height * dpr;
      ctx.scale(dpr, dpr);
      this.canvas = canvas; this.ctx = ctx;
      this.cw = (res[0].width - 44) / 8;
      this.ch = (res[0].height - 44) / 9;
      this.pad = 22;
      this.draw();
    });
  },

  // ========== 绘制 ==========
  draw() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const w = this.canvas.width / (wx.getSystemInfoSync().pixelRatio);
    const h = this.canvas.height / (wx.getSystemInfoSync().pixelRatio);
    const { pad, cw, ch, board, selR, selC } = this;
    const pr = Math.min(cw, ch) * 0.43;

    ctx.fillStyle = '#f0d9a0';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f0d9a0';
    ctx.fillRect(pad - 9, pad - 9, cw * 8 + 18, ch * 9 + 18);

    ctx.strokeStyle = '#5c3d2e'; ctx.lineWidth = 1;
    for (let r = 0; r <= 9; r++) {
      const y = pad + r * ch;
      ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(pad + cw * 8, y); ctx.stroke();
    }
    for (let c = 0; c <= 8; c++) {
      const x = pad + c * cw;
      if (c === 0 || c === 8) {
        ctx.beginPath(); ctx.moveTo(x, pad); ctx.lineTo(x, pad + ch * 9); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.moveTo(x, pad); ctx.lineTo(x, pad + ch * 4); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, pad + ch * 5); ctx.lineTo(x, pad + ch * 9); ctx.stroke();
      }
    }
    ctx.lineWidth = 0.8;
    [[0,2],[7,9]].forEach(([r1,r2]) => {
      const x1=pad+3*cw, x2=pad+5*cw, y1=pad+r1*ch, y2=pad+r2*ch;
      ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x2,y1); ctx.lineTo(x1,y2); ctx.stroke();
    });
    ctx.fillStyle = '#5c3d2e';
    ctx.font = `bold ${ch*0.5}px "KaiTi"`;
    ctx.textAlign = 'center';
    ctx.fillText('楚  河', pad + cw * 1.25, pad + ch * 4.7);
    ctx.fillText('汉  界', pad + cw * 6.75, pad + ch * 4.7);

    if (selR >= 0 && selC >= 0) {
      const moves = M.genMoves(board, this.currentSide).filter(m => m.fr === selR && m.fc === selC);
      for (const m of moves) {
        const x = pad + m.tc * cw, y = pad + m.tr * ch;
        if (board[m.tr][m.tc] !== M.EMPTY) {
          ctx.fillStyle = 'rgba(244,67,54,0.3)';
          ctx.beginPath(); ctx.arc(x, y, pr + 3, 0, Math.PI*2); ctx.fill();
          ctx.strokeStyle = 'rgba(244,67,54,0.6)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(x, y, pr + 3, 0, Math.PI*2); ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(76,175,80,0.4)';
          ctx.beginPath(); ctx.arc(x, y, pr * 0.35, 0, Math.PI*2); ctx.fill();
        }
      }
    }
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 9; c++) {
        const piece = board[r][c];
        if (!piece) continue;
        this.drawPiece(ctx, pad + c * cw, pad + r * ch, pr, piece, r === selR && c === selC);
      }
    }
    if (selR >= 0 && selC >= 0) {
      const x = pad + selC * cw, y = pad + selR * ch;
      ctx.strokeStyle = '#ff9800'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, pr + 3, 0, Math.PI*2); ctx.stroke();
    }
    if (this.history.length > 0) {
      const last = this.history[this.history.length - 1];
      ctx.fillStyle = 'rgba(255,193,7,0.35)';
      [[last.fr,last.fc],[last.tr,last.tc]].forEach(([r,c]) => {
        ctx.beginPath(); ctx.arc(pad + c * cw, pad + r * ch, pr + 2, 0, Math.PI*2); ctx.fill();
      });
    }
  },

  drawPiece(ctx, x, y, r, piece, selected) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.arc(x + 2, y + 2, r, 0, Math.PI*2); ctx.fill();
    const g = ctx.createRadialGradient(x - r*0.3, y - r*0.3, r*0.1, x, y, r);
    g.addColorStop(0, '#fffef5'); g.addColorStop(1, '#d4c89c');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.fill();
    ctx.strokeStyle = '#8b6f3c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.stroke();
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, r * 0.78, 0, Math.PI*2); ctx.stroke();
    ctx.fillStyle = M.color(piece) === M.RED ? '#b53c3c' : '#1a1a2e';
    ctx.font = `bold ${r * 1.1}px "KaiTi"`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(M.NAMES[piece], x, y + (selected ? -3 : 0));
    ctx.restore();
  },

  // ========== 触摸 ==========
  onTouchStart(e) {
    if (this.gameOver || this.aiThinking) return;
    // 联机模式：不是自己走棋时忽略
    if (this.data.mode === 'online' && !this.gameOver && this.currentSide !== this.playerSide) return;
    if (this.data.mode === 'ai' && this.currentSide !== this.playerSide) return;

    const touch = e.touches[0];
    const c = Math.round((touch.x - this.pad) / this.cw);
    const r = Math.round((touch.y - this.pad) / this.ch);
    if (r < 0 || r > 9 || c < 0 || c > 8) return;

    if (this.selR >= 0 && this.selC >= 0) {
      if (M.tryMove(this.board, this.selR, this.selC, r, c)) {
        const moveData = { fr: this.selR, fc: this.selC, tr: r, tc: c };
        this.applyMove(this.selR, this.selC, r, c);
        this.selR = -1; this.selC = -1;
        this.draw();
        this.afterMove(moveData);
        return;
      }
      if (this.board[r][c] !== M.EMPTY && M.color(this.board[r][c]) === this.currentSide) {
        this.selR = r; this.selC = c; this.draw(); return;
      }
      this.selR = -1; this.selC = -1; this.draw(); return;
    }
    if (this.board[r][c] !== M.EMPTY && M.color(this.board[r][c]) === this.currentSide) {
      this.selR = r; this.selC = c; this.draw();
    }
  },

  applyMove(fr, fc, tr, tc) {
    const captured = this.board[tr][tc];
    const piece = this.board[fr][fc];
    this.history.push({ fr, fc, tr, tc, piece, captured });
    if (captured !== M.EMPTY) {
      (M.color(captured) === M.BLACK ? this.capRed : this.capBlack).push(captured);
    }
    this.board[tr][tc] = piece;
    this.board[fr][fc] = M.EMPTY;
    this.currentSide = M.enemy(this.currentSide);
  },

  afterMove(moveData) {
    this.updateStatus();
    if (M.isCheckmate(this.board, this.currentSide)) {
      this.gameOver = true;
      const winner = M.enemy(this.currentSide);
      this.setData({ statusText: `${winner === M.RED ? '红方' : '黑方'}获胜！🏆`, statusDetail: '绝杀' });
      wx.showToast({ title: `${winner === M.RED ? '红方' : '黑方'}获胜！`, icon: 'none' });
      // 联机模式更新房间状态
      if (this.data.mode === 'online' && this.roomId) this.updateRoom({ status: 'ended', winner });
      return;
    }
    if (M.isChecked(this.board, this.currentSide)) {
      wx.showToast({ title: '将军！', icon: 'none', duration: 1000 });
    }
    // 联机模式：同步走棋到云端
    if (this.data.mode === 'online' && moveData && this.roomId) {
      this.syncMove(moveData);
    }
    // AI
    if (!this.gameOver && this.data.mode === 'ai' && this.currentSide !== this.playerSide) {
      this.aiThinking = true;
      setTimeout(() => {
        const m = M.aiMove(this.board, this.currentSide, this.aiLevel);
        if (m) { this.applyMove(m.fr, m.fc, m.tr, m.tc); this.draw(); this.afterMove(); }
        this.aiThinking = false;
      }, 300);
    }
  },

  updateStatus() {
    const md = this.data.mode === 'ai' ? `人机 · ${['','简单','中等','困难'][this.aiLevel]}` :
               this.data.mode === 'online' ? '联机对战' : '双人对战';
    const check = M.isChecked(this.board, this.currentSide) && !this.gameOver ? ' · 将军!' : '';
    this.setData({
      statusText: this.gameOver ? `${M.enemy(this.currentSide)===M.RED?'红方':'黑方'}获胜！🏆` :
                  this.aiThinking ? '🤖 AI思考中…' :
                  `${this.currentSide===M.RED?'红方':'黑方'}走棋`,
      statusDetail: md + check,
      capturedText: this.capRed.map(p => M.NAMES[p]).join(' ') + ' | ' + this.capBlack.map(p => M.NAMES[p]).join(' ')
    });
  },

  // ========== 联机：云开发实时数据库 ==========
  async createRoom() {
    if (!this.checkCloud()) return;
    const db = wx.cloud.database();
    const openid = (await wx.cloud.callFunction({ name: 'getOpenId' })).result.openid;
    const roomCode = String(Math.floor(1000 + Math.random() * 9000));

    try {
      const res = await db.collection('rooms').add({
        data: {
          roomCode,
          hostOpenId: openid,
          guestOpenId: '',
          status: 'waiting',
          board: M.initBoard(),
          currentSide: M.RED,
          history: [],
          lastMove: null,
          createdAt: db.serverDate()
        }
      });
      this.roomId = res._id;
      this.isHost = true;
      this.playerSide = M.RED;
      this.setData({
        roomCode,
        onlineStatus: '等待好友加入…',
        showRoomPanel: false
      });
      wx.showToast({ title: '房间已创建', icon: 'success' });
      // 开始监听房间变化
      this.watchRoom();
      // 更新分享参数
      this.updateShareInfo();
    } catch(e) {
      console.error('创建房间失败:', e);
      wx.showToast({ title: '创建失败，请检查云开发', icon: 'none' });
    }
  },

  async joinRoom(roomCode) {
    if (!this.checkCloud()) return;
    const db = wx.cloud.database();
    try {
      // 通过 roomCode 查找房间
      const res = await db.collection('rooms').where({ roomCode, status: 'waiting' }).get();
      if (res.data.length === 0) {
        wx.showToast({ title: '房间不存在或已满', icon: 'none' });
        return;
      }
      const room = res.data[0];
      const openid = (await wx.cloud.callFunction({ name: 'getOpenId' })).result.openid;

      // 更新房间，加入访客
      await db.collection('rooms').doc(room._id).update({
        data: {
          guestOpenId: openid,
          status: 'playing',
          board: M.initBoard(),
          currentSide: M.RED,
          history: []
        }
      });

      this.roomId = room._id;
      this.isHost = false;
      this.playerSide = M.BLACK;
      this.initGame();
      this.draw();
      this.setData({
        roomCode,
        onlineStatus: '已加入，等待房主走棋…',
        showRoomPanel: false
      });
      wx.showToast({ title: '已加入房间！', icon: 'success' });
      this.watchRoom();
    } catch(e) {
      console.error('加入房间失败:', e);
      wx.showToast({ title: '加入失败，请重试', icon: 'none' });
    }
  },

  watchRoom() {
    if (!this.roomId) return;
    const db = wx.cloud.database();
    this.roomWatcher = db.collection('rooms').doc(this.roomId).watch({
      onChange: (snapshot) => {
        const room = snapshot.docs[0];
        if (!room) return;

        // 对手加入
        if (room.status === 'playing' && room.guestOpenId && this.isHost) {
          this.setData({ onlineStatus: '对局中' });
          wx.showToast({ title: '对手已加入！', icon: 'success' });
        }

        // 对手走棋
        if (room.lastMove && room.currentSide !== undefined) {
          const lm = room.lastMove;
          // 检查这个走棋是否已经是我们的（避免重复应用）
          const lastLocal = this.history[this.history.length - 1];
          if (!lastLocal || lastLocal.fr !== lm.fr || lastLocal.fc !== lm.fc ||
              lastLocal.tr !== lm.tr || lastLocal.tc !== lm.tc) {
            // 对手走的棋，应用到本地
            this.applyMove(lm.fr, lm.fc, lm.tr, lm.tc);
            this.selR = -1; this.selC = -1;
            this.draw();
            this.afterMove(); // 注意：不传 moveData，避免再次同步
          }
        }

        // 游戏结束
        if (room.status === 'ended') {
          this.gameOver = true;
          this.updateStatus();
        }

        // 对手断开
        if (room.status === 'disconnected') {
          wx.showToast({ title: '对手已断开', icon: 'none' });
        }
      },
      onError: (err) => {
        console.error('监听房间失败:', err);
      }
    });
  },

  async syncMove(moveData) {
    if (!this.roomId) return;
    const db = wx.cloud.database();
    try {
      await db.collection('rooms').doc(this.roomId).update({
        data: {
          lastMove: moveData,
          currentSide: this.currentSide,
          history: this.history.map(h => ({ fr: h.fr, fc: h.fc, tr: h.tr, tc: h.tc }))
        }
      });
    } catch(e) {
      console.error('同步走棋失败:', e);
    }
  },

  async updateRoom(data) {
    if (!this.roomId) return;
    const db = wx.cloud.database();
    try { await db.collection('rooms').doc(this.roomId).update({ data }); } catch(e) {}
  },

  checkCloud() {
    if (!wx.cloud || !wx.cloud.initialized) {
      wx.showModal({
        title: '云开发未开通',
        content: '请在微信开发者工具中开通云开发，并将环境ID填入 app.js',
        showCancel: false
      });
      return false;
    }
    return true;
  },

  updateShareInfo() {
    // 更新页面分享参数，好友点开自动加入
    if (typeof this.onShareAppMessage !== 'function') {
      const page = this;
      Page.prototype.onShareAppMessage = null; // 确保可以被覆盖
    }
  },

  onShareAppMessage() {
    return {
      title: '来下一盘中国象棋吧！',
      path: `/pages/game/game?mode=online&roomId=${this.data.roomCode}`,
      imageUrl: ''
    };
  },

  // 房间面板交互
  onRoomInput(e) {
    this.setData({ roomInput: e.detail.value });
  },

  onJoinByCode() {
    const code = this.data.roomInput;
    if (!code || code.length !== 4) {
      wx.showToast({ title: '请输入4位房号', icon: 'none' });
      return;
    }
    this.joinRoom(code);
  },

  onCancelRoom() {
    if (this.roomWatcher) { this.roomWatcher.close(); this.roomWatcher = null; }
    if (this.roomId) { this.updateRoom({ status: 'disconnected' }); }
    this.roomId = ''; this.isHost = false;
    this.setData({ roomCode: '', onlineStatus: '', roomInput: '' });
  },

  // ========== 按钮 ==========
  onNewGame() {
    if (this.data.mode === 'online') {
      wx.showModal({
        title: '新游戏',
        content: '确定开始新一局？',
        success: (res) => {
          if (res.confirm) {
            this.initGame();
            this.draw();
            this.updateStatus();
            if (this.roomId) this.updateRoom({
              board: M.initBoard(), currentSide: M.RED,
              history: [], lastMove: null, status: 'playing'
            });
          }
        }
      });
      return;
    }
    this.initGame();
    this.draw();
    this.updateStatus();
    if (this.data.mode === 'ai' && this.playerSide === M.BLACK) {
      this.aiThinking = true;
      setTimeout(() => {
        const m = M.aiMove(this.board, this.currentSide, this.aiLevel);
        if (m) { this.applyMove(m.fr, m.fc, m.tr, m.tc); this.draw(); this.afterMove(); }
        this.aiThinking = false;
      }, 300);
    }
  },

  onUndo() {
    if (this.gameOver || this.aiThinking) return;
    if (this.data.mode === 'online') {
      wx.showModal({
        title: '悔棋',
        content: '向对手发送悔棋请求？',
        success: (res) => {
          if (res.confirm) wx.showToast({ title: '已发送请求（功能完善中）', icon: 'none' });
        }
      });
      return;
    }
    if (this.history.length === 0) { wx.showToast({ title: '无棋可悔', icon: 'none' }); return; }
    if (this.data.mode === 'ai' && this.history.length >= 2) {
      this.undoOne(); this.undoOne();
    } else {
      this.undoOne();
    }
    this.draw(); this.updateStatus();
    wx.showToast({ title: '已悔棋', icon: 'none' });
  },

  undoOne() {
    if (!this.history.length) return;
    const last = this.history.pop();
    this.board[last.fr][last.fc] = last.piece;
    this.board[last.tr][last.tc] = last.captured;
    this.currentSide = M.enemy(this.currentSide);
    if (last.captured !== M.EMPTY) {
      (M.color(last.captured) === M.BLACK ? this.capRed : this.capBlack).pop();
    }
    this.selR = -1; this.selC = -1;
    this.gameOver = false;
  },

  onSwitchSide() {
    if (this.data.mode === 'ai') {
      this.playerSide = this.playerSide === M.RED ? M.BLACK : M.RED;
      this.initGame(); this.draw();
      wx.showToast({ title: `你执${this.playerSide===M.RED?'红方':'黑方'}`, icon: 'none' });
      if (this.playerSide === M.BLACK) {
        setTimeout(() => {
          const m = M.aiMove(this.board, this.currentSide, this.aiLevel);
          if (m) { this.applyMove(m.fr, m.fc, m.tr, m.tc); this.draw(); this.afterMove(); }
        }, 300);
      }
    }
  },

  onAiLevelChange(e) {
    this.aiLevel = parseInt(e.detail.value);
    this.setData({ aiLevel: this.aiLevel });
    this.updateStatus();
  },

  onBack() {
    if (this.roomWatcher) { this.roomWatcher.close(); }
    if (this.data.mode === 'online' && this.roomId && this.isHost) {
      this.updateRoom({ status: 'disconnected' });
    }
    wx.navigateBack();
  }
});
