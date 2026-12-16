{
// ===== config =====
const SB_URL = 'https://vqybithhijpquykratqa.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZxeWJpdGhoaWpwcXV5a3JhdHFhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczODgxOTcsImV4cCI6MjExMjk2NDE5N30.Vs2Rte2-pY78TmiwVJk3GMGd80YW2Z_9qdcy4N4Apok';
const API = SB_URL + '/functions/v1/tmdb';
const ROUNDS = 5, ROUND_TIME = 45;
const MIN_Y = 1900, MAX_Y = new Date().getFullYear();
const ROW = 36;

const sb = supabase.createClient(SB_URL, SB_KEY);
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let me = null;        // auth user
let prof = null;      // profile row
let g = null;         // current game
let chan = null;      // realtime channel
let stack = ['home'];

// ===== navigation =====
function show(id, push = true) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  if (push && stack[stack.length - 1] !== id) stack.push(id);
  if (id === 'game') layoutWheel();
}
function back() { stack.pop(); show(stack[stack.length - 1] || 'home', false); }
function home() { cleanup(); stack = ['home']; show('home', false); }
document.querySelectorAll('[data-back]').forEach((b) => b.onclick = back);
document.querySelectorAll('[data-close]').forEach((b) => b.onclick = () => b.closest('.sheet').hidden = true);
document.querySelectorAll('.sheet').forEach((s) => s.addEventListener('click', (e) => { if (e.target === s && s.id !== 'reveal') s.hidden = true; }));

let toastT;
function toast(msg, ms = 2600) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, ms); }
function loading(txt) { $('loadingText').textContent = txt; show('loading'); }

// ===== API =====
async function api(params) {
  const r = await fetch(API + '?' + new URLSearchParams(params), { headers: { Authorization: 'Bearer ' + SB_KEY, apikey: SB_KEY } });
  const j = await r.json().catch(() => ({ error: 'Bad response' }));
  if (j.error) throw new Error(j.error.includes('TMDB_TOKEN') ? 'The film API is not connected yet (TMDB key missing).' : j.error);
  return j;
}
async function getRounds(d) {
  const { rounds } = await api({ a: 'rounds', d, n: ROUNDS });
  if (!rounds || rounds.length < ROUNDS) throw new Error('Could not load enough films, try again.');
  return rounds;
}

// ===== auth =====
let signUpMode = true;
function needAuth() { if (me) return true; openAuth(); toast('Sign in to play online'); return false; }
function openAuth() { $('authErr').textContent = ''; $('auth').hidden = false; }
function setAuthMode(up) {
  signUpMode = up;
  $('authTitle').textContent = up ? 'Create account' : 'Welcome back';
  $('authGo').textContent = up ? 'Sign up' : 'Sign in';
  $('authSwitch').textContent = up ? 'I already have an account' : 'Create a new account';
  $('aUser').hidden = !up;
}
$('authSwitch').onclick = () => setAuthMode(!signUpMode);
$('authForm').onsubmit = async (e) => {
  e.preventDefault();
  const email = $('aEmail').value.trim(), password = $('aPass').value, username = $('aUser').value.trim();
  $('authErr').textContent = '';
  $('authGo').disabled = true;
  try {
    if (signUpMode) {
      if (!/^[A-Za-z0-9_]{2,20}$/.test(username)) throw new Error('Username: 2–20 letters, digits or _');
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { username }, emailRedirectTo: location.href.split('#')[0] } });
      if (error) throw error;
      if (!data.session) { $('authErr').textContent = 'Check your inbox to confirm your email, then sign in.'; setAuthMode(false); return; }
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
    $('auth').hidden = true;
  } catch (err) { $('authErr').textContent = err.message || String(err); }
  finally { $('authGo').disabled = false; }
};
async function loadProfile() {
  if (!me) { prof = null; renderChip(); return; }
  const { data } = await sb.from('profiles').select('*').eq('id', me.id).maybeSingle();
  prof = data; renderChip();
}
function renderChip() {
  const c = $('userChip');
  if (prof) c.innerHTML = esc(prof.username) + '<span class="elo">' + prof.elo + '</span>';
  else c.textContent = 'Sign in';
}
$('userChip').onclick = () => {
  if (!me) { setAuthMode(true); return openAuth(); }
  if (!prof) return;
  $('pName').textContent = prof.username; $('pElo').textContent = prof.elo;
  $('pGames').textContent = prof.ranked_games; $('pBest').textContent = prof.best_solo;
  $('newName').value = ''; $('profile').hidden = false;
};
$('renameForm').onsubmit = async (e) => {
  e.preventDefault();
  const { error } = await sb.rpc('set_username', { p_name: $('newName').value.trim() });
  if (error) return toast(error.message.includes('unique') ? 'Username taken' : error.message);
  await loadProfile(); $('pName').textContent = prof.username; toast('Saved');
};
$('signOut').onclick = async () => { await sb.auth.signOut(); $('profile').hidden = true; };
sb.auth.onAuthStateChange((_ev, session) => { me = session?.user ?? null; loadProfile(); });

// ===== home / modes =====
let soloDiff = 'normal', roomDiff = 'normal';
document.querySelectorAll('[data-go]').forEach((b) => b.onclick = () => {
  const m = b.dataset.go;
  if (m === 'solo') return show('soloSetup');
  if (m === 'hard') return startSolo('hard');
  if (m === 'ranked') return needAuth() && startRanked();
  if (m === 'friends') return needAuth() && show('friends');
});
function segPick(wrap, cb) {
  wrap.querySelectorAll('button').forEach((b) => b.onclick = () => {
    wrap.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); cb(b.dataset.d || b.dataset.k);
  });
}
segPick($('diffs'), (d) => soloDiff = d);
segPick($('roomDiff'), (d) => roomDiff = d);
$('soloStart').onclick = () => startSolo(soloDiff);

async function startSolo(diff) {
  loading('Picking films…');
  try { const rounds = await getRounds(diff); beginGame({ mode: 'solo', diff, rounds }); }
  catch (e) { toast(e.message); back(); }
}

// ===== ranked =====
let searchPoll = null, searchTimeout = null;
async function startRanked() {
  loading('Picking films…');
  try {
    const rounds = await getRounds('normal');
    const { data: m, error } = await sb.rpc('find_ranked', { p_rounds: rounds });
    if (error) throw error;
    if (m.status === 'playing') return beginGame({ mode: 'ranked', diff: 'normal', rounds: m.rounds, matchId: m.id });
    $('searchInfo').textContent = 'Your ELO: ' + (prof?.elo ?? 1000);
    show('searching');
    const go = (row) => { if (row?.status === 'playing') { stopSearch(); beginGame({ mode: 'ranked', diff: 'normal', rounds: row.rounds, matchId: row.id }); } };
    chan = sb.channel('m-' + m.id).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'matches', filter: 'id=eq.' + m.id }, (p) => go(p.new)).subscribe();
    searchPoll = setInterval(async () => { const { data } = await sb.from('matches').select('*').eq('id', m.id).maybeSingle(); go(data); }, 3000);
    searchTimeout = setTimeout(async () => { stopSearch(); await sb.rpc('cancel_ranked'); toast('No opponent found right now. Try again in a bit!', 3500); home(); }, 180000);
  } catch (e) { toast(e.message); home(); }
}
function stopSearch() { clearInterval(searchPoll); clearTimeout(searchTimeout); searchPoll = searchTimeout = null; }
$('cancelSearch').onclick = async () => { stopSearch(); await sb.rpc('cancel_ranked'); home(); };

// ===== friends =====
let lobbyMatch = null;
$('createRoom').onclick = async () => {
  loading('Setting up your room…');
  try {
    const rounds = await getRounds(roomDiff);
    const { data: m, error } = await sb.rpc('create_room', { p_rounds: rounds, p_difficulty: roomDiff });
    if (error) throw error;
    openLobby(m);
  } catch (e) { toast(e.message); show('friends', false); }
};
$('joinForm').onsubmit = async (e) => {
  e.preventDefault();
  const code = $('joinCode').value.trim().toUpperCase();
  if (code.length !== 5) return toast('Codes have 5 characters');
  const { data: m, error } = await sb.rpc('join_room', { p_code: code });
  if (error) return toast(error.message);
  openLobby(m);
};
function openLobby(m) {
  lobbyMatch = m;
  const host = m.host === me.id;
  $('roomCode').textContent = m.code;
  $('startRoom').hidden = !host; $('waitHost').hidden = host;
  show('lobby');
  refreshLobby();
  chan = sb.channel('lobby-' + m.id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'match_players', filter: 'match_id=eq.' + m.id }, refreshLobby)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'matches', filter: 'id=eq.' + m.id }, (p) => { if (p.new.status === 'playing' && !host) startFromLobby(); })
    .subscribe();
  // fallback poll for guests
  if (!host) searchPoll = setInterval(async () => { const { data } = await sb.from('matches').select('status').eq('id', m.id).maybeSingle(); if (data?.status === 'playing') startFromLobby(); else refreshLobby(); }, 3000);
}
async function refreshLobby() {
  if (!lobbyMatch) return;
  const { data } = await sb.from('match_players').select('user_id, profiles(username, elo)').eq('match_id', lobbyMatch.id).order('joined_at');
  $('lobbyPlayers').innerHTML = (data || []).map((p) => `<li>${esc(p.profiles?.username)}${p.user_id === lobbyMatch.host ? '<small>host</small>' : ''}</li>`).join('');
}
function startFromLobby() {
  if (!lobbyMatch || g) return;
  stopSearch();
  const m = lobbyMatch;
  beginGame({ mode: 'friends', diff: m.difficulty, rounds: m.rounds, matchId: m.id });
}
$('startRoom').onclick = async () => {
  const { error } = await sb.rpc('start_room', { p_match: lobbyMatch.id });
  if (error) return toast(error.message);
  startFromLobby();
};
$('roomCode').onclick = async () => { try { await navigator.clipboard.writeText($('roomCode').textContent); $('copyHint').textContent = 'Copied!'; } catch { $('copyHint').textContent = 'Code: ' + $('roomCode').textContent; } };
$('leaveLobby').onclick = () => home();

function cleanup() {
  stopSearch(); clearInterval(g?.timerId); clearInterval(resPoll);
  if (chan) { sb.removeChannel(chan); chan = null; }
  lobbyMatch = null; g = null;
  $('reveal').hidden = true;
}

// ===== year wheel =====
const wheel = $('yearWheel');
let yearSet = false, ignoreScroll = false;
wheel.innerHTML = '<div class="pad"></div>' + Array.from({ length: MAX_Y - MIN_Y + 1 }, (_, i) => { const y = MAX_Y - i; return `<div class="${y % 10 === 0 ? 'dec' : ''}" data-y="${y}">${y}</div>`; }).join('') + '<div class="pad"></div>';
const yearRows = [...wheel.querySelectorAll('[data-y]')];
function layoutWheel() {
  const pad = Math.max(0, wheel.clientHeight / 2 - ROW / 2);
  wheel.querySelectorAll('.pad').forEach((p) => p.style.height = pad + 'px');
}
function wheelYear() { const i = Math.round(wheel.scrollTop / ROW); return Math.min(MAX_Y, Math.max(MIN_Y, MAX_Y - i)); }
function setWheel(y, set = false) {
  ignoreScroll = true;
  wheel.scrollTop = (MAX_Y - y) * ROW;
  yearSet = set; paintYear();
  setTimeout(() => ignoreScroll = false, 120);
}
function paintYear() {
  const y = wheelYear();
  yearRows.forEach((r) => r.classList.toggle('on', +r.dataset.y === y));
  const rd = $('yearRead');
  rd.textContent = yearSet ? y : 'Year?';
  rd.classList.toggle('unset', !yearSet);
}
wheel.addEventListener('scroll', () => { if (!ignoreScroll) yearSet = true; paintYear(); }, { passive: true });
wheel.addEventListener('click', (e) => { const y = e.target.dataset?.y; if (y) { wheel.scrollTo({ top: (MAX_Y - y) * ROW, behavior: 'smooth' }); yearSet = true; } });
new ResizeObserver(layoutWheel).observe(wheel);

// ===== search island =====
const search = $('search'), resultsEl = $('results');
let searchT, searchSeq = 0, pick = null, lastResults = [];
search.addEventListener('input', () => {
  if (pick) setPick(null, true);
  clearTimeout(searchT);
  const q = search.value.trim();
  if (q.length < 2) { resultsEl.innerHTML = ''; return; }
  resultsEl.innerHTML = '<li class="hint">Searching…</li>';
  searchT = setTimeout(async () => {
    const seq = ++searchSeq;
    try {
      const { results } = await api({ a: 'search', q });
      if (seq !== searchSeq) return;
      lastResults = results;
      resultsEl.innerHTML = results.length ? results.map((f, i) => `<li data-i="${i}">${f.poster ? `<img src="${esc(f.poster)}" alt="" loading="lazy">` : '<div class="noimg"></div>'}<div><b>${esc(f.title)}</b><span>Movie</span></div></li>`).join('') : '<li class="hint">No film found</li>';
    } catch (e) { resultsEl.innerHTML = `<li class="hint">${esc(e.message)}</li>`; }
  }, 250);
});
resultsEl.addEventListener('click', (e) => { const li = e.target.closest('li[data-i]'); if (li) setPick(lastResults[+li.dataset.i]); });
search.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!pick && lastResults[0] && resultsEl.querySelector('li[data-i]')) setPick(lastResults[0]); else lockIn(); } });
function setPick(f, keepText = false) {
  pick = f || null;
  $('island').classList.toggle('picked', !!pick);
  $('clearPick').hidden = !pick;
  if (pick) { search.value = pick.title; resultsEl.innerHTML = ''; search.blur(); }
  else if (!keepText) search.value = '';
}
$('clearPick').onclick = () => { setPick(null); search.focus(); };
$('guessBtn').onclick = () => lockIn();
// keep the island above the keyboard
if (window.visualViewport) {
  const vv = window.visualViewport;
  const fit = () => { const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop); document.querySelector('.island-wrap').style.transform = kb > 60 ? `translateY(${-kb}px)` : ''; };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
}
$('stillWrap').onclick = () => { $('stillWrap').classList.toggle('contain'); resultsEl.innerHTML = ''; search.blur(); };

// ===== game =====
function preload(url) { const i = new Image(); i.src = url; }
function beginGame(o) {
  clearInterval(searchPoll); clearTimeout(searchTimeout);
  g = { ...o, i: 0, score: 0, log: [], locked: false };
  if (o.rounds[1]) preload(o.rounds[1].image);
  $('opps').innerHTML = '';
  if (g.matchId) watchMatch();
  show('game');
  loadRound();
}
function loadRound() {
  const r = g.rounds[g.i];
  g.locked = false;
  const img = $('still');
  img.classList.remove('ready');
  $('stillWrap').classList.remove('contain');
  img.onload = () => img.classList.add('ready');
  img.onerror = () => toast('Image failed to load');
  img.src = r.image;
  if (g.rounds[g.i + 1]) preload(g.rounds[g.i + 1].image);
  $('roundLbl').textContent = (g.i + 1) + ' / ' + ROUNDS;
  $('scoreLbl').textContent = g.score;
  setPick(null); resultsEl.innerHTML = '';
  requestAnimationFrame(() => { layoutWheel(); setWheel(2000, false); });
  clearInterval(g.timerId);
  const t = $('timer');
  if (g.matchId) {
    let left = ROUND_TIME; t.hidden = false; t.textContent = left; t.classList.remove('low');
    g.timerId = setInterval(() => { left--; t.textContent = Math.max(0, left); t.classList.toggle('low', left <= 10); if (left <= 0) { clearInterval(g.timerId); lockIn(true); } }, 1000);
  } else t.hidden = true;
}
function yearPoints(guess, real) { if (guess == null) return 0; const d = Math.abs(guess - real); return d === 0 ? 400 : Math.max(0, Math.round(400 * (1 - d / 10) / 10) * 10); }
function lockIn(timeout = false) {
  if (!g || g.locked) return;
  if (!timeout && !yearSet) { toast('Slide the year on the right first'); return; }
  g.locked = true; clearInterval(g.timerId);
  const r = g.rounds[g.i];
  const yGuess = yearSet ? wheelYear() : null;
  const filmOk = !!pick && (pick.id === r.id || (pick.title.toLowerCase() === r.title.toLowerCase() && pick.year === r.year));
  const fp = filmOk ? 600 : 0, yp = yearPoints(yGuess, r.year), pts = fp + yp;
  g.score += pts;
  g.log.push({ r, pick, yGuess, fp, yp, pts });
  if (g.matchId) sb.rpc('submit_round', { p_match: g.matchId, p_round: g.i + 1, p_score: g.score });
  // reveal
  $('rvRound').textContent = (timeout ? "Time's up · " : '') + 'Round ' + (g.i + 1);
  $('rvTitle').textContent = r.title; $('rvYear').textContent = r.year;
  $('rvFilm').textContent = pick ? pick.title : 'No guess';
  $('rvFilmPts').textContent = '+' + fp; $('rvFilmPts').className = fp ? 'good' : 'bad';
  $('rvYourYear').textContent = yGuess ?? '—';
  $('rvYearPts').textContent = '+' + yp; $('rvYearPts').className = yp >= 200 ? 'good' : yp ? '' : 'bad';
  $('rvPts').textContent = pts;
  $('nextBtn').textContent = g.i + 1 < ROUNDS ? 'Next' : 'See results';
  $('scoreLbl').textContent = g.score;
  $('reveal').hidden = false;
}
$('nextBtn').onclick = () => {
  $('reveal').hidden = true;
  if (!g) return;
  g.i++;
  if (g.i < ROUNDS) loadRound(); else endGame();
};

// ===== multiplayer watching =====
let players = [];
async function refreshPlayers() {
  if (!g?.matchId) return;
  const { data } = await sb.from('match_players').select('user_id, score, round_done, finished, elo_change, profiles(username)').eq('match_id', g.matchId).order('score', { ascending: false });
  players = data || [];
  $('opps').innerHTML = players.filter((p) => p.user_id !== me?.id).map((p) => `<div>${esc(p.profiles?.username)} · R${Math.min(ROUNDS, p.round_done + (p.finished ? 0 : 1))}<b>${p.score}</b></div>`).join('');
  if ($('results-screen').classList.contains('active')) renderBoard();
}
function watchMatch() {
  if (chan) sb.removeChannel(chan);
  chan = sb.channel('play-' + g.matchId)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'match_players', filter: 'match_id=eq.' + g.matchId }, refreshPlayers)
    .subscribe();
  refreshPlayers();
}

// ===== results =====
let resPoll = null;
async function endGame() {
  const total = g.score;
  $('resTotal').textContent = total;
  $('resTitle').textContent = g.mode === 'ranked' ? 'Ranked match' : g.mode === 'friends' ? 'Room results' : (g.diff[0].toUpperCase() + g.diff.slice(1)) + ' · Solo';
  $('resMsg').textContent = total >= 4000 ? 'Cinephile level.' : total >= 2500 ? 'Solid eye for film.' : total >= 1200 ? 'Not bad, keep watching!' : 'Time for a movie marathon.';
  $('resRecap').innerHTML = g.log.map((l) => `<li><img src="${esc(l.r.image.replace('/w1280/', '/w300/'))}" alt=""><div><b>${esc(l.r.title)}</b><span>${l.r.year} · you: ${esc(l.pick?.title ?? '—')}, ${l.yGuess ?? '—'}</span></div><em>${l.pts}</em></li>`).join('');
  $('resBoard').innerHTML = '';
  $('againBtn').textContent = g.mode === 'ranked' ? 'Find new match' : g.mode === 'friends' ? 'Back to friends' : 'Play again';
  show('results-screen');
  if (g.matchId) {
    await sb.rpc('finish_match', { p_match: g.matchId, p_score: total });
    await refreshPlayers();
    resPoll = setInterval(() => { refreshPlayers(); if (g?.mode === 'ranked') sb.rpc('claim_forfeit', { p_match: g.matchId }); }, 5000);
  } else if (me) {
    await sb.rpc('submit_solo', { p_score: total, p_hard: g.diff === 'hard' });
  }
  loadProfile();
}
function renderBoard() {
  const waiting = players.some((p) => !p.finished);
  $('resBoard').innerHTML = players.map((p) => {
    const d = p.elo_change == null ? '' : `<span class="d ${p.elo_change >= 0 ? 'up' : 'down'}">${p.elo_change >= 0 ? '+' : ''}${p.elo_change}</span>`;
    return `<li class="${p.user_id === me?.id ? 'me' : ''} ${p.finished ? '' : 'wait'}"><span>${esc(p.profiles?.username)}${p.finished ? '' : ' · playing…'}</span><b>${p.score}${d}</b></li>`;
  }).join('');
  if (!waiting && players.length) {
    clearInterval(resPoll);
    const top = players[0];
    if (g?.mode === 'ranked' && players.length > 1) $('resMsg').textContent = top.score === players[1].score ? 'Draw!' : top.user_id === me?.id ? 'You won!' : 'You lost this one.';
    loadProfile();
  }
}
$('againBtn').onclick = () => {
  const mode = g?.mode, diff = g?.diff;
  cleanup();
  if (mode === 'ranked') return startRanked();
  if (mode === 'friends') { stack = ['home', 'friends']; return show('friends', false); }
  startSolo(diff || 'normal');
};
$('homeBtn').onclick = home;
$('quitBtn').onclick = async () => {
  if (g?.matchId && !g.quitArmed) { g.quitArmed = true; toast('Tap × again to leave (your score so far counts)'); return; }
  if (g?.matchId) await sb.rpc('finish_match', { p_match: g.matchId, p_score: g.score });
  home();
};

// ===== leaderboard =====
let lbKey = 'elo';
segPick($('lbTabs'), (k) => { lbKey = k; loadLb(); });
$('lbBtn').onclick = () => { show('leaderboard'); loadLb(); };
async function loadLb() {
  $('lbList').innerHTML = '<li>Loading…</li>';
  const { data, error } = await sb.from('profiles').select('id, username, elo, best_solo, best_hard').order(lbKey, { ascending: false }).limit(50);
  if (error) return $('lbList').innerHTML = `<li>${esc(error.message)}</li>`;
  $('lbList').innerHTML = (data || []).map((p) => `<li class="${p.id === me?.id ? 'me' : ''}"><span>${esc(p.username)}</span><b>${p[lbKey]}</b></li>`).join('') || '<li>No players yet. Be the first!</li>';
}
}
