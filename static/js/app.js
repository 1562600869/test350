const API_BASE = '/api';
let currentUser = null;
let currentChallengeId = null;
let currentSortBy = 'total_days';

function getUserId() {
    return localStorage.getItem('user_id');
}

function setUserId(id) {
    localStorage.setItem('user_id', id);
}

function getUsername() {
    return localStorage.getItem('username');
}

function setUsername(name) {
    localStorage.setItem('username', name);
}

async function apiRequest(url, method = 'GET', data = null) {
    const options = {
        method,
        headers: { 'Content-Type': 'application/json' }
    };
    if (data) options.body = JSON.stringify(data);
    const res = await fetch(API_BASE + url, options);
    const result = await res.json();
    return result;
}

function showView(viewName) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    
    const view = document.getElementById('view-' + viewName);
    if (view) view.classList.add('active');
    
    const btn = document.querySelector('.nav-btn[data-view="' + viewName + '"]');
    if (btn) btn.classList.add('active');
}

function showModal(modalId) {
    document.getElementById(modalId).classList.add('active');
}

function hideModal(modalId) {
    document.getElementById(modalId).classList.remove('active');
}

function initUser() {
    const uid = getUserId();
    const name = getUsername();
    if (uid && name) {
        currentUser = { id: uid, username: name };
        document.getElementById('username-display').textContent = name;
        document.getElementById('login-btn').textContent = '退出';
    }
}

async function login() {
    const username = document.getElementById('login-username').value.trim();
    if (!username) return alert('请输入用户名');
    
    const result = await apiRequest('/user', 'POST', { username });
    currentUser = result;
    setUserId(result.id);
    setUsername(result.username);
    document.getElementById('username-display').textContent = result.username;
    document.getElementById('login-btn').textContent = '退出';
    hideModal('login-modal');
    loadChallenges();
    loadMyChallenges();
}

function logout() {
    localStorage.removeItem('user_id');
    localStorage.removeItem('username');
    currentUser = null;
    document.getElementById('username-display').textContent = '未登录';
    document.getElementById('login-btn').textContent = '登录';
}

async function loadChallenges() {
    const challenges = await apiRequest('/challenges');
    const container = document.getElementById('challenges-list');
    
    if (challenges.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">🎯</div>
                <div class="empty-state-text">还没有挑战，点击右上角创建第一个吧！</div>
            </div>
        `;
        return;
    }
    
    container.innerHTML = challenges.map(c => createChallengeCard(c)).join('');
    
    container.querySelectorAll('.challenge-card').forEach(card => {
        card.addEventListener('click', () => {
            const cid = card.dataset.id;
            showChallengeDetail(cid);
        });
    });
}

function createChallengeCard(challenge) {
    const typeLabel = { 'public': '公开', 'invite': '邀请', 'private': '私密' }[challenge.participation_type];
    const progress = challenge.participant_count ? Math.floor(Math.random() * 100) : 0;
    const coverEmoji = getCoverEmoji(challenge.title);
    
    return `
        <div class="challenge-card" data-id="${challenge.id}">
            <div class="challenge-cover">
                ${challenge.cover ? `<img src="${challenge.cover}" alt="">` : coverEmoji}
                <span class="challenge-type">${typeLabel}</span>
            </div>
            <div class="challenge-info">
                <div class="challenge-title">${escapeHtml(challenge.title)}</div>
                <div class="challenge-desc">${escapeHtml(challenge.description || '')}</div>
                <div class="challenge-meta">
                    <span>📅 ${challenge.duration_days}天</span>
                    <span>👥 ${challenge.participant_count}人参与</span>
                </div>
                ${progress > 0 ? `<div class="progress-bar"><div class="progress-fill" style="width: ${progress}%"></div></div>` : ''}
            </div>
        </div>
    `;
}

function getCoverEmoji(title) {
    const emojis = ['🏃', '📚', '💪', '🧘', '✍️', '🎨', '🎵', '💻', '🌱', '❤️'];
    const index = title.length % emojis.length;
    return emojis[index];
}

async function loadMyChallenges() {
    if (!currentUser) {
        document.getElementById('my-challenges-list').innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">🔐</div>
                <div class="empty-state-text">请先登录查看我的挑战</div>
            </div>
        `;
        return;
    }
    
    const user = await apiRequest('/user/' + currentUser.id);
    const container = document.getElementById('my-challenges-list');
    
    if (!user.challenges || user.challenges.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">🎯</div>
                <div class="empty-state-text">还没有参与任何挑战，去广场看看吧！</div>
            </div>
        `;
        return;
    }
    
    container.innerHTML = user.challenges.map(uc => {
        const statusBadge = uc.status === 'completed' ? '<span class="participant-status status-completed">已完成</span>' :
                           uc.status === 'failed' ? '<span class="participant-status status-failed">已失败</span>' : '';
        return `
            <div class="challenge-card" data-id="${uc.challenge_id}">
                <div class="challenge-cover">
                    ${uc.cover ? `<img src="${uc.cover}" alt="">` : getCoverEmoji(uc.title)}
                </div>
                <div class="challenge-info">
                    <div class="challenge-title">${escapeHtml(uc.title)} ${statusBadge}</div>
                    <div class="challenge-meta">
                        <span>🔥 连击 ${uc.streak} 天</span>
                        <span>✅ 累计 ${uc.total_days} 天</span>
                    </div>
                    <div class="progress-bar">
                        <div class="progress-fill" style="width: ${uc.progress}%"></div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
    
    container.querySelectorAll('.challenge-card').forEach(card => {
        card.addEventListener('click', () => {
            const cid = card.dataset.id;
            showChallengeDetail(cid);
        });
    });
}

async function showChallengeDetail(cid) {
    currentChallengeId = cid;
    const challenge = await apiRequest('/challenge/' + cid);
    
    const isJoined = currentUser && challenge.participants.some(p => p.user_id === currentUser.id);
    const myData = isJoined ? challenge.participants.find(p => p.user_id === currentUser.id) : null;
    const hasCheckedInToday = myData && myData.last_checkin === getTodayStr();
    
    let actionsHtml = '';
    if (!currentUser) {
        actionsHtml = '<button class="btn btn-primary" onclick="showModal(\'login-modal\')">登录后参与</button>';
    } else if (!isJoined) {
        actionsHtml = `<button class="btn btn-primary" onclick="joinChallenge('${cid}')">立即参与</button>`;
    } else if (myData.status === 'completed') {
        actionsHtml = `<button class="btn btn-primary" onclick="showMedal('${challenge.title}', ${challenge.duration_days})">查看勋章</button>`;
    } else if (myData.status === 'failed') {
        actionsHtml = '<button class="btn" disabled>挑战已失败</button>';
    } else if (hasCheckedInToday) {
        actionsHtml = '<button class="btn" disabled>今日已打卡 ✅</button>';
    } else {
        actionsHtml = `<button class="btn btn-primary" onclick="openCheckinModal('${cid}')">今日打卡</button>`;
    }
    
    const typeLabel = { 'public': '公开', 'invite': '邀请', 'private': '私密' }[challenge.participation_type];
    
    let participantsHtml = challenge.participants.map(p => {
        const statusBadge = p.status === 'completed' ? '<span class="participant-status status-completed">已完成</span>' :
                           p.status === 'failed' ? '<span class="participant-status status-failed">已失败</span>' : '';
        return `
            <div class="participant-item">
                <div class="participant-avatar">${p.username.charAt(0).toUpperCase()}</div>
                <span>${escapeHtml(p.username)}</span>
                <span class="participant-streak">🔥 ${p.streak}</span>
                ${statusBadge}
            </div>
        `;
    }).join('');
    
    document.getElementById('challenge-detail').innerHTML = `
        <button class="btn back-btn" onclick="showView('challenges')">← 返回列表</button>
        <div class="challenge-detail">
            <div class="detail-header">
                <div class="detail-cover">
                    ${challenge.cover ? `<img src="${challenge.cover}" alt="">` : getCoverEmoji(challenge.title)}
                </div>
                <div class="detail-info">
                    <h1>${escapeHtml(challenge.title)} <span class="challenge-type">${typeLabel}</span></h1>
                    <p class="detail-desc">${escapeHtml(challenge.description || '')}</p>
                    <p class="detail-desc"><strong>每日要求：</strong>${escapeHtml(challenge.daily_requirement || '无')}</p>
                    <div class="detail-stats">
                        <div class="stat-item">
                            <div class="stat-value">${challenge.duration_days}</div>
                            <div class="stat-label">总天数</div>
                        </div>
                        <div class="stat-item">
                            <div class="stat-value">${challenge.participants.length}</div>
                            <div class="stat-label">参与人数</div>
                        </div>
                        ${myData ? `
                        <div class="stat-item">
                            <div class="stat-value">${myData.streak}</div>
                            <div class="stat-label">我的连击</div>
                        </div>
                        <div class="stat-item">
                            <div class="stat-value">${myData.progress}%</div>
                            <div class="stat-label">我的进度</div>
                        </div>
                        ` : ''}
                    </div>
                    <div class="detail-actions">${actionsHtml}</div>
                </div>
            </div>
            
            <div class="section">
                <h3>👥 参与者</h3>
                <div class="participants-list">${participantsHtml || '<span style="color:#999">还没有人参与</span>'}</div>
            </div>
            
            ${myData ? `
            <div class="section">
                <h3>📊 我的打卡热力图</h3>
                <div id="heatmap-container"></div>
            </div>
            ` : ''}
            
            <div class="section">
                <h3>💬 打卡墙</h3>
                <div id="checkins-wall" class="checkin-wall"></div>
            </div>
        </div>
    `;
    
    showView('challenge-detail');
    
    if (myData) {
        loadHeatmap(currentUser.id, cid);
    }
    loadCheckins(cid);
}

async function loadHeatmap(uid, cid) {
    const heatmapData = await apiRequest('/heatmap/' + uid + '/' + cid);
    const container = document.getElementById('heatmap-container');
    container.innerHTML = generateHeatmap(heatmapData);
}

function generateHeatmap(checkinDates) {
    const today = new Date();
    const months = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];
    const weekDays = ['日', '一', '二', '三', '四', '五', '六'];
    
    const startDate = new Date(today);
    startDate.setDate(today.getDate() - 364);
    
    const startDayOfWeek = startDate.getDay();
    
    const days = [];
    for (let i = 0; i < startDayOfWeek; i++) {
        days.push(null);
    }
    for (let i = 364; i >= 0; i--) {
        const date = new Date(today);
        date.setDate(date.getDate() - i);
        const dateStr = formatDate(date);
        days.push({
            date: dateStr,
            mood: checkinDates[dateStr] || 0,
            weekday: date.getDay()
        });
    }
    
    const totalWeeks = Math.ceil(days.length / 7);
    
    let html = '<div class="heatmap-container"><div class="heatmap">';
    
    html += '<div></div>';
    let currentMonth = -1;
    for (let wk = 0; wk < totalWeeks; wk++) {
        const firstDayIdx = wk * 7;
        let firstValidDay = null;
        for (let i = 0; i < 7; i++) {
            if (days[firstDayIdx + i]) {
                firstValidDay = days[firstDayIdx + i];
                break;
            }
        }
        if (firstValidDay) {
            const month = new Date(firstValidDay.date).getMonth();
            if (month !== currentMonth) {
                html += `<div style="grid-column: ${wk + 2}; font-size: 9px; color: #999;">${months[month]}</div>`;
                currentMonth = month;
            }
        }
    }
    
    for (let wd = 0; wd < 7; wd++) {
        html += `<div class="heatmap-day-label">${weekDays[wd]}</div>`;
        for (let wk = 0; wk < totalWeeks; wk++) {
            const idx = wk * 7 + wd;
            const day = days[idx];
            if (day) {
                const level = day.mood > 0 ? Math.min(4, Math.ceil(day.mood / 1.25)) : 0;
                html += `<div class="heatmap-cell ${level > 0 ? 'level-' + level : ''}" title="${day.date}${day.mood ? ' - 心情: ' + day.mood : ''}"></div>`;
            } else {
                html += '<div></div>';
            }
        }
    }
    
    html += '</div>';
    html += '<div class="heatmap-legend">少 <span class="heatmap-cell"></span><span class="heatmap-cell level-1"></span><span class="heatmap-cell level-2"></span><span class="heatmap-cell level-3"></span><span class="heatmap-cell level-4"></span> 多</div>';
    html += '</div>';
    
    return html;
}

function formatDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
}

function getTodayStr() {
    return formatDate(new Date());
}

async function loadCheckins(cid) {
    const checkins = await apiRequest('/checkins/' + cid);
    const container = document.getElementById('checkins-wall');
    
    if (checkins.length === 0) {
        container.innerHTML = `
            <div style="grid-column: 1/-1; text-align: center; padding: 40px; color: #999;">
                还没有打卡记录，成为第一个打卡的人吧！
            </div>
        `;
        return;
    }
    
    const moodEmojis = ['', '😢', '😕', '😐', '😊', '😄'];
    
    container.innerHTML = checkins.map(ci => {
        const isLiked = currentUser && ci.likes && ci.likes.some(l => l.user_id === currentUser.id);
        return `
            <div class="checkin-card" data-id="${ci.id}">
                <div class="checkin-header">
                    <div class="checkin-avatar">${ci.username.charAt(0).toUpperCase()}</div>
                    <div class="checkin-user">
                        <div class="checkin-username">${escapeHtml(ci.username)}</div>
                        <div class="checkin-date">${ci.date}</div>
                    </div>
                    <div class="checkin-mood">${moodEmojis[ci.mood] || '😐'}</div>
                </div>
                ${ci.content ? `<div class="checkin-content">${parseMentions(escapeHtml(ci.content))}</div>` : ''}
                ${ci.image_url ? `<img src="${ci.image_url}" class="checkin-image" alt="" onerror="this.style.display='none'">` : ''}
                <div class="checkin-actions">
                    <button class="action-btn like-btn ${isLiked ? 'liked' : ''}" onclick="toggleLike('${ci.id}')">
                        ❤️ <span class="like-count">${ci.likes_count || 0}</span>
                    </button>
                    <button class="action-btn comment-toggle-btn" onclick="toggleComments('${ci.id}')">
                        💬 <span class="comment-count">${(ci.comments || []).length}</span>
                    </button>
                </div>
                <div class="comments-section" id="comments-${ci.id}" style="display:none;">
                    ${(ci.comments || []).map(co => `
                        <div class="comment-item">
                            <span class="comment-username">${escapeHtml(co.username)}</span>
                            ${parseMentions(escapeHtml(co.content))}
                        </div>
                    `).join('')}
                    ${currentUser ? `
                    <div class="comment-input">
                        <input type="text" placeholder="评论..." class="comment-input-field" data-checkin-id="${ci.id}">
                        <button onclick="submitComment('${ci.id}')">发送</button>
                    </div>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
    
    if (currentUser) {
        document.querySelectorAll('.comment-input-field').forEach(input => {
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    const cid = input.dataset.checkinId;
                    submitComment(cid);
                }
            });
        });
    }
}

function parseMentions(text) {
    return text.replace(/@(\S+)/g, '<span style="color:#667eea; font-weight:600;">@$1</span>');
}

function toggleComments(ciId) {
    const section = document.getElementById('comments-' + ciId);
    section.style.display = section.style.display === 'none' ? 'block' : 'none';
}

async function submitComment(ciId) {
    if (!currentUser) return showModal('login-modal');
    
    const input = document.querySelector(`.comment-input-field[data-checkin-id="${ciId}"]`);
    const content = input.value.trim();
    if (!content) return;
    
    const mentionRegex = /@(\S+)/g;
    const mentions = [];
    let match;
    while ((match = mentionRegex.exec(content)) !== null) {
        mentions.push(match[1]);
    }
    
    await apiRequest('/comment', 'POST', {
        checkin_id: ciId,
        user_id: currentUser.id,
        content: content,
        mentions: mentions
    });
    
    input.value = '';
    loadCheckins(currentChallengeId);
}

async function toggleLike(ciId) {
    if (!currentUser) return showModal('login-modal');
    
    const result = await apiRequest('/like', 'POST', {
        checkin_id: ciId,
        user_id: currentUser.id
    });
    
    const card = document.querySelector(`.checkin-card[data-id="${ciId}"]`);
    const likeBtn = card.querySelector('.like-btn');
    const likeCount = card.querySelector('.like-count');
    
    if (result.action === 'like') {
        likeBtn.classList.add('liked');
        likeCount.textContent = parseInt(likeCount.textContent) + 1;
    } else {
        likeBtn.classList.remove('liked');
        likeCount.textContent = parseInt(likeCount.textContent) - 1;
    }
}

async function joinChallenge(cid) {
    if (!currentUser) return showModal('login-modal');
    
    await apiRequest('/join', 'POST', {
        challenge_id: cid,
        user_id: currentUser.id
    });
    
    alert('加入成功！');
    showChallengeDetail(cid);
    loadMyChallenges();
}

function openCheckinModal(cid) {
    currentChallengeId = cid;
    document.getElementById('checkin-content').value = '';
    document.getElementById('checkin-image').value = '';
    document.getElementById('checkin-mood').value = '3';
    document.querySelectorAll('.mood-star').forEach(s => s.classList.remove('active'));
    document.querySelector('.mood-star[data-mood="3"]').classList.add('active');
    showModal('checkin-modal');
}

async function submitCheckin() {
    const content = document.getElementById('checkin-content').value.trim();
    const imageUrl = document.getElementById('checkin-image').value.trim();
    const mood = parseInt(document.getElementById('checkin-mood').value);
    
    const result = await apiRequest('/checkin', 'POST', {
        challenge_id: currentChallengeId,
        user_id: currentUser.id,
        content: content,
        image_url: imageUrl,
        mood: mood
    });
    
    if (result.error) {
        alert(result.error);
        return;
    }
    
    hideModal('checkin-modal');
    
    const challenge = await apiRequest('/challenge/' + currentChallengeId);
    const myData = challenge.participants.find(p => p.user_id === currentUser.id);
    if (myData && myData.status === 'completed') {
        showMedal(challenge.title, challenge.duration_days);
    } else {
        alert('打卡成功！🔥');
    }
    
    showChallengeDetail(currentChallengeId);
    loadMyChallenges();
}

function showMedal(title, days) {
    const svg = generateMedalSVG(title, days);
    document.getElementById('medal-svg').innerHTML = svg;
    document.getElementById('medal-text').innerHTML = `恭喜你完成了「${escapeHtml(title)}」挑战！<br>累计打卡 ${days} 天，你真棒！🎉`;
    showModal('medal-modal');
}

function generateMedalSVG(title, days) {
    const colors = [
        ['#FFD700', '#FFA500'],
        ['#C0C0C0', '#A9A9A9'],
        ['#CD7F32', '#8B4513']
    ];
    const colorSet = colors[Math.min(2, Math.floor(days / 30))];
    
    return `
        <svg width="200" height="240" viewBox="0 0 200 240">
            <defs>
                <linearGradient id="medalGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" style="stop-color:${colorSet[0]}"/>
                    <stop offset="100%" style="stop-color:${colorSet[1]}"/>
                </linearGradient>
                <filter id="glow">
                    <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
                    <feMerge>
                        <feMergeNode in="coloredBlur"/>
                        <feMergeNode in="SourceGraphic"/>
                    </feMerge>
                </filter>
            </defs>
            
            <path d="M70 0 L60 30 L80 40 L60 50 L70 80 L100 60 L130 80 L140 50 L120 40 L140 30 L130 0 L100 20 Z" 
                  fill="#FFD700" filter="url(#glow)"/>
            <circle cx="100" cy="120" r="70" fill="url(#medalGrad)" stroke="#FFF" stroke-width="4"/>
            <circle cx="100" cy="120" r="55" fill="none" stroke="#FFF" stroke-width="2" stroke-dasharray="5,5"/>
            
            <text x="100" y="105" text-anchor="middle" fill="#FFF" font-size="16" font-weight="bold">挑战完成</text>
            <text x="100" y="130" text-anchor="middle" fill="#FFF" font-size="28" font-weight="bold">${days}</text>
            <text x="100" y="150" text-anchor="middle" fill="#FFF" font-size="12">天</text>
            
            <path d="M50 185 Q100 220 150 185 L150 230 Q100 200 50 230 Z" fill="${colorSet[0]}"/>
            <text x="100" y="212" text-anchor="middle" fill="#FFF" font-size="10" font-weight="bold">${new Date().getFullYear()}</text>
        </svg>
    `;
}

function shareMedal() {
    const text = document.getElementById('medal-text').textContent;
    if (navigator.share) {
        navigator.share({ title: '打卡挑战完成', text: text });
    } else {
        navigator.clipboard.writeText(text).then(() => {
            alert('成就已复制到剪贴板！');
        });
    }
}

async function createChallenge() {
    if (!currentUser) return showModal('login-modal');
    
    const title = document.getElementById('challenge-title').value.trim();
    const desc = document.getElementById('challenge-desc').value.trim();
    const days = parseInt(document.getElementById('challenge-days').value);
    const requirement = document.getElementById('challenge-requirement').value.trim();
    const type = document.getElementById('challenge-type').value;
    const cover = document.getElementById('challenge-cover').value.trim();
    
    if (!title || !days) {
        alert('请填写标题和天数');
        return;
    }
    
    const result = await apiRequest('/challenge', 'POST', {
        title: title,
        description: desc,
        duration_days: days,
        daily_requirement: requirement,
        participation_type: type,
        cover: cover,
        creator_id: currentUser.id
    });
    
    hideModal('create-challenge-modal');
    await joinChallenge(result.id);
    loadChallenges();
}

async function loadRankings() {
    const rankings = await apiRequest('/rankings?sort_by=' + currentSortBy);
    const container = document.getElementById('rankings-list');
    
    if (rankings.length === 0) {
        container.innerHTML = `
            <div style="text-align: center; padding: 40px; color: #999;">
                还没有排行数据
            </div>
        `;
        return;
    }
    
    container.innerHTML = rankings.map((r, i) => {
        const topClass = i < 3 ? 'top-' + (i + 1) : '';
        const rankIcon = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1);
        return `
            <div class="rank-item ${topClass}">
                <div class="rank-number">${rankIcon}</div>
                <div class="rank-avatar">${r.username.charAt(0).toUpperCase()}</div>
                <div class="rank-info">
                    <div class="rank-username">${escapeHtml(r.username)}</div>
                    <div class="rank-stats">
                        <span>🔥 连击 ${r.streak} 天</span>
                        <span>✅ 累计 ${r.total_days} 天</span>
                        <span>❤️ 获赞 ${r.total_likes}</span>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

document.addEventListener('DOMContentLoaded', () => {
    initUser();
    loadChallenges();
    
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const view = btn.dataset.view;
            showView(view);
            if (view === 'my') loadMyChallenges();
            if (view === 'rankings') loadRankings();
        });
    });
    
    document.getElementById('login-btn').addEventListener('click', () => {
        if (currentUser) {
            logout();
        } else {
            showModal('login-modal');
        }
    });
    
    document.getElementById('login-submit').addEventListener('click', login);
    
    document.getElementById('create-challenge-btn').addEventListener('click', () => {
        if (!currentUser) return showModal('login-modal');
        showModal('create-challenge-modal');
    });
    
    document.getElementById('create-submit').addEventListener('click', createChallenge);
    
    document.getElementById('checkin-submit').addEventListener('click', submitCheckin);
    
    document.getElementById('share-medal').addEventListener('click', shareMedal);
    
    document.querySelectorAll('.modal-close').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const modal = e.target.closest('.modal');
            modal.classList.remove('active');
        });
    });
    
    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) modal.classList.remove('active');
        });
    });
    
    document.querySelectorAll('.mood-star').forEach(star => {
        star.addEventListener('click', () => {
            const mood = star.dataset.mood;
            document.getElementById('checkin-mood').value = mood;
            document.querySelectorAll('.mood-star').forEach(s => s.classList.remove('active'));
            star.classList.add('active');
        });
    });
    
    document.querySelectorAll('.rank-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.rank-tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            currentSortBy = tab.dataset.sort;
            loadRankings();
        });
    });
});
