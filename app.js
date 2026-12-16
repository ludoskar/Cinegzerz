{
// ===== config =====
const SB_URL = 'https://vqybithhijpquykratqa.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZxeWJpdGhoaWpwcXV5a3JhdHFhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczODgxOTcsImV4cCI6MjExMjk2NDE5N30.Vs2Rte2-pY78TmiwVJk3GMGd80YW2Z_9qdcy4N4Apok';
const API = SB_URL + '/functions/v1/tmdb';
const ROUNDS = 5, ROUND_TIME = 45;
const FILM_MAX = 1200, YEAR_MAX = 800;
const MIN_Y = 1900, MAX_Y = new Date().getFullYear();
const ROW = 36;
const GENRES = { 28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime', 99: 'Documentary', 18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History', 27: 'Horror', 10402: 'Music', 9648: 'Mystery', 10749: 'Romance', 878: 'Sci-Fi', 10770: 'TV Movie', 53: 'Thriller', 10752: 'War', 37: 'Western' };

const sb = supabase.createClient(SB_URL, SB_KEY);
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n || 0).toLocaleString('en-US');

let me = null, prof = null, g = null, chan = null;
const TIERS = ['Bronze III', 'Bronze II', 'Bronze I', 'Silver III', 'Silver II', 'Silver I', 'Gold III', 'Gold II', 'Gold I', 'Master', 'Cinephile III', 'Cinephile II', 'Cinephile I'];
const TIER_COL = [['#f0a868', '#8a4b1c'], ['#f2f5fa', '#7d8aa3'], ['#ffe27a', '#b07d0f'], ['#d8b4fe', '#6d28d9'], ['#f5b3ff', '#c026d3']];
const tierOf = (l) => (l < 3 ? 0 : l < 6 ? 1 : l < 9 ? 2 : l === 9 ? 3 : 4);
function badge(level, size = 44) {
  const t = tierOf(level), [c1, c2] = TIER_COL[t], id = 'bg' + level + '_' + size;
  const div = t === 3 ? 0 : 3 - ((level - (t === 4 ? 10 : t * 3)) % 3); // III=1 pip, II=2, I=3
  const pips = Array.from({ length: div }, (_, i) => `<circle cx="${24 + (i - (div - 1) / 2) * 9}" cy="41" r="3" fill="#fff"/>`).join('');
  const icon = t === 4 ? '<circle cx="24" cy="23" r="9" fill="none" stroke="#fff" stroke-width="3"/><circle cx="24" cy="23" r="2.4" fill="#fff"/><circle cx="24" cy="17.5" r="1.8" fill="#fff"/><circle cx="24" cy="28.5" r="1.8" fill="#fff"/><circle cx="18.5" cy="23" r="1.8" fill="#fff"/><circle cx="29.5" cy="23" r="1.8" fill="#fff"/>'
    : t === 3 ? '<path d="M14 29l3-12 7 7 7-7 3 12z" fill="#fff"/>'
    : '<path d="M24 13l3 6.5 7 .8-5.2 4.8 1.4 7-6.2-3.6-6.2 3.6 1.4-7L14 20.3l7-.8z" fill="#fff"/>';
  return `<svg class="badge" width="${size}" height="${size}" viewBox="0 0 48 52" aria-label="${TIERS[level]}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><path d="M24 2l19 7v14c0 13-8.5 22-19 27C13.5 45 5 36 5 23V9z" fill="url(#${id})" stroke="rgba(0,0,0,.25)"/>${icon}${pips}</svg>`;
}
function avatar(p, cls = 'av') {
  const letter = esc(((p && p.username) || '?')[0].toUpperCase());
  return p && p.avatar_url ? `<div class="${cls}"><img src="${esc(p.avatar_url)}" alt=""></div>` : `<div class="${cls}">${letter}</div>`;
}
function ago(ts) { if (!ts) return 'never'; const m = Math.round((Date.now() - new Date(ts)) / 60000); return m < 2 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago'; }
function segPick(wrap, cb) {
  wrap.querySelectorAll('button').forEach((b) => b.onclick = () => {
    wrap.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); cb(b.dataset.d || b.dataset.k);
  });
}
let currentTab = 'tab-play', prev = 'tab-play';

// ===== navigation =====
function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  const isTab = id.startsWith('tab-');
  $('tabbar').hidden = !isTab;
  if (isTab) {
    currentTab = id;
    document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === id));
    if (id === 'tab-ranked') loadRanked();
    if (id === 'tab-friends') loadFriends();
    if (id === 'tab-account') renderAccount();
  } else prev = currentTab;
  if (id === 'game') layoutWheel();
}
document.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => show(b.dataset.tab));
document.querySelectorAll('[data-back]').forEach((b) => b.onclick = () => show(currentTab));
document.querySelectorAll('[data-close]').forEach((b) => b.onclick = () => b.closest('.sheet').hidden = true);
document.querySelectorAll('.sheet').forEach((s) => s.addEventListener('click', (e) => { if (e.target === s && s.id !== 'reveal') s.hidden = true; }));
function home() { cleanup(); show(currentTab); }

let toastT;
function toast(msg, ms = 2600) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, ms); }
function loading(txt) { $('loadingText').textContent = txt; show('loading'); }

// ===== API =====
async function api(params) {
  const r = await fetch(API + '?' + new URLSearchParams(params), { headers: { Authorization: 'Bearer ' + SB_KEY, apikey: SB_KEY } });
  const j = await r.json().catch(() => ({ error: 'Bad response' }));
  if (j.error) throw new Error(j.error.includes('TMDB_TOKEN') ? 'The film API is not connected yet.' : j.error);
  return j;
}
async function getRounds(d) {
  const { rounds } = await api({ a: 'rounds', d, n: ROUNDS });
  if (!rounds || rounds.length < ROUNDS) throw new Error('Could not load enough films, try again.');
  return rounds;
}

// ===== auth =====
let signUpMode = true;
function needAuth() { if (me) return true; show('tab-account'); toast('Create an account to play online'); return false; }
function setAuthMode(up) {
  signUpMode = up;
  $('authTitle').textContent = up ? 'Create your account' : 'Welcome back';
  $('authGo').textContent = up ? 'Sign up' : 'Sign in';
  $('authSwitch').textContent = up ? 'I already have an account' : 'Create a new account';
  $('aUser').hidden = !up;
}
$('authSwitch').onclick = () => setAuthMode(!signUpMode);
$('authForm').onsubmit = async (e) => {
  e.preventDefault();
  const email = $('aEmail').value.trim(), password = $('aPass').value, username = $('aUser').value.trim();
  $('authErr').textContent = ''; $('authGo').disabled = true;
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
    toast('Welcome!');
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
$('userChip').onclick = () => show('tab-account');
$('accMenu').onclick = () => { $('newName').value = ''; paintTheme(); $('editSheet').hidden = false; };
// theme: dark (default), light, or follow the phone
function applyTheme(t) {
  const mode = t === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : t;
  document.documentElement.dataset.theme = mode;
  document.querySelector('meta[name=theme-color]').content = mode === 'light' ? '#f5f0ff' : '#140b26';
}
function getTheme() { try { return localStorage.getItem('cz-theme') || 'dark'; } catch { return 'dark'; } }
function paintTheme() { const t = getTheme(); $('themeSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.k === t)); }
segPick($('themeSeg'), (t) => { try { localStorage.setItem('cz-theme', t); } catch {} applyTheme(t); });
applyTheme(getTheme());
matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => { if (getTheme() === 'auto') applyTheme('auto'); });
$('renameForm').onsubmit = async (e) => {
  e.preventDefault();
  const { error } = await sb.rpc('set_username', { p_name: $('newName').value.trim() });
  if (error) return toast(error.message.includes('unique') ? 'Username taken' : error.message);
  await loadProfile(); $('editSheet').hidden = true; renderAccount(); toast('Saved');
};
$('avatarFile').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f || !me) return;
  try {
    toast('Uploading photo…');
    const bmp = await createImageBitmap(f);
    const s = Math.min(bmp.width, bmp.height), cv = document.createElement('canvas'); cv.width = cv.height = 256;
    cv.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 256, 256);
    const blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.85));
    const path = me.id + '/' + Date.now() + '.jpg';
    const up = await sb.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg', upsert: true });
    if (up.error) throw up.error;
    const url = sb.storage.from('avatars').getPublicUrl(path).data.publicUrl;
    const r = await sb.rpc('set_avatar', { p_url: url }); if (r.error) throw r.error;
    await loadProfile(); renderAccount(); toast('Photo updated');
  } catch (err) { toast('Could not upload: ' + (err.message || err)); }
};
$('signOut').onclick = async () => { await sb.auth.signOut(); me = null; prof = null; renderChip(); $('editSheet').hidden = true; show('tab-account'); };
// never await Supabase calls inside this callback (it locks the auth client): defer them
sb.auth.onAuthStateChange((_ev, session) => {
  me = session?.user ?? null;
  setTimeout(async () => {
    await loadProfile();
    listenInvites(); startPresence(); subscribePush();
    if (document.querySelector('.screen.tab.active')) show(currentTab);
  }, 0);
});

// ===== play tab =====
let soloDiff = 'normal', roomDiff = 'normal';
document.querySelectorAll('[data-go]').forEach((b) => b.onclick = () => {
  const m = b.dataset.go;
  if (m === 'solo') return show('soloSetup');
  if (m === 'hard') return startSolo('hard');
  if (m === 'ranked') return needAuth() && startRanked();
  if (m === 'friends') return needAuth() && show('tab-friends');
});
segPick($('diffs'), (d) => soloDiff = d);
segPick($('roomDiff'), (d) => roomDiff = d);
$('soloStart').onclick = () => startSolo(soloDiff);
async function startSolo(diff) {
  loading('Picking films…');
  try { const rounds = await getRounds(diff); beginGame({ mode: 'solo', diff, rounds }); }
  catch (e) { toast(e.message); show(currentTab); }
}

// ===== ranked tab: League · Rating · 1v1 =====
let rkView = 'league';
segPick($('rkTabs'), (k) => { rkView = k; loadRanked(); });
$('tierList').innerHTML = TIERS.map((n, i) => `<div class="tier-row">${badge(i, 30)}<span>${n}</span></div>`).join('');
function loadRanked() {
  ['league', 'rating', 'mmr'].forEach((k) => $('rk-' + k).hidden = k !== rkView);
  if (rkView === 'league') loadLeague();
  if (rkView === 'rating') { $('myRating').textContent = prof ? prof.rating : '—'; loadBoard('rating', $('ratingList')); }
  if (rkView === 'mmr') {
    $('myElo').textContent = prof ? prof.elo : '—';
    $('myRecord').textContent = prof ? `${prof.ranked_wins}W · ${prof.ranked_games - prof.ranked_wins}L · random opponent online` : 'Sign in to play ranked';
    loadBoard('elo', $('lbList'));
  }
}
$('findMatch').onclick = () => needAuth() && startRanked();
async function loadBoard(key, el) {
  el.innerHTML = '<li>Loading…</li>';
  const { data, error } = await sb.from('profiles').select('id, username, avatar_url, elo, rating, league_level').order(key, { ascending: false }).limit(50);
  if (error) return el.innerHTML = `<li>${esc(error.message)}</li>`;
  el.innerHTML = (data || []).map((p) => `<li class="${p.id === me?.id ? 'me' : ''}" data-u="${esc(p.id)}">${avatar(p)}<span>${esc(p.username)}</span>${badge(p.league_level, 24)}<b>${fmt(p[key])}</b></li>`).join('') || '<li>No players yet. Be the first!</li>';
}
function weekLeft() {
  const now = new Date(), d = new Date(now); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
  const h = Math.max(0, Math.round((d - now) / 3600000));
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h left` : `${h}h left`;
}
async function loadLeague() {
  const card = $('leagueCard'), list = $('leagueList');
  if (!me || !prof) { card.innerHTML = `${badge(0, 64)}<div><b>Bronze III</b><span>Create an account to join a weekly league.</span></div>`; list.innerHTML = ''; return; }
  const { data: wk } = await sb.rpc('cur_week');
  const { data: rows } = await sb.from('league_members').select('*').eq('user_id', me.id).order('week', { ascending: false }).limit(2);
  const cur = (rows || []).find((r) => r.week === wk);
  const last = (rows || []).find((r) => r.week !== wk && r.result != null);
  const lastTxt = last ? (last.result > 0 ? `Last week: up ${last.result} division${last.result > 1 ? 's' : ''}!` : last.result < 0 ? 'Last week: relegated one division' : 'Last week: stayed in your division') : '';
  const lvl = prof.league_level;
  if (!cur) {
    card.innerHTML = `${badge(lvl, 64)}<div><b>${TIERS[lvl]}</b><span>Play a solo game this week to join a group of up to 30 players at your level. ${weekLeft()}.</span>${lastTxt ? `<em>${lastTxt}</em>` : ''}</div>`;
    list.innerHTML = ''; return;
  }
  const { data: mem } = await sb.from('league_members').select('user_id, points, games, profiles(username, avatar_url)').eq('group_id', cur.group_id).order('points', { ascending: false });
  const n = (mem || []).length, up1 = Math.max(3, Math.ceil(n * 0.3));
  const myRank = (mem || []).findIndex((m) => m.user_id === me.id) + 1;
  card.innerHTML = `${badge(cur.level, 64)}<div><b>${TIERS[cur.level]}</b><span>#${myRank} of ${n} · ${fmt(cur.points)} pts · ${weekLeft()}</span>${lastTxt ? `<em>${lastTxt}</em>` : ''}</div>`;
  list.innerHTML = (mem || []).map((m, i) => {
    const r = i + 1, z = m.points > 0 && r <= 3 ? 'z2' : m.points > 0 && r <= up1 ? 'z1' : (cur.level >= 6 && n >= 8 && r > n - 5) ? 'zd' : '';
    return `<li class="${z} ${m.user_id === me.id ? 'me' : ''}" data-u="${esc(m.user_id)}">${avatar({ username: m.profiles?.username, avatar_url: m.profiles?.avatar_url })}<span>${esc(m.profiles?.username)}<small>${m.games} game${m.games === 1 ? '' : 's'}</small></span><b>${fmt(m.points)}</b></li>`;
  }).join('');
}
['lbList', 'ratingList', 'leagueList'].forEach((id) => $(id).addEventListener('click', (e) => { const li = e.target.closest('[data-u]'); if (li) viewPlayer(li.dataset.u); }));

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

// ===== friends tab =====
let lobbyMatch = null;
$('createRoom').onclick = async () => {
  if (!needAuth()) return;
  loading('Setting up your room…');
  try {
    const rounds = await getRounds(roomDiff);
    const { data: m, error } = await sb.rpc('create_room', { p_rounds: rounds, p_difficulty: roomDiff });
    if (error) throw error;
    openLobby(m);
  } catch (e) { toast(e.message); show('tab-friends'); }
};
$('joinForm').onsubmit = async (e) => {
  e.preventDefault();
  if (!needAuth()) return;
  const code = $('joinCode').value.trim().toUpperCase();
  if (code.length !== 5) return toast('Codes have 5 characters');
  const { data: m, error } = await sb.rpc('join_room', { p_code: code });
  if (error) return toast(error.message);
  openLobby(m);
};
function openLobby(m) {
  lobbyMatch = m;
  const host = m.host === me.id;
  $('roomCode').textContent = m.code; $('copyHint').textContent = 'Tap to copy';
  $('startRoom').hidden = !host; $('waitHost').hidden = host; $('waitHost').textContent = 'Waiting for the host to start…';
  show('lobby');
  refreshLobby();
  chan = sb.channel('lobby-' + m.id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'match_players', filter: 'match_id=eq.' + m.id }, refreshLobby)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'matches', filter: 'id=eq.' + m.id }, (p) => { if (p.new.status === 'playing' && !host) startFromLobby(); })
    .subscribe();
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

async function loadFriends() {
  if (!me) { $('requests').innerHTML = ''; $('friendList').innerHTML = '<li><span class="nm">Sign in to add friends</span></li>'; return; }
  const { data } = await sb.from('friendships').select('requester, addressee, status');
  const rows = data || [];
  const ids = [...new Set(rows.map((r) => (r.requester === me.id ? r.addressee : r.requester)))];
  const { data: ps } = ids.length ? await sb.from('profiles').select('id, username, elo, best_solo, avatar_url, last_seen, league_level').in('id', ids) : { data: [] };
  const P = Object.fromEntries((ps || []).map((p) => [p.id, p]));
  const incoming = rows.filter((r) => r.status === 'pending' && r.addressee === me.id);
  const outgoing = rows.filter((r) => r.status === 'pending' && r.requester === me.id);
  const friends = rows.filter((r) => r.status === 'accepted').map((r) => P[r.requester === me.id ? r.addressee : r.requester]).filter(Boolean).sort((a, b) => (online.has(b.id) - online.has(a.id)) || (b.elo - a.elo));
  $('onlineCount').textContent = friends.length ? `· ${friends.filter((f) => online.has(f.id)).length} online` : '';
  const av = (p) => avatar(p);
  const { data: invs } = await sb.from('invites').select('id, from_user, created_at, profiles!invites_from_user_fkey(username)').eq('to_user', me.id).eq('status', 'pending').gt('created_at', new Date(Date.now() - 30 * 60000).toISOString());
  $('requests').innerHTML = (invs || []).map((i) => `<li><div class="av">${esc((i.profiles?.username || '?')[0].toUpperCase())}</div><div class="nm">${esc(i.profiles?.username)}<span>challenges you to a game</span></div><button class="mini" data-inv="${esc(i.id)}">Join</button><button class="mini alt" data-invno="${esc(i.id)}">✕</button></li>`).join('') + incoming.map((r) => { const p = P[r.requester]; return `<li>${av(p)}<div class="nm">${esc(p?.username)}<span>wants to be your friend</span></div><button class="mini" data-acc="${esc(r.requester)}">Accept</button><button class="mini alt" data-dec="${esc(r.requester)}">✕</button></li>`; }).join('')
    + outgoing.map((r) => { const p = P[r.addressee]; return `<li>${av(p)}<div class="nm">${esc(p?.username)}<span>Request sent</span></div></li>`; }).join('');
  $('friendList').innerHTML = friends.length ? friends.map((p) => `<li><div class="av-wrap">${av(p)}<i class="dot ${online.has(p.id) ? 'on' : ''}"></i></div><button class="nm" data-view="${esc(p.id)}">${esc(p.username)}<span>${online.has(p.id) ? '<b class="on-t">Online</b>' : 'Seen ' + ago(p.last_seen)} · ${TIERS[p.league_level]}</span></button><button class="mini" data-chal="${esc(p.id)}" data-name="${esc(p.username)}">Challenge</button></li>`).join('') : '<li><span class="nm"><span>No friends yet. Add one by username.</span></span></li>';
}
$('addFriend').onsubmit = async (e) => {
  e.preventDefault();
  if (!needAuth()) return;
  const name = $('friendName').value.trim();
  const { data, error } = await sb.rpc('add_friend', { p_username: name });
  if (error) return toast(error.message);
  $('friendName').value = '';
  toast(data === 'accepted' ? 'You are now friends!' : 'Friend request sent');
  const { data: t } = await sb.from('profiles').select('id').ilike('username', name).maybeSingle();
  if (t) push({ type: 'friend', to: t.id });
  loadFriends();
};
$('tab-friends').addEventListener('click', async (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.acc) { await sb.rpc('answer_friend', { p_user: t.dataset.acc, p_accept: true }); loadFriends(); }
  if (t.dataset.dec) { await sb.rpc('answer_friend', { p_user: t.dataset.dec, p_accept: false }); loadFriends(); }
  if (t.dataset.view) viewPlayer(t.dataset.view);
  if (t.dataset.chal) challenge(t.dataset.chal, t.dataset.name);
  if (t.dataset.inv) answerInvite(t.dataset.inv, true);
  if (t.dataset.invno) { await answerInvite(t.dataset.invno, false); loadFriends(); }
});

// ===== friend challenges =====
async function challenge(friendId, name) {
  loading('Setting up a game with ' + name + '…');
  try {
    const rounds = await getRounds(roomDiff);
    const { data: m, error } = await sb.rpc('create_room', { p_rounds: rounds, p_difficulty: roomDiff });
    if (error) throw error;
    const r = await sb.rpc('invite_friend', { p_match: m.id, p_to: friendId });
    if (r.error) throw r.error;
    const { data: inv } = await sb.from('invites').select('id').eq('match_id', m.id).eq('to_user', friendId).maybeSingle();
    if (inv) push({ type: 'invite', invite_id: inv.id });
    openLobby(m);
    $('waitHost').hidden = false; $('waitHost').textContent = 'Invite sent to ' + name + '. Start when they join.';
  } catch (e) { toast(e.message); show('tab-friends'); }
}
async function answerInvite(id, accept) {
  $('inviteSheet').hidden = true;
  const { data: code, error } = await sb.rpc('respond_invite', { p_id: id, p_accept: accept });
  if (error) { toast(error.message); return loadFriends(); }
  if (!accept) return;
  if (g) { toast('Finish your current game first'); return; }
  const { data: m, error: e2 } = await sb.rpc('join_room', { p_code: code });
  if (e2) return toast(e2.message);
  cleanup(); openLobby(m);
}
let invChan = null, pendingInvite = null;
// who is online right now (realtime presence) + last seen
const online = new Set(); let presChan = null, touchT = null;
function startPresence() {
  if (presChan) { sb.removeChannel(presChan); presChan = null; }
  clearInterval(touchT);
  if (!me) return;
  presChan = sb.channel('online', { config: { presence: { key: me.id } } });
  presChan.on('presence', { event: 'sync' }, () => {
    online.clear(); Object.keys(presChan.presenceState()).forEach((k) => online.add(k));
    if (currentTab === 'tab-friends') loadFriends();
  }).subscribe((st) => { if (st === 'SUBSCRIBED') presChan.track({ at: Date.now() }); });
  sb.rpc('touch'); touchT = setInterval(() => sb.rpc('touch'), 60000);
}
// notifications (shown through the service worker so they also work on Android)
let swReg = null;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then((r) => swReg = r).catch(() => {});
function paintNotif() {
  const b = $('notifBtn');
  if (!('Notification' in window)) { b.hidden = true; return; }
  b.textContent = Notification.permission === 'granted' ? 'Notifications on' : 'Turn on notifications';
  b.classList.toggle('on', Notification.permission === 'granted');
}
$('notifBtn').onclick = async () => {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'denied') return toast('Notifications are blocked: allow them in your browser settings');
  const r = await Notification.requestPermission(); paintNotif();
  if (r === 'granted') { await subscribePush(); notify('Notifications are on', 'You will hear about challenges and friend requests, even with the app closed.'); }
};
paintNotif();
const VAPID = 'BHswXPAMDExUWKJ8Mhp1u6g2kE7lBM5GJtzGRbTqec3pT_Ph6tylIrwNK0337XWha02E3DrZz54_neP3oNNRc1I';
function push(body) { sb.functions.invoke('notify', { body }).catch(() => {}); }
async function subscribePush() {
  try {
    if (!me || !('PushManager' in window) || Notification.permission !== 'granted') return;
    const reg = swReg || await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const raw = atob(VAPID.replace(/-/g, '+').replace(/_/g, '/'));
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) });
    }
    const j = sub.toJSON();
    await sb.rpc('save_push_sub', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
  } catch (e) { console.warn('push', e); }
}
function notify(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const o = { body, icon: 'icon.png', badge: 'icon.png' };
  if (swReg) swReg.showNotification(title, o); else try { new Notification(title, o); } catch {}
}
async function listenInvites() {
  if (invChan) { sb.removeChannel(invChan); invChan = null; }
  if (!me) return;
  invChan = sb.channel('inv-' + me.id)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'invites', filter: 'to_user=eq.' + me.id }, async (p) => {
      const { data: from } = await sb.from('profiles').select('username').eq('id', p.new.from_user).maybeSingle();
      const name = from?.username || 'A friend';
      if (g) { toast(name + ' challenged you. Check the Friends tab after this game.', 4000); return; }
      pendingInvite = p.new.id;
      $('invAv').textContent = name[0].toUpperCase();
      $('invTitle').textContent = name + ' challenges you!';
      $('invText').textContent = 'Play the same 5 stills, at the same time.';
      $('inviteSheet').hidden = false;
      if (currentTab === 'tab-friends') loadFriends();
    })
    .subscribe();
}
$('invYes').onclick = () => pendingInvite && answerInvite(pendingInvite, true);
$('invNo').onclick = () => pendingInvite && answerInvite(pendingInvite, false);

// ===== account tab + stats =====
async function renderAccount() {
  $('authForm').hidden = !!me; $('accBody').hidden = !me; $('accMenu').hidden = !me;
  if (!me) return setAuthMode(signUpMode);
  if (!prof) { $('meName').textContent = 'Loading…'; $('statsBox').innerHTML = ''; await loadProfile(); }
  if (!prof) { $('meName').textContent = 'Could not load your profile'; $('statsBox').innerHTML = '<p class="empty">Check your connection and reopen this tab.</p>'; return; }
  $('meAvatar').innerHTML = prof.avatar_url ? `<img src="${esc(prof.avatar_url)}" alt="">` : esc(prof.username[0].toUpperCase()) + '<span class="cam">+</span>';
  $('meName').textContent = prof.username;
  $('meSince').textContent = 'Playing since ' + new Date(prof.created_at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  $('statsBox').innerHTML = '<p class="empty">Loading stats…</p>';
  const { data } = await sb.from('games').select('*').eq('user_id', me.id).order('created_at', { ascending: false }).limit(300);
  $('statsBox').innerHTML = statsHtml(prof, data || [], true);
}
function statsHtml(p, games, own) {
  const rounds = games.flatMap((gm) => gm.rounds || []);
  const found = rounds.filter((r) => r.fp === FILM_MAX).length;
  const withY = rounds.filter((r) => r.y != null);
  const gap = withY.length ? withY.reduce((s, r) => s + Math.abs(r.y - r.year), 0) / withY.length : null;
  const avg = games.length ? Math.round(games.reduce((s, x) => s + x.score, 0) / games.length) : 0;
  let h = `<div class="rank-row">
    <div>${badge(p.league_level, 40)}<b>${TIERS[p.league_level]}</b><span>League</span></div>
    <div><b class="big">${p.rating}</b><span>Rating</span></div>
    <div><b class="big">${p.elo}</b><span>1v1 MMR</span></div>
  </div>
  <div class="stats four">
    <div><b>${games.length}</b><span>Games</span></div>
    <div><b>${fmt(avg)}</b><span>Avg score</span></div>
    <div><b>${rounds.length ? Math.round(found / rounds.length * 100) : 0}%</b><span>Films found</span></div>
    <div><b>${gap == null ? '—' : gap.toFixed(1)}</b><span>Years off</span></div>
  </div>`;
  const gs = {};
  rounds.forEach((r) => (r.genres || []).forEach((id) => { if (!GENRES[id]) return; gs[id] ??= { n: 0, f: 0 }; gs[id].n++; if (r.fp === FILM_MAX) gs[id].f++; }));
  const list = Object.entries(gs).filter(([, v]) => v.n >= 2).map(([id, v]) => [id, Math.round(v.f / v.n * 100), v.n]).sort((a, b) => b[1] - a[1] || b[2] - a[2]);
  h += '<h3 class="sec-t">Your genres</h3>';
  if (list.length >= 2) {
    const best = list.slice(0, 3), worst = list.slice(-2).filter((x) => !best.includes(x));
    h += `<div class="genre-chips"><div><span class="muted small">Strongest</span>${best.map(([id, pc]) => `<em class="gc good-bg">${GENRES[id]} ${pc}%</em>`).join('')}</div>${worst.length ? `<div><span class="muted small">To work on</span>${worst.map(([id, pc]) => `<em class="gc bad-bg">${GENRES[id]} ${pc}%</em>`).join('')}</div>` : ''}</div>`;
  } else h += '<p class="empty">Play a few games to see your strongest genres.</p>';
  // history
  h += '<h3 class="sec-t">History</h3>';
  const modeName = (gm) => gm.mode === 'ranked' ? 'Ranked' : gm.mode === 'friends' ? 'Friends room' : 'Solo · ' + gm.difficulty;
  h += games.length ? '<ul class="hist">' + games.slice(0, 30).map((gm, i) => `<li data-g="${i}"><span>${esc(modeName(gm))}</span><small>${new Date(gm.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · ${(gm.rounds || []).filter((r) => r.fp === FILM_MAX).length}/5 films</small><b>${fmt(gm.score)}</b></li>`).join('') + '</ul>' : '<p class="empty">No games yet.</p>';
  histCache = games;
  return h;
}
let histCache = [];
function recapHtml(rounds) {
  return '<ul class="recap">' + rounds.map((l) => `<li><img src="${esc(l.thumb)}" alt=""><div><b>${esc(l.title)}</b><span>${l.year} · you: ${esc(l.pick?.title ?? '—')}, ${l.y ?? '—'}</span></div><em>${fmt(l.fp + l.yp)}</em></li>`).join('') + '</ul>';
}
document.addEventListener('click', (e) => {
  const li = e.target.closest('.hist li[data-g]'); if (!li) return;
  const gm = histCache[+li.dataset.g]; if (!gm) return;
  $('viewerBody').innerHTML = `<h2>${fmt(gm.score)} <span class="muted small">/ 10,000</span></h2><p class="muted">${new Date(gm.created_at).toLocaleString('en-GB')}</p>` + recapHtml(gm.rounds || []);
  $('viewer').hidden = false;
});
async function viewPlayer(id) {
  $('viewerBody').innerHTML = '<p class="muted">Loading…</p>'; $('viewer').hidden = false;
  const [{ data: p }, { data: games }] = await Promise.all([
    sb.from('profiles').select('*').eq('id', id).maybeSingle(),
    sb.from('games').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(200),
  ]);
  if (!p) return $('viewerBody').innerHTML = '<p class="muted">Player not found</p>';
  $('viewerBody').innerHTML = `<div class="me-head"><div class="avatar">${esc(p.username[0].toUpperCase())}</div><div><h2>${esc(p.username)}</h2></div></div>` + statsHtml(p, games || [], false);
}

function cleanup() {
  stopSearch(); clearInterval(g?.timerId); clearInterval(resPoll);
  if (chan) { sb.removeChannel(chan); chan = null; }
  lobbyMatch = null; g = null;
  $('reveal').hidden = true; $('confirmQuit').hidden = true;
}

// ===== zoomable still =====
const wrap = $('stillWrap'), img = $('still');
let Z = { s0: 1, z: 1, x: 0, y: 0, iw: 1, ih: 1 };
function fitImage() {
  const W = wrap.clientWidth, H = wrap.clientHeight;
  Z.iw = img.naturalWidth || 1; Z.ih = img.naturalHeight || 1;
  Z.s0 = Math.min(W / Z.iw, H / Z.ih);
  Z.z = 1; Z.x = (W - Z.iw * Z.s0) / 2; Z.y = (H - Z.ih * Z.s0) / 2;
  img.style.width = Z.iw + 'px'; img.style.height = Z.ih + 'px';
  applyZ();
}
function clampZ() {
  const W = wrap.clientWidth, H = wrap.clientHeight, s = Z.s0 * Z.z, w = Z.iw * s, h = Z.ih * s;
  Z.x = w <= W ? (W - w) / 2 : Math.min(0, Math.max(W - w, Z.x));
  Z.y = h <= H ? (H - h) / 2 : Math.min(0, Math.max(H - h, Z.y));
}
function applyZ() { clampZ(); img.style.transform = `translate(${Z.x}px,${Z.y}px) scale(${Z.s0 * Z.z})`; }
function zoomAt(nz, cx, cy) {
  nz = Math.min(5, Math.max(1, nz));
  const k = nz / Z.z;
  Z.x = cx - (cx - Z.x) * k; Z.y = cy - (cy - Z.y) * k; Z.z = nz; applyZ();
  $('zoomHint').classList.add('gone');
}
const ptrs = new Map(); let pinch = null, lastTap = 0, moved = false;
wrap.addEventListener('pointerdown', (e) => {
  wrap.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = false;
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: Z.z }; }
  if (document.activeElement === search) search.blur();
  resultsEl.innerHTML = '';
});
wrap.addEventListener('pointermove', (e) => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  const r = wrap.getBoundingClientRect();
  if (ptrs.size === 2 && pinch) {
    p.x = e.clientX; p.y = e.clientY;
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    zoomAt(pinch.z * d / pinch.d, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); moved = true;
  } else if (ptrs.size === 1 && Z.z > 1) {
    Z.x += e.clientX - p.x; Z.y += e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; applyZ(); moved = true;
  }
});
const endPtr = (e) => {
  ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null;
  if (e.type === 'pointerup' && !moved && ptrs.size === 0) {
    const now = Date.now(), r = wrap.getBoundingClientRect();
    if (now - lastTap < 300) { zoomAt(Z.z > 1.2 ? 1 : 2.5, e.clientX - r.left, e.clientY - r.top); lastTap = 0; } else lastTap = now;
  }
};
wrap.addEventListener('pointerup', endPtr); wrap.addEventListener('pointercancel', endPtr);
wrap.addEventListener('wheel', (e) => { e.preventDefault(); const r = wrap.getBoundingClientRect(); zoomAt(Z.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
new ResizeObserver(() => { if (img.naturalWidth) fitImage(); }).observe(wrap);

// ===== year wheel =====
const wheel = $('yearWheel');
let yearSet = false, ignoreScroll = false;
wheel.innerHTML = '<div class="pad"></div>' + Array.from({ length: MAX_Y - MIN_Y + 1 }, (_, i) => { const y = MAX_Y - i; return `<div class="${y % 10 === 0 ? 'dec' : ''}" data-y="${y}">${y}</div>`; }).join('') + '<div class="pad"></div>';
const yearRows = [...wheel.querySelectorAll('[data-y]')];
function layoutWheel() { const pad = Math.max(0, wheel.clientHeight / 2 - ROW / 2); wheel.querySelectorAll('.pad').forEach((p) => p.style.height = pad + 'px'); }
function wheelYear() { const i = Math.round(wheel.scrollTop / ROW); return Math.min(MAX_Y, Math.max(MIN_Y, MAX_Y - i)); }
function setWheel(y, set = false) { ignoreScroll = true; wheel.scrollTop = (MAX_Y - y) * ROW; yearSet = set; paintYear(); setTimeout(() => ignoreScroll = false, 120); }
function paintYear() {
  const y = wheelYear();
  yearRows.forEach((r) => r.classList.toggle('on', +r.dataset.y === y));
  const rd = $('yearRead'); rd.textContent = yearSet ? y : 'Year?'; rd.classList.toggle('unset', !yearSet);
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
      resultsEl.innerHTML = results.length ? results.map((f, i) => `<li data-i="${i}">${f.poster ? `<img src="${esc(f.poster)}" alt="" loading="lazy">` : '<div class="noimg"></div>'}<div><b>${esc(f.title)}</b><span>${esc((f.genres || []).map((x) => GENRES[x]).filter(Boolean).slice(0, 2).join(' · ') || 'Movie')}</span></div></li>`).join('') : '<li class="hint">No film found</li>';
    } catch (e) { resultsEl.innerHTML = `<li class="hint">${esc(e.message)}</li>`; }
  }, 250);
});
resultsEl.addEventListener('click', (e) => { const li = e.target.closest('li[data-i]'); if (li) setPick(lastResults[+li.dataset.i]); });
search.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!pick && resultsEl.querySelector('li[data-i]')) setPick(lastResults[0]); else lockIn(); } });
function setPick(f, keepText = false) {
  pick = f || null;
  $('island').classList.toggle('picked', !!pick);
  $('clearPick').hidden = !pick;
  if (pick) { search.value = pick.title; resultsEl.innerHTML = ''; search.blur(); }
  else if (!keepText) search.value = '';
}
$('clearPick').onclick = () => { setPick(null); search.focus(); };
$('guessBtn').onclick = () => lockIn();
if (window.visualViewport) {
  const vv = window.visualViewport;
  const fit = () => { const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop); document.querySelector('.island-wrap').style.transform = kb > 60 ? `translateY(${-kb}px)` : ''; };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
}

// ===== scoring =====
// film: 1,200 exact · 600 same franchise · 360 very similar film · up to 240 for shared genres
function filmScore(r, p) {
  if (!p) return { pts: 0, k: 'none' };
  if (p.id === r.id) return { pts: FILM_MAX, k: 'exact' };
  if ((r.collection || []).includes(p.id)) return { pts: 600, k: 'franchise', note: 'Same franchise: half points' };
  if ((r.related || []).includes(p.id)) return { pts: 360, k: 'close', note: 'Very similar film: partial points' };
  const a = new Set(r.genres || []), b = new Set(p.genres || []);
  const inter = [...a].filter((x) => b.has(x));
  if (inter.length) {
    const j = inter.length / new Set([...a, ...b]).size;
    const pts = Math.max(40, Math.round(240 * j / 10) * 10);
    return { pts, k: 'genre', note: 'Same genre (' + inter.map((x) => GENRES[x]).filter(Boolean).join(', ') + '): a few points' };
  }
  return { pts: 0, k: 'wrong' };
}
// year: bell-shaped. 1 year off ≈ -1%, 5 off ≈ -23%, 10 off ≈ -64%, 20 off ≈ nothing
function yearScore(guess, real) { if (guess == null) return 0; const d = Math.abs(guess - real); return Math.round(YEAR_MAX * Math.exp(-(d * d) / 98) / 5) * 5; }

// ===== game =====
function preload(url) { const i = new Image(); i.src = url; }
function beginGame(o) {
  clearInterval(searchPoll); clearTimeout(searchTimeout);
  g = { ...o, i: 0, score: 0, log: [], locked: false, quitArmed: false };
  if (o.rounds[1]) preload(o.rounds[1].image);
  $('opps').innerHTML = '';
  if (g.matchId) watchMatch();
  show('game');
  loadRound();
}
function loadRound() {
  const r = g.rounds[g.i];
  g.locked = false;
  img.classList.remove('ready');
  img.onload = () => { fitImage(); img.classList.add('ready'); };
  img.onerror = () => toast('Image failed to load');
  img.src = r.image;
  $('zoomHint').classList.toggle('gone', g.i > 0);
  if (g.rounds[g.i + 1]) preload(g.rounds[g.i + 1].image);
  $('roundLbl').textContent = (g.i + 1) + ' / ' + ROUNDS;
  $('scoreLbl').textContent = fmt(g.score);
  setPick(null); resultsEl.innerHTML = '';
  requestAnimationFrame(() => { layoutWheel(); setWheel(2000, false); });
  clearInterval(g.timerId);
  const t = $('timer');
  if (g.matchId) {
    let left = ROUND_TIME; t.hidden = false; t.textContent = left; t.classList.remove('low');
    g.timerId = setInterval(() => { left--; t.textContent = Math.max(0, left); t.classList.toggle('low', left <= 10); if (left <= 0) { clearInterval(g.timerId); lockIn(true); } }, 1000);
  } else t.hidden = true;
}
function lockIn(timeout = false) {
  if (!g || g.locked) return;
  if (!timeout && !yearSet) { toast('Slide the year on the right first'); return; }
  g.locked = true; clearInterval(g.timerId);
  const r = g.rounds[g.i];
  const yGuess = yearSet ? wheelYear() : null;
  const f = filmScore(r, pick), yp = yearScore(yGuess, r.year), pts = f.pts + yp;
  g.score += pts;
  g.log.push({ id: r.id, title: r.title, year: r.year, thumb: r.thumb || r.image, genres: r.genres || [], pick: pick ? { id: pick.id, title: pick.title } : null, y: yGuess, fp: f.pts, yp, k: f.k });
  if (g.matchId) sb.rpc('submit_round', { p_match: g.matchId, p_round: g.i + 1, p_score: g.score });
  $('rvRound').textContent = (timeout ? "Time's up · " : '') + 'Round ' + (g.i + 1);
  $('rvTitle').textContent = r.title; $('rvYear').textContent = r.year;
  $('rvFilm').textContent = pick ? pick.title : 'No guess';
  $('rvFilmPts').textContent = '+' + fmt(f.pts); $('rvFilmPts').className = f.k === 'exact' ? 'good' : f.pts ? 'mid' : 'bad';
  $('rvNote').hidden = !f.note; $('rvNote').textContent = f.note || '';
  $('rvYourYear').textContent = yGuess == null ? '—' : yGuess + (yGuess === r.year ? ' · exact!' : ` · ${Math.abs(yGuess - r.year)} off`);
  $('rvYearPts').textContent = '+' + fmt(yp); $('rvYearPts').className = yp >= 600 ? 'good' : yp ? 'mid' : 'bad';
  $('rvPts').textContent = fmt(pts);
  $('nextBtn').textContent = g.i + 1 < ROUNDS ? 'Next' : 'See results';
  $('scoreLbl').textContent = fmt(g.score);
  $('reveal').hidden = false;
}
$('nextBtn').onclick = () => {
  $('reveal').hidden = true;
  if (!g) return;
  g.i++;
  if (g.i < ROUNDS) loadRound(); else endGame();
};

// leaving: free in solo, keeps your score in a friends room, forfeit (lose ELO) in ranked
$('quitBtn').onclick = async () => {
  if (!g) return home();
  if (g.mode === 'ranked') { $('confirmQuit').hidden = false; return; }
  if (g.mode === 'friends') await sb.rpc('finish_match', { p_match: g.matchId, p_score: g.score });
  home();
};
$('quitYes').onclick = async () => {
  const m = g?.matchId; $('confirmQuit').hidden = true;
  if (m) { await sb.rpc('forfeit_match', { p_match: m }); await sb.rpc('save_game', { p_mode: 'ranked', p_difficulty: 'normal', p_score: 0, p_rounds: g.log, p_match: m }); }
  toast('Match forfeited'); await loadProfile(); home();
};

// ===== multiplayer =====
let players = [];
async function refreshPlayers() {
  if (!g?.matchId) return;
  const { data } = await sb.from('match_players').select('user_id, score, round_done, finished, elo_change, profiles(username)').eq('match_id', g.matchId).order('score', { ascending: false });
  players = data || [];
  $('opps').innerHTML = players.filter((p) => p.user_id !== me?.id).map((p) => `<div>${esc(p.profiles?.username)} · ${p.finished ? 'done' : 'R' + Math.min(ROUNDS, p.round_done + 1)}<b>${fmt(p.score)}</b></div>`).join('');
  if ($('results-screen').classList.contains('active')) renderBoard();
}
function watchMatch() {
  if (chan) sb.removeChannel(chan);
  chan = sb.channel('play-' + g.matchId).on('postgres_changes', { event: '*', schema: 'public', table: 'match_players', filter: 'match_id=eq.' + g.matchId }, refreshPlayers).subscribe();
  refreshPlayers();
}

// ===== results =====
let resPoll = null;
async function endGame() {
  const total = g.score;
  $('resTotal').textContent = fmt(total);
  $('resTitle').textContent = g.mode === 'ranked' ? 'Ranked match' : g.mode === 'friends' ? 'Room results' : 'Solo · ' + g.diff;
  $('resMsg').textContent = total >= 8000 ? 'Cinephile level.' : total >= 5000 ? 'Solid eye for film.' : total >= 2500 ? 'Not bad, keep watching!' : 'Time for a movie marathon.';
  $('resRecap').innerHTML = recapHtml(g.log).replace(/^<ul class="recap">|<\/ul>$/g, '');
  $('resBoard').innerHTML = '';
  $('againBtn').textContent = g.mode === 'ranked' ? 'Find new match' : g.mode === 'friends' ? 'Back to friends' : 'Play again';
  show('results-screen');
  if (me) sb.rpc('save_game', { p_mode: g.mode, p_difficulty: g.diff, p_score: total, p_rounds: g.log, p_match: g.matchId ?? null }).then(({ data }) => {
    if (data && data.rating_change != null) { const d = data.rating_change; $('resMsg').textContent += ` Rating ${d >= 0 ? '+' : ''}${d} · +${fmt(data.league_points)} league points.`; loadProfile(); }
  });
  if (g.matchId) {
    await sb.rpc('finish_match', { p_match: g.matchId, p_score: total });
    await refreshPlayers();
    resPoll = setInterval(() => { refreshPlayers(); if (g?.mode === 'ranked') sb.rpc('claim_forfeit', { p_match: g.matchId }); }, 5000);
  } else if (!me) $('resMsg').textContent += ' Create an account to keep your stats.';
  loadProfile();
}
function renderBoard() {
  const waiting = players.some((p) => !p.finished);
  $('resBoard').innerHTML = players.map((p) => {
    const d = p.elo_change == null ? '' : `<span class="d ${p.elo_change >= 0 ? 'up' : 'down'}">${p.elo_change >= 0 ? '+' : ''}${p.elo_change}</span>`;
    return `<li class="${p.user_id === me?.id ? 'me' : ''} ${p.finished ? '' : 'wait'}"><span>${esc(p.profiles?.username)}${p.finished ? '' : ' · playing…'}</span><b>${fmt(p.score)}${d}</b></li>`;
  }).join('');
  if (!waiting && players.length) {
    clearInterval(resPoll);
    if (g?.mode === 'ranked' && players.length > 1) $('resMsg').textContent = players[0].score === players[1].score ? 'Draw!' : players[0].user_id === me?.id ? 'You won!' : 'You lost this one.';
    loadProfile();
  }
}
$('againBtn').onclick = () => {
  const mode = g?.mode, diff = g?.diff;
  cleanup();
  if (mode === 'ranked') return startRanked();
  if (mode === 'friends') return show('tab-friends');
  startSolo(diff || 'normal');
};
$('homeBtn').onclick = home;

show(location.hash === '#friends' ? 'tab-friends' : 'tab-play');
}
