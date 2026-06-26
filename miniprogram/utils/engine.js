// 中国象棋引擎 — 纯逻辑（棋盘、着法、AI、规则判罚）
// 可在微信小程序、浏览器、Node.js 中通用

const EMPTY = 0;
const KING = 1, ADVISOR = 2, ELEPHANT = 3, KNIGHT = 4, ROOK = 5, CANNON = 6, PAWN = 7;
const RED = 8, BLACK = 16;
const TYPE_MASK = 7, COLOR_MASK = 24;

function piece(c, t) { return c | t; }
function color(p)  { return p & COLOR_MASK; }
function type(p)   { return p & TYPE_MASK; }
function enemy(c)  { return c === RED ? BLACK : RED; }

const NAMES = {};
NAMES[RED|KING]='帅'; NAMES[RED|ADVISOR]='仕'; NAMES[RED|ELEPHANT]='相';
NAMES[RED|KNIGHT]='馬'; NAMES[RED|ROOK]='車'; NAMES[RED|CANNON]='炮'; NAMES[RED|PAWN]='兵';
NAMES[BLACK|KING]='将'; NAMES[BLACK|ADVISOR]='士'; NAMES[BLACK|ELEPHANT]='象';
NAMES[BLACK|KNIGHT]='馬'; NAMES[BLACK|ROOK]='車'; NAMES[BLACK|CANNON]='砲'; NAMES[BLACK|PAWN]='卒';

function initBoard() {
  const b = Array.from({length:10}, () => new Array(9).fill(EMPTY));
  b[0][0]=BLACK|ROOK; b[0][1]=BLACK|KNIGHT; b[0][2]=BLACK|ELEPHANT; b[0][3]=BLACK|ADVISOR; b[0][4]=BLACK|KING; b[0][5]=BLACK|ADVISOR; b[0][6]=BLACK|ELEPHANT; b[0][7]=BLACK|KNIGHT; b[0][8]=BLACK|ROOK;
  b[2][1]=BLACK|CANNON; b[2][7]=BLACK|CANNON;
  b[3][0]=BLACK|PAWN; b[3][2]=BLACK|PAWN; b[3][4]=BLACK|PAWN; b[3][6]=BLACK|PAWN; b[3][8]=BLACK|PAWN;
  b[9][0]=RED|ROOK; b[9][1]=RED|KNIGHT; b[9][2]=RED|ELEPHANT; b[9][3]=RED|ADVISOR; b[9][4]=RED|KING; b[9][5]=RED|ADVISOR; b[9][6]=RED|ELEPHANT; b[9][7]=RED|KNIGHT; b[9][8]=RED|ROOK;
  b[7][1]=RED|CANNON; b[7][7]=RED|CANNON;
  b[6][0]=RED|PAWN; b[6][2]=RED|PAWN; b[6][4]=RED|PAWN; b[6][6]=RED|PAWN; b[6][8]=RED|PAWN;
  return b;
}

function cloneBoard(b) { return b.map(r => [...r]); }
function inBoard(r, c) { return r >= 0 && r <= 9 && c >= 0 && c <= 8; }

function clearPath(b, fr, fc, tr, tc) {
  if (fr === tr) { const s = fc < tc ? 1 : -1; for (let c = fc + s; c !== tc; c += s) if (b[fr][c] !== EMPTY) return false; }
  else { const s = fr < tr ? 1 : -1; for (let r = fr + s; r !== tr; r += s) if (b[r][fc] !== EMPTY) return false; }
  return true;
}

function piecesBetween(b, fr, fc, tr, tc) {
  let n = 0;
  if (fr === tr) { const s = fc < tc ? 1 : -1; for (let c = fc + s; c !== tc; c += s) if (b[fr][c] !== EMPTY) n++; }
  else { const s = fr < tr ? 1 : -1; for (let r = fr + s; r !== tr; r += s) if (b[r][fc] !== EMPTY) n++; }
  return n;
}

function canMove(b, fr, fc, tr, tc) {
  const p = b[fr][fc];
  if (p === EMPTY) return false;
  const t = b[tr][tc];
  if (t !== EMPTY && color(t) === color(p)) return false;
  if (!inBoard(tr, tc) || (fr === tr && fc === tc)) return false;
  const pc = color(p), tp = type(p);
  const dr = tr - fr, dc = tc - fc;
  const adr = Math.abs(dr), adc = Math.abs(dc);
  switch (tp) {
    case KING:
      if (adr + adc !== 1) return false;
      if (pc === RED  && (tr < 7 || tr > 9 || tc < 3 || tc > 5)) return false;
      if (pc === BLACK && (tr < 0 || tr > 2 || tc < 3 || tc > 5)) return false;
      return true;
    case ADVISOR:
      if (adr !== 1 || adc !== 1) return false;
      if (pc === RED  && (tr < 7 || tr > 9 || tc < 3 || tc > 5)) return false;
      if (pc === BLACK && (tr < 0 || tr > 2 || tc < 3 || tc > 5)) return false;
      return true;
    case ELEPHANT:
      if (adr !== 2 || adc !== 2) return false;
      if (pc === RED && tr < 5) return false;
      if (pc === BLACK && tr > 4) return false;
      if (b[fr + dr/2][fc + dc/2] !== EMPTY) return false;
      return true;
    case KNIGHT:
      if (!((adr === 2 && adc === 1) || (adr === 1 && adc === 2))) return false;
      if (adr === 2 && b[fr + (dr>0?1:-1)][fc] !== EMPTY) return false;
      if (adc === 2 && b[fr][fc + (dc>0?1:-1)] !== EMPTY) return false;
      return true;
    case ROOK:
      if (dr !== 0 && dc !== 0) return false;
      return clearPath(b, fr, fc, tr, tc);
    case CANNON:
      if (dr !== 0 && dc !== 0) return false;
      const cnt = piecesBetween(b, fr, fc, tr, tc);
      if (b[tr][tc] === EMPTY) return cnt === 0;
      return cnt === 1;
    case PAWN:
      if (adr + adc !== 1) return false;
      if (pc === RED) { if (dr > 0) return false; if (fr > 4 && dc !== 0) return false; return true; }
      else { if (dr < 0) return false; if (fr < 5 && dc !== 0) return false; return true; }
  }
  return false;
}

function findKing(b, side) {
  for (let r = 0; r < 10; r++)
    for (let c = 0; c < 9; c++)
      if (b[r][c] === (side | KING)) return [r, c];
  return null;
}

function isChecked(b, side) {
  const k = findKing(b, side);
  if (!k) return true;
  const kr = k[0], kc = k[1];
  const e = enemy(side);
  const ek = findKing(b, e);
  if (ek && Math.abs(ek[0]-kr) + Math.abs(ek[1]-kc) === 1) return true;
  const knightChecks = [[kr-2,kc-1,kr-1,kc-1],[kr-2,kc+1,kr-1,kc+1],[kr+2,kc-1,kr+1,kc-1],[kr+2,kc+1,kr+1,kc+1],[kr-1,kc-2,kr-1,kc-1],[kr-1,kc+2,kr-1,kc+1],[kr+1,kc-2,kr+1,kc-1],[kr+1,kc+2,kr+1,kc+1]];
  for (const [tr,tc,lr,lc] of knightChecks)
    if (inBoard(tr,tc) && b[tr][tc]===(e|KNIGHT) && b[lr][lc]===EMPTY) return true;
  for (const [dr, dc] of [[1,0],[-1,0],[0,1],[0,-1]]) {
    for (let r=kr+dr, c=kc+dc; inBoard(r,c); r+=dr, c+=dc) {
      const p = b[r][c];
      if (p === EMPTY) continue;
      if (color(p) === e && type(p) === ROOK) return true;
      break;
    }
    let cnt = 0;
    for (let r=kr+dr, c=kc+dc; inBoard(r,c); r+=dr, c+=dc) {
      const p = b[r][c];
      if (p !== EMPTY) { if (color(p) === e && type(p) === CANNON && cnt === 1) return true; cnt++; if (cnt >= 2) break; }
    }
  }
  if (e === RED) {
    if (inBoard(kr+1,kc) && b[kr+1][kc]===(RED|PAWN)) return true;
    if (kr <= 4) { if (inBoard(kr,kc-1) && b[kr][kc-1]===(RED|PAWN)) return true; if (inBoard(kr,kc+1) && b[kr][kc+1]===(RED|PAWN)) return true; }
  } else {
    if (inBoard(kr-1,kc) && b[kr-1][kc]===(BLACK|PAWN)) return true;
    if (kr >= 5) { if (inBoard(kr,kc-1) && b[kr][kc-1]===(BLACK|PAWN)) return true; if (inBoard(kr,kc+1) && b[kr][kc+1]===(BLACK|PAWN)) return true; }
  }
  return false;
}

function kingsFaceToFace(b) {
  const rk = findKing(b, RED), bk = findKing(b, BLACK);
  if (!rk || !bk || rk[1] !== bk[1]) return false;
  return clearPath(b, rk[0], rk[1], bk[0], bk[1]);
}

function tryMove(b, fr, fc, tr, tc) {
  if (!canMove(b, fr, fc, tr, tc)) return false;
  const piece = b[fr][fc], captured = b[tr][tc];
  b[tr][tc] = piece; b[fr][fc] = EMPTY;
  let ok = !kingsFaceToFace(b);
  if (ok) ok = !isChecked(b, color(piece));
  b[fr][fc] = piece; b[tr][tc] = captured;
  return ok;
}

function genMoves(b, side) {
  const moves = [];
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = b[r][c];
      if (p === EMPTY || color(p) !== side) continue;
      const tp = type(p), pc = color(p);
      let targets = [];
      switch (tp) {
        case KING: { const rr1=pc===RED?7:0, rr2=pc===RED?9:2, cc1=3, cc2=5; [[r-1,c],[r+1,c],[r,c-1],[r,c+1]].forEach(([tr,tc]) => { if (inBoard(tr,tc) && tr>=rr1&&tr<=rr2&&tc>=cc1&&tc<=cc2) targets.push([tr,tc]); }); break; }
        case ADVISOR: { const rr1=pc===RED?7:0, rr2=pc===RED?9:2, cc1=3, cc2=5; [[r-1,c-1],[r-1,c+1],[r+1,c-1],[r+1,c+1]].forEach(([tr,tc]) => { if (inBoard(tr,tc) && tr>=rr1&&tr<=rr2&&tc>=cc1&&tc<=cc2) targets.push([tr,tc]); }); break; }
        case ELEPHANT: { const crosses=[[r-1,c-1],[r-1,c+1],[r+1,c-1],[r+1,c+1]]; const ends=[[r-2,c-2],[r-2,c+2],[r+2,c-2],[r+2,c+2]]; for(let i=0;i<4;i++){ const[er,ec]=ends[i],[cr,cc]=crosses[i]; if(!inBoard(er,ec))continue; if(pc===RED&&er<5)continue; if(pc===BLACK&&er>4)continue; if(b[cr][cc]!==EMPTY)continue; targets.push([er,ec]); } break; }
        case KNIGHT: { const legs=[[r-1,c,r-2,c-1],[r-1,c,r-2,c+1],[r+1,c,r+2,c-1],[r+1,c,r+2,c+1],[r,c-1,r-1,c-2],[r,c-1,r+1,c-2],[r,c+1,r-1,c+2],[r,c+1,r+1,c+2]]; for(const[lr,lc,er,ec]of legs){ if(inBoard(er,ec)&&b[lr][lc]===EMPTY)targets.push([er,ec]); } break; }
        case ROOK: { for(let cc=fc+1;cc<=8;cc++){targets.push([r,cc]);if(b[r][cc])break;} for(let cc=fc-1;cc>=0;cc--){targets.push([r,cc]);if(b[r][cc])break;} for(let rr=fr+1;rr<=9;rr++){targets.push([rr,c]);if(b[rr][c])break;} for(let rr=fr-1;rr>=0;rr--){targets.push([rr,c]);if(b[rr][c])break;} break; }
        case CANNON: { for(let cc=fc+1;cc<=8;cc++){if(b[r][cc])break;targets.push([r,cc]);} for(let cc=fc-1;cc>=0;cc--){if(b[r][cc])break;targets.push([r,cc]);} for(let rr=fr+1;rr<=9;rr++){if(b[rr][c])break;targets.push([rr,c]);} for(let rr=fr-1;rr>=0;rr--){if(b[rr][c])break;targets.push([rr,c]);} for(let cc=fc+1,mt=false;cc<=8;cc++){if(b[r][cc]){if(mt){targets.push([r,cc]);break;}mt=true;}} for(let cc=fc-1,mt=false;cc>=0;cc--){if(b[r][cc]){if(mt){targets.push([r,cc]);break;}mt=true;}} for(let rr=fr+1,mt=false;rr<=9;rr++){if(b[rr][c]){if(mt){targets.push([rr,c]);break;}mt=true;}} for(let rr=fr-1,mt=false;rr>=0;rr--){if(b[rr][c]){if(mt){targets.push([rr,c]);break;}mt=true;}} break; }
        case PAWN: { if(pc===RED){if(fr>0)targets.push([fr-1,fc]);if(fr<=4){if(fc>0)targets.push([fr,fc-1]);if(fc<8)targets.push([fr,fc+1]);}}else{if(fr<9)targets.push([fr+1,fc]);if(fr>=5){if(fc>0)targets.push([fr,fc-1]);if(fc<8)targets.push([fr,fc+1]);}} break; }
      }
      for (const [tr, tc] of targets) {
        const tgt = b[tr][tc];
        if (tgt !== EMPTY && color(tgt) === side) continue;
        if (tryMove(b, r, c, tr, tc)) moves.push({fr:r, fc:c, tr, tc, piece:p, captured:tgt});
      }
    }
  }
  return moves;
}

function isCheckmate(b, side) { return genMoves(b, side).length === 0; }

// AI 估值
const PIECE_VAL = {};
PIECE_VAL[KING]=10000; PIECE_VAL[ROOK]=900; PIECE_VAL[CANNON]=450;
PIECE_VAL[KNIGHT]=400; PIECE_VAL[ELEPHANT]=200; PIECE_VAL[ADVISOR]=200; PIECE_VAL[PAWN]=100;

function evaluate(b) {
  let s = 0;
  for (let r = 0; r < 10; r++)
    for (let c = 0; c < 9; c++) {
      const p = b[r][c];
      if (!p) continue;
      s += color(p) === RED ? PIECE_VAL[type(p)] : -PIECE_VAL[type(p)];
    }
  return s;
}

// Negamax + Alpha-Beta
let aiDeadline = 0;
function minimax(b, depth, alpha, beta, side) {
  if (Date.now() > aiDeadline) return side === RED ? evaluate(b) : -evaluate(b);
  if (depth === 0) { const raw = evaluate(b); return side === RED ? raw : -raw; }
  const moves = genMoves(b, side);
  if (moves.length === 0) return -99999 + (4 - depth);
  // MVV-LVA 排序
  moves.sort((a,b) => { const sa=a.captured?PIECE_VAL[type(a.captured)]*10-PIECE_VAL[type(a.piece)]:0; const sb=b.captured?PIECE_VAL[type(b.captured)]*10-PIECE_VAL[type(b.piece)]:0; return sb-sa; });
  const searchMoves = moves.slice(0, depth >= 3 ? 15 : 30);
  let best = -Infinity;
  for (const m of searchMoves) {
    const cap = b[m.tr][m.tc]; b[m.tr][m.tc] = m.piece; b[m.fr][m.fc] = EMPTY;
    const score = -minimax(b, depth - 1, -beta, -alpha, enemy(side));
    b[m.fr][m.fc] = m.piece; b[m.tr][m.tc] = cap;
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return best;
}

function aiMove(b, side, level) {
  const maxDepth = level === 1 ? 2 : level === 2 ? 3 : 4;
  const timeLimit = level === 1 ? 800 : level === 2 ? 2000 : 5000;
  let moves = genMoves(b, side);
  if (!moves.length) return null;
  moves.sort((a,b) => { const sa=a.captured?PIECE_VAL[type(a.captured)]*10-PIECE_VAL[type(a.piece)]:0; const sb=b.captured?PIECE_VAL[type(b.captured)]*10-PIECE_VAL[type(b.piece)]:0; return sb-sa; });
  const candidates = moves.slice(0, 20);
  aiDeadline = Date.now() + timeLimit;
  const scored = [];
  for (const m of candidates) {
    if (Date.now() > aiDeadline) break;
    const cap = b[m.tr][m.tc]; b[m.tr][m.tc] = m.piece; b[m.fr][m.fc] = EMPTY;
    const s = -minimax(b, maxDepth - 1, -Infinity, Infinity, enemy(side));
    b[m.fr][m.fc] = m.piece; b[m.tr][m.tc] = cap;
    scored.push({ move: m, score: s });
  }
  if (!scored.length) return candidates[0];
  scored.sort((a, b) => b.score - a.score);
  const topN = level === 1 ? 8 : level === 2 ? 5 : 3;
  const pool = scored.slice(0, Math.min(topN, scored.length));
  const tau = (level === 1 ? 3.0 : level === 2 ? 1.5 : 0.5) * 100;
  const maxScore = pool[0].score;
  const probs = pool.map(s => Math.exp((s.score - maxScore) / tau));
  const total = probs.reduce((a, b) => a + b, 0);
  let rand = Math.random() * total, cum = 0;
  for (let i = 0; i < pool.length; i++) { cum += probs[i]; if (rand <= cum) return pool[i].move; }
  return pool[pool.length - 1].move;
}

module.exports = {
  EMPTY, KING, ADVISOR, ELEPHANT, KNIGHT, ROOK, CANNON, PAWN,
  RED, BLACK, TYPE_MASK, COLOR_MASK,
  piece, color, type, enemy, NAMES,
  initBoard, cloneBoard, canMove, tryMove, genMoves,
  isChecked, findKing, kingsFaceToFace, isCheckmate,
  evaluate, aiMove
};
