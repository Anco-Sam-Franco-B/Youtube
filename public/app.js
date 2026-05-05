const API_URL = '/api';
let currentUser = null;
let currentVideoId = null;
let currentVideoData = null;
let currentChannelId = null;
let authMode = 'login';
let videos = [];
let viewUpdateInterval = null;

function getToken() {
    return localStorage.getItem('token');
}

function getAuthHeaders() {
    const token = getToken();
    return token ? { 'Authorization': `Bearer ${token}` } : {};
}

// Modal helpers
function showModal(modalId) {
    document.getElementById(modalId).classList.add('show');
    document.body.classList.add('modal-open');
}

function closeModalFunc(modalId) {
    document.getElementById(modalId).classList.remove('show');
    if (!document.querySelector('.modal.show')) {
        document.body.classList.remove('modal-open');
    }
}

// Theme
function toggleTheme() {
    document.body.classList.toggle('light-theme');
    const icon = document.getElementById('themeIcon');
    const sidebarIcon = document.getElementById('sidebarThemeIcon');
    if (document.body.classList.contains('light-theme')) {
        icon.classList.remove('fa-moon');
        icon.classList.add('fa-sun');
        sidebarIcon.classList.remove('fa-moon');
        sidebarIcon.classList.add('fa-sun');
        localStorage.setItem('theme', 'light');
    } else {
        icon.classList.remove('fa-sun');
        icon.classList.add('fa-moon');
        sidebarIcon.classList.remove('fa-sun');
        sidebarIcon.classList.add('fa-moon');
        localStorage.setItem('theme', 'dark');
    }
}

function loadTheme() {
    const theme = localStorage.getItem('theme');
    if (theme === 'light') {
        document.body.classList.add('light-theme');
        const icon = document.getElementById('themeIcon');
        const sidebarIcon = document.getElementById('sidebarThemeIcon');
        icon.classList.remove('fa-moon');
        icon.classList.add('fa-sun');
        sidebarIcon.classList.remove('fa-moon');
        sidebarIcon.classList.add('fa-sun');
    }
}

// Auth
async function handleAuth(e) {
    e.preventDefault();
    const username = document.getElementById('username').value;
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;

    const endpoint = authMode === 'login' ? '/auth/login' : '/auth/register';
    const body = authMode === 'login' ? { email, password } : { username, email, password };

    try {
        const res = await fetch(`${API_URL}${endpoint}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        
        const data = await res.json();
        if (!res.ok) { alert(data.error); return; }
        
        localStorage.setItem('token', data.token);
        currentUser = data.user;
        closeAuthModal();
        updateAuthUI();
        loadVideos();
    } catch (err) {
        alert('An error occurred');
    }
}

function showAuthModal(mode) {
    authMode = mode;
    document.getElementById('authModal').classList.add('show');
    document.body.classList.add('modal-open');
    document.getElementById('authTitle').textContent = mode === 'login' ? 'Sign In' : 'Sign Up';
    document.getElementById('authSubmitBtn').textContent = mode === 'login' ? 'Sign In' : 'Sign Up';
    document.getElementById('usernameGroup').style.display = mode === 'register' ? 'block' : 'none';
    document.getElementById('authSwitchText').textContent = mode === 'login' ? "Don't have an account?" : 'Already have an account?';
    document.getElementById('authSwitchLink').textContent = mode === 'login' ? 'Sign Up' : 'Sign In';
}

function closeAuthModal() {
    document.getElementById('authModal').classList.remove('show');
    document.getElementById('authForm').reset();
    document.body.classList.remove('modal-open');
}

function toggleAuthMode() {
    showAuthModal(authMode === 'login' ? 'register' : 'login');
}

function logout() {
    localStorage.removeItem('token');
    currentUser = null;
    updateAuthUI();
    goHome();
}

function updateAuthUI() {
    const authButtons = document.getElementById('authButtons');
    const userMenu = document.getElementById('userMenu');
    const uploadBtn = document.getElementById('uploadBtn');
    const goLiveBtn = document.getElementById('goLiveBtn');
    const notificationsBtn = document.getElementById('notificationsBtn');
    const myChannelLink = document.getElementById('myChannelLink');
    const commentForm = document.getElementById('commentForm');
    const loginToComment = document.getElementById('loginToComment');
    const listActionBtn = document.getElementById('listActionBtn');

    if (currentUser) {
        authButtons.style.display = 'none';
        userMenu.style.display = 'block';
        uploadBtn.style.display = 'block';
        goLiveBtn.style.display = 'block';
        notificationsBtn.style.display = 'block';
        myChannelLink.style.display = 'flex';
        commentForm.style.display = 'flex';
        loginToComment.style.display = 'none';
        listActionBtn.style.display = 'block';
        
        const avatar = currentUser.avatar || currentUser.username?.charAt(0) || 'U';
        document.getElementById('userAvatar').textContent = avatar;
        document.getElementById('dropdownAvatar').textContent = avatar;
        document.getElementById('dropdownUsername').textContent = currentUser.username || 'User';
        document.getElementById('dropdownEmail').textContent = currentUser.email || '';
        document.getElementById('commentFormAvatar').textContent = avatar;
    } else {
        authButtons.style.display = 'flex';
        userMenu.style.display = 'none';
        uploadBtn.style.display = 'none';
        goLiveBtn.style.display = 'none';
        notificationsBtn.style.display = 'none';
        myChannelLink.style.display = 'none';
        commentForm.style.display = 'none';
        loginToComment.style.display = 'block';
        listActionBtn.style.display = 'none';
    }
}

function toggleUserMenu() {
    document.getElementById('dropdownMenu').classList.toggle('show');
}

// Navigation
function hideAllPages() {
    document.getElementById('homePage').style.display = 'none';
    document.getElementById('trendingPage').style.display = 'none';
    document.getElementById('livePage').style.display = 'none';
    document.getElementById('explorePage').style.display = 'none';
    document.getElementById('channelPage').style.display = 'none';
    document.getElementById('listPage').style.display = 'none';
    document.getElementById('settingsPage').style.display = 'none';
    document.getElementById('watchPage').classList.remove('active');
    
    if (viewUpdateInterval) {
        clearInterval(viewUpdateInterval);
        viewUpdateInterval = null;
    }
    
    const player = document.getElementById('videoPlayer');
    if (player) { player.pause(); player.src = ''; }
}

function goHome() {
    hideAllPages();
    document.getElementById('homePage').style.display = 'block';
    loadVideos();
    updateActiveLink('home');
}

function showTrending() {
    hideAllPages();
    document.getElementById('trendingPage').style.display = 'block';
    loadTrending();
    updateActiveLink('trending');
}

function showLive() {
    hideAllPages();
    document.getElementById('livePage').style.display = 'block';
    loadLive();
    updateActiveLink('live');
}

function showExplore(category) {
    hideAllPages();
    document.getElementById('explorePage').style.display = 'block';
    document.getElementById('exploreTitle').innerHTML = `<i class="fas fa-compass"></i> ${category.charAt(0).toUpperCase() + category.slice(1)}`;
    loadExplore(category);
    updateActiveLink('explore');
}

function showSettings() {
    hideAllPages();
    document.getElementById('settingsPage').style.display = 'block';
}

function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('collapsed');
    document.getElementById('homePage').classList.toggle('expanded');
}

function updateActiveLink(page) {
    document.querySelectorAll('.sidebar-link').forEach(link => {
        link.classList.remove('active');
        if (link.dataset.page === page) link.classList.add('active');
    });
}

// Videos
async function loadVideos() {
    try {
        const res = await fetch(`${API_URL}/videos`);
        videos = await res.json();
        renderVideos(videos, 'videoGrid');
    } catch (err) {
        document.getElementById('videoGrid').innerHTML = '<div class="loading">Error loading videos</div>';
    }
}

async function loadTrending() {
    try {
        const res = await fetch(`${API_URL}/videos/trending`);
        const trending = await res.json();
        renderVideos(trending, 'trendingGrid');
    } catch (err) {
        document.getElementById('trendingGrid').innerHTML = '<div class="loading">Error loading trending</div>';
    }
}

async function loadLive() {
    try {
        const [videoRes, streamRes] = await Promise.all([
            fetch(`${API_URL}/videos/live`),
            fetch(`${API_URL}/live`)
        ]);
        
        const videoLive = await videoRes.json();
        const streamLive = await streamRes.json();
        
        const allLive = [
            ...videoLive.map(v => ({ ...v, isLive: true, source: 'video' })),
            ...streamLive.map(s => ({ 
                id: s.id, 
                title: s.title, 
                thumbnail: s.thumbnail, 
                channel: s.channel, 
                views: s.viewerCount,
                isLive: true,
                source: 'stream'
            }))
        ];
        
        renderVideos(allLive, 'liveGrid', true);
    } catch (err) {
        document.getElementById('liveGrid').innerHTML = '<div class="loading">No live streams</div>';
    }
}

async function loadExplore(category) {
    try {
        const res = await fetch(`${API_URL}/videos/explore?category=${category}`);
        const explore = await res.json();
        renderVideos(explore, 'exploreGrid');
    } catch (err) {
        document.getElementById('exploreGrid').innerHTML = '<div class="loading">Error loading</div>';
    }
}

function renderVideos(videoList, gridId, showLive = false) {
    const grid = document.getElementById(gridId);
    
    if (!videoList || videoList.length === 0) {
        grid.innerHTML = '<div class="loading">No videos found</div>';
        return;
    }
    
    grid.innerHTML = videoList.map(video => {
        const clickHandler = (video.source === 'stream' || video.isLive) && !video.videoUrl 
            ? `watchLiveStream(${video.id})` 
            : `playVideo(${video.id})`;
        
        // Use fallback for missing or invalid thumbnails
        const thumbnailSrc = video.thumbnail && !video.thumbnail.includes('default-thumbnail') 
            ? video.thumbnail 
            : `https://picsum.photos/seed/${video.id}/640/360`;
        
        return `
        <div class="video-card" onclick="${clickHandler}">
            <div class="thumbnail-container">
                <img src="${thumbnailSrc}" alt="${video.title}" class="thumbnail" onerror="this.src='https://picsum.photos/640/360'">
                ${showLive || video.isLive ? '<span class="live-badge">LIVE</span>' : (video.duration ? `<span class="duration">${video.duration}</span>` : '')}
            </div>
            <div class="video-info">
                <div class="channel-icon" onclick="event.stopPropagation(); showChannelPage(${video.channel.id})">${video.channel.avatar || video.channel.name?.charAt(0) || 'C'}</div>
                <div class="video-details">
                    <h3 class="video-title">${video.title}</h3>
                    <p class="channel-name" onclick="event.stopPropagation(); showChannelPage(${video.channel.id})">${video.channel.name}</p>
                    <p class="video-meta">${formatViews(video.views)} views${video.uploadedAgo ? ' • ' + video.uploadedAgo : ''}</p>
                </div>
            </div>
        </div>
    `}).join('');
}

function formatViews(views) {
    if (!views) return '0';
    if (views >= 1000000) return (views / 1000000).toFixed(1) + 'M';
    if (views >= 1000) return (views / 1000).toFixed(1) + 'K';
    return views;
}

// Play Video
async function playVideo(id) {
    currentVideoId = id;
    
    try {
        const res = await fetch(`${API_URL}/videos/${id}`);
        const video = await res.json();
        
        currentVideoData = video;
        hideAllPages();
        document.getElementById('watchPage').classList.add('active');
        
        document.getElementById('watchTitle').textContent = video.title;
        document.getElementById('watchViews').textContent = formatViews(video.views);
        document.getElementById('watchDate').textContent = video.uploadedAgo;
        document.getElementById('likeCount').textContent = formatViews(video.likes);
        document.getElementById('dislikeCount').textContent = formatViews(video.dislikes);
        document.getElementById('realTimeLikes').textContent = formatViews(video.likes);
        document.getElementById('watchChannelName').textContent = video.channel.name;
        document.getElementById('watchChannelIcon').textContent = video.channel.avatar || video.channel.name?.charAt(0);
        document.getElementById('channelSubscribers').textContent = formatViews(video.channel.subscribers || 0) + ' subscribers';
        document.getElementById('videoDescription').textContent = video.description || 'No description';
        
        currentChannelId = video.channel.id;
        
        const player = document.getElementById('videoPlayer');
        // Use direct URL if it's external, otherwise use streaming API
        if (video.videoUrl && (video.videoUrl.startsWith('http') || video.videoUrl.startsWith('https'))) {
            player.src = video.videoUrl;
        } else if (video.videoUrl?.startsWith('/uploads/')) {
            player.src = `/api/stream/${video.id}`;
        } else {
            player.src = video.videoUrl || '';
        }
        
        loadRelatedVideos(id);
        loadComments(id);
        await checkSubscription(video.channel.id);
        await checkLikeStatus(id);
        addToHistory(id);
        startViewTracker(video.views);
        
    } catch (err) {
        console.error(err);
        alert('Error loading video');
    }
}

function startViewTracker(baseViews) {
    document.getElementById('realTimeViews').textContent = Math.floor(Math.random() * 50) + 1;
    viewUpdateInterval = setInterval(() => {
        document.getElementById('realTimeViews').textContent = Math.floor(Math.random() * 100) + 1;
    }, 3000);
}

async function addToHistory(videoId) {
    if (!currentUser) return;
    try {
        await fetch(`${API_URL}/history/${videoId}`, { method: 'POST', headers: getAuthHeaders() });
    } catch (err) { console.error(err); }
}

async function loadRelatedVideos(id) {
    try {
        const res = await fetch(`${API_URL}/videos`);
        const allVideos = await res.json();
        const related = allVideos.filter(v => v.id !== id).slice(0, 10);
        
        const getThumb = (v) => v.thumbnail && !v.thumbnail.includes('default-thumbnail') 
            ? v.thumbnail 
            : `https://picsum.photos/seed/${v.id}/168/94`;
        
        document.getElementById('relatedVideos').innerHTML = related.map(v => `
            <div class="related-video" onclick="playVideo(${v.id})">
                <div class="related-thumbnail">
                    <img src="${getThumb(v)}" alt="${v.title}" onerror="this.src='https://picsum.photos/168/94'">
                    ${v.duration ? `<span class="duration">${v.duration}</span>` : ''}
                </div>
                <div class="related-info">
                    <h4>${v.title}</h4>
                    <p>${v.channel.name}</p>
                    <p>${formatViews(v.views)} views</p>
                </div>
            </div>
        `).join('');
    } catch (err) { console.error(err); }
}

async function loadComments(id) {
    try {
        const res = await fetch(`${API_URL}/videos/${id}/comments`);
        const comments = await res.json();
        
        document.getElementById('commentsCount').textContent = comments.length;
        
        document.getElementById('commentsList').innerHTML = comments.map(c => `
            <div class="comment">
                <div class="channel-icon">${c.user.avatar || c.user.username?.charAt(0)}</div>
                <div class="comment-content">
                    <h4>${c.user.username} <span style="color: var(--text-secondary); font-weight: normal;">${c.date}</span></h4>
                    <p>${c.content}</p>
                    <div class="comment-actions">
                        <button><i class="fas fa-thumbs-up"></i></button>
                        <button><i class="fas fa-thumbs-down"></i></button>
                        <button>Reply</button>
                    </div>
                    ${c.replies?.length ? `<div class="comment-replies">${c.replies.map(r => `<div class="comment"><div class="channel-icon" style="width:24px;height:24px;font-size:10px">${r.user.avatar||r.user.username?.charAt(0)}</div><div class="comment-content"><h4>${r.user.username} <span style="color:var(--text-secondary)">${r.date}</span></h4><p>${r.content}</p></div></div>`).join('')}</div>` : ''}
                </div>
            </div>
        `).join('');
    } catch (err) { console.error(err); }
}

async function postComment() {
    if (!currentUser) { showAuthModal('login'); return; }
    const content = document.getElementById('commentInput').value.trim();
    if (!content) return;
    
    try {
        const res = await fetch(`${API_URL}/videos/${currentVideoId}/comments`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({ content })
        });
        if (res.ok) {
            document.getElementById('commentInput').value = '';
            loadComments(currentVideoId);
        }
    } catch (err) { alert('Error posting comment'); }
}

// Like/Dislike
async function checkLikeStatus(videoId) {
    const likeBtn = document.getElementById('likeBtn');
    const dislikeBtn = document.getElementById('dislikeBtn');
    likeBtn.classList.remove('liked');
    dislikeBtn.classList.remove('liked');
    likeBtn.querySelector('i').className = 'far fa-thumbs-up';
    dislikeBtn.querySelector('i').className = 'far fa-thumbs-down';
    
    if (!currentUser) return;
    try {
        const res = await fetch(`${API_URL}/videos/${videoId}/like-status`, { headers: getAuthHeaders() });
        const data = await res.json();
        if (data.liked) { likeBtn.classList.add('liked'); likeBtn.querySelector('i').className = 'fas fa-thumbs-up'; }
        if (data.disliked) { dislikeBtn.classList.add('liked'); dislikeBtn.querySelector('i').className = 'fas fa-thumbs-down'; }
    } catch (err) { console.error(err); }
}

async function toggleLike() {
    if (!currentUser) { showAuthModal('login'); return; }
    try {
        const res = await fetch(`${API_URL}/videos/${currentVideoId}/like`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({ type: 'like' })
        });
        const data = await res.json();
        const btn = document.getElementById('likeBtn');
        if (data.liked) { btn.classList.add('liked'); btn.querySelector('i').className = 'fas fa-thumbs-up'; }
        else { btn.classList.remove('liked'); btn.querySelector('i').className = 'far fa-thumbs-up'; }
        document.getElementById('likeCount').textContent = formatViews(data.likes);
        document.getElementById('realTimeLikes').textContent = formatViews(data.likes);
    } catch (err) { console.error(err); }
}

async function toggleDislike() {
    if (!currentUser) { showAuthModal('login'); return; }
    try {
        const res = await fetch(`${API_URL}/videos/${currentVideoId}/like`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({ type: 'dislike' })
        });
        const data = await res.json();
        const btn = document.getElementById('dislikeBtn');
        if (data.disliked) { btn.classList.add('liked'); btn.querySelector('i').className = 'fas fa-thumbs-down'; }
        else { btn.classList.remove('liked'); btn.querySelector('i').className = 'far fa-thumbs-down'; }
        document.getElementById('dislikeCount').textContent = formatViews(data.dislikes);
    } catch (err) { console.error(err); }
}

// Subscribe
async function checkSubscription(channelId) {
    currentChannelId = channelId;
    const btn = document.getElementById('subscribeBtn');
    if (!currentUser || currentUser.id === channelId) {
        btn.style.display = currentUser && currentUser.id === channelId ? 'none' : 'block';
        btn.textContent = 'Subscribe';
        btn.classList.remove('subscribed');
        return;
    }
    try {
        const res = await fetch(`${API_URL}/subscribe/check/${channelId}`, { headers: getAuthHeaders() });
        const data = await res.json();
        btn.classList.toggle('subscribed', data.subscribed);
        btn.textContent = data.subscribed ? 'Subscribed' : 'Subscribe';
    } catch (err) { console.error(err); }
}

async function toggleSubscribe() {
    if (!currentUser) { showAuthModal('login'); return; }
    const btn = document.getElementById('subscribeBtn');
    const isSubscribed = btn.classList.contains('subscribed');
    try {
        const res = await fetch(`${API_URL}/subscribe/${currentChannelId}`, {
            method: isSubscribed ? 'DELETE' : 'POST',
            headers: getAuthHeaders()
        });
        const data = await res.json();
        btn.classList.toggle('subscribed', data.subscribed);
        btn.textContent = data.subscribed ? 'Subscribed' : 'Subscribe';
        document.getElementById('channelSubscribers').textContent = formatViews(data.subscriberCount) + ' subscribers';
    } catch (err) { console.error(err); }
}

async function toggleChannelSubscribe() {
    await toggleSubscribe();
    const btn = document.getElementById('channelSubscribeBtn');
    if (btn) {
        const isSubscribed = btn.classList.contains('subscribed');
        btn.classList.toggle('subscribed', !isSubscribed);
        btn.textContent = isSubscribed ? 'Subscribe' : 'Subscribed';
    }
}

// Channel
async function showChannelPage(channelId) {
    currentChannelId = channelId;
    hideAllPages();
    document.getElementById('channelPage').style.display = 'block';
    
    try {
        const res = await fetch(`${API_URL}/channels/${channelId}`);
        const channel = await res.json();
        
        document.getElementById('channelAvatar').textContent = channel.avatar || channel.username?.charAt(0);
        document.getElementById('channelName').textContent = channel.username;
        document.getElementById('channelMeta').textContent = `@${channel.username} • ${formatViews(channel.subscriberCount)} subscribers • ${channel.videoCount} videos`;
        document.getElementById('channelDescription').textContent = channel.channel_description || 'No description yet';
        
        if (currentUser && currentUser.id === channelId) {
            document.getElementById('channelSubscribeBtn').style.display = 'none';
        } else {
            document.getElementById('channelSubscribeBtn').style.display = 'block';
            await checkChannelSubscription(channelId);
        }
        
        loadChannelVideos(channelId);
    } catch (err) {
        console.error(err);
    }
}

async function loadChannelVideos(channelId) {
    try {
        const res = await fetch(`${API_URL}/channels/${channelId}/videos`);
        const videos = await res.json();
        
        const getThumb = (v) => v.thumbnail && !v.thumbnail.includes('default-thumbnail') 
            ? v.thumbnail 
            : `https://picsum.photos/seed/${v.id}/640/360`;
        
        document.getElementById('channelVideos').innerHTML = videos.map(v => `
            <div class="video-card" onclick="playVideo(${v.id})">
                <div class="thumbnail-container">
                    <img src="${getThumb(v)}" alt="${v.title}" class="thumbnail" onerror="this.src='https://picsum.photos/640/360'">
                    <span class="duration">${v.duration}</span>
                </div>
                <div class="video-info">
                    <div class="video-details">
                        <h3 class="video-title">${v.title}</h3>
                        <p class="video-meta">${formatViews(v.views)} views • ${v.date}</p>
                    </div>
                </div>
            </div>
        `).join('') || '<div class="loading">No videos yet</div>';
    } catch (err) { console.error(err); }
}

async function checkChannelSubscription(channelId) {
    const btn = document.getElementById('channelSubscribeBtn');
    if (!currentUser) { btn.textContent = 'Subscribe'; btn.classList.remove('subscribed'); return; }
    try {
        const res = await fetch(`${API_URL}/subscribe/check/${channelId}`, { headers: getAuthHeaders() });
        const data = await res.json();
        btn.classList.toggle('subscribed', data.subscribed);
        btn.textContent = data.subscribed ? 'Subscribed' : 'Subscribe';
    } catch (err) { console.error(err); }
}

function showChannelTab(tab) {
    document.querySelectorAll('.channel-tab').forEach(t => t.classList.remove('active'));
    event.target.classList.add('active');
}

function viewChannel() {
    if (currentChannelId) showChannelPage(currentChannelId);
}

// List Pages
async function showMyVideos() {
    hideAllPages();
    document.getElementById('listPage').style.display = 'block';
    document.getElementById('listPageTitle').textContent = 'My Videos';
    
    if (!currentUser) {
        document.getElementById('listGrid').innerHTML = '<div class="loading">Please sign in</div>';
        return;
    }
    try {
        const res = await fetch(`${API_URL}/my-videos`, { headers: getAuthHeaders() });
        const myVideos = await res.json();
        document.getElementById('listGrid').innerHTML = myVideos.map(v => createVideoCard(v)).join('') || '<div class="loading">No videos yet</div>';
    } catch (err) { document.getElementById('listGrid').innerHTML = '<div class="loading">Error</div>'; }
}

async function showHistory() {
    if (!currentUser) { showAuthModal('login'); return; }
    hideAllPages();
    document.getElementById('listPage').style.display = 'block';
    document.getElementById('listPageTitle').textContent = 'Watch History';
    
    try {
        const res = await fetch(`${API_URL}/history`, { headers: getAuthHeaders() });
        const history = await res.json();
        document.getElementById('listGrid').innerHTML = history.map(v => createVideoCard(v)).join('') || '<div class="loading">No history</div>';
    } catch (err) { document.getElementById('listGrid').innerHTML = '<div class="loading">Error</div>'; }
}

async function showLikedVideos() {
    if (!currentUser) { showAuthModal('login'); return; }
    hideAllPages();
    document.getElementById('listPage').style.display = 'block';
    document.getElementById('listPageTitle').textContent = 'Liked Videos';
    
    try {
        const res = await fetch(`${API_URL}/liked-videos`, { headers: getAuthHeaders() });
        const videos = await res.json();
        document.getElementById('listGrid').innerHTML = videos.map(v => createVideoCard(v)).join('') || '<div class="loading">No liked videos</div>';
    } catch (err) { document.getElementById('listGrid').innerHTML = '<div class="loading">Error</div>'; }
}

async function showPlaylists() {
    if (!currentUser) { showAuthModal('login'); return; }
    hideAllPages();
    document.getElementById('listPage').style.display = 'block';
    document.getElementById('listPageTitle').textContent = 'Playlists';
    
    try {
        const res = await fetch(`${API_URL}/playlists`, { headers: getAuthHeaders() });
        const playlists = await res.json();
        
        document.getElementById('listGrid').innerHTML = playlists.map(p => `
            <div class="video-card">
                <div class="thumbnail-container" style="background: var(--bg-hover);">
                    <i class="fas fa-play" style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font-size:32px;"></i>
                </div>
                <div class="video-info">
                    <div class="video-details">
                        <h3 class="video-title">${p.name}</h3>
                        <p class="video-meta">${p.video_count || 0} videos</p>
                    </div>
                </div>
            </div>
        `).join('') || '<div class="loading">No playlists yet</div>';
    } catch (err) { document.getElementById('listGrid').innerHTML = '<div class="loading">Error</div>'; }
}

function showMyChannel() {
    if (!currentUser) { showAuthModal('login'); return; }
    showChannelPage(currentUser.id);
}

function createVideoCard(v) {
    const thumb = v.thumbnail && !v.thumbnail.includes('default-thumbnail') 
        ? v.thumbnail 
        : `https://picsum.photos/seed/${v.id}/640/360`;
    
    return `
        <div class="video-card" onclick="playVideo(${v.id})">
            <div class="thumbnail-container">
                <img src="${thumb}" alt="${v.title}" class="thumbnail" onerror="this.src='https://picsum.photos/640/360'">
                <span class="duration">${v.duration || '0:00'}</span>
            </div>
            <div class="video-info">
                <div class="channel-icon">${v.channel_avatar || v.channel_name?.charAt(0) || 'C'}</div>
                <div class="video-details">
                    <h3 class="video-title">${v.title}</h3>
                    <p class="channel-name">${v.channel_name}</p>
                    <p class="video-meta">${formatViews(v.views)} views</p>
                </div>
            </div>
        </div>
    `;
}

// Share
function showShareModal() {
    const shareLink = `${window.location.origin}/watch?v=${currentVideoId}`;
    document.getElementById('shareLink').value = shareLink;
    document.getElementById('shareModal').classList.add('show');
    document.body.classList.add('modal-open');
}

function closeShareModal() {
    document.getElementById('shareModal').classList.remove('show');
    document.body.classList.remove('modal-open');
}

function copyLink() {
    const input = document.getElementById('shareLink');
    input.select();
    document.execCommand('copy');
    alert('Link copied!');
}

function showEmbed() {
    const code = `<iframe width="560" height="315" src="${window.location.origin}/watch?v=${currentVideoId}" frameborder="0" allowfullscreen></iframe>`;
    alert('Embed code: ' + code);
}

function shareTwitter() {
    const url = encodeURIComponent(document.getElementById('shareLink').value);
    window.open(`https://twitter.com/intent/tweet?url=${url}`, '_blank');
}

function shareFacebook() {
    const url = encodeURIComponent(document.getElementById('shareLink').value);
    window.open(`https://www.facebook.com/sharer/sharer.php?u=${url}`, '_blank');
}

function shareWhatsApp() {
    const url = encodeURIComponent(document.getElementById('shareLink').value);
    window.open(`https://wa.me/?text=${url}`, '_blank');
}

function downloadVideo() {
    if (!currentVideoData) return;
    const link = document.createElement('a');
    link.href = currentVideoData.videoUrl;
    link.download = currentVideoData.title + '.mp4';
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

// Player Controls
function toggleTheaterMode() {
    document.querySelector('.watch-container').classList.toggle('theater-mode');
}

async function togglePiP() {
    const player = document.getElementById('videoPlayer');
    try {
        if (document.pictureInPictureElement) await document.exitPictureInPicture();
        else await player.requestPictureInPicture();
    } catch (err) { console.log('PiP not supported'); }
}

function setPlaybackSpeed(speed) {
    document.getElementById('videoPlayer').playbackRate = parseFloat(speed);
}

function toggleDescription() {
    document.getElementById('videoDescriptionBox').classList.toggle('expanded');
    document.querySelector('.show-more').textContent = 
        document.getElementById('videoDescriptionBox').classList.contains('expanded') ? 'Show less' : 'Show more';
}

function showPlaylistModal() {
    if (!currentUser) { showAuthModal('login'); return; }
    alert('Playlist feature - Coming soon!');
}

function showNotifications() {
    if (!currentUser) { showAuthModal('login'); return; }
    alert('Notifications - Coming soon!');
}

function showReport() {
    alert('Report History - Coming soon!');
}

function clearAllHistory() {
    if (!confirm('Clear all watch history?')) return;
    if (!currentUser) return;
    fetch(`${API_URL}/history`, { method: 'DELETE', headers: getAuthHeaders() })
        .then(() => alert('History cleared!'))
        .catch(() => alert('Error clearing history'));
}

// Search
let searchTimeout = null;
let searchResults = [];
let recognition = null;
let isListening = false;

function handleSearch(e) {
    if (e.key === 'Enter') performSearch();
}

async function handleLiveSearch(query) {
    clearTimeout(searchTimeout);
    
    if (!query.trim()) {
        hideSearchResults();
        return;
    }
    
    searchTimeout = setTimeout(async () => {
        try {
            const res = await fetch(`${API_URL}/videos?search=${encodeURIComponent(query)}&limit=8`);
            searchResults = await res.json();
            displaySearchResults(searchResults);
        } catch (err) {
            console.error(err);
        }
    }, 300);
}

function displaySearchResults(results) {
    const container = document.getElementById('searchResultsList');
    const footer = document.getElementById('searchResultsFooter');
    const header = document.getElementById('searchResultsHeader');
    
    if (!results || results.length === 0) {
        container.innerHTML = '<div class="search-no-results">No results found</div>';
        footer.style.display = 'flex';
        return;
    }
    
    header.textContent = `${results.length} results`;
    
    container.innerHTML = results.map(v => {
        const thumb = v.thumbnail && !v.thumbnail.includes('default-thumbnail') 
            ? v.thumbnail 
            : `https://picsum.photos/seed/${v.id}/120/68`;
        
        return `
        <div class="search-result-item" onclick="playVideo(${v.id}); hideSearchResults();">
            <div class="search-result-thumb">
                <img src="${thumb}" alt="${v.title}" onerror="this.src='https://picsum.photos/120/68'">
                <span class="duration">${v.duration || '0:00'}</span>
            </div>
            <div class="search-result-info">
                <h4>${v.title}</h4>
                <p>${v.channel.name}</p>
                <p>${formatViews(v.views)} views</p>
            </div>
        </div>
    `}).join('');
    
    footer.style.display = 'flex';
}

function showSearchResults() {
    const query = document.getElementById('searchInput').value.trim();
    if (query && searchResults.length > 0) {
        document.getElementById('searchResults').classList.add('show');
    }
}

function hideSearchResults() {
    setTimeout(() => {
        document.getElementById('searchResults').classList.remove('show');
    }, 200);
}

// Voice Search / Microphone
function initVoiceSearch() {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
        console.log('Speech recognition not supported');
        return false;
    }
    
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    
    recognition.onstart = function() {
        isListening = true;
        document.querySelector('.mic-btn').classList.add('listening');
        document.querySelector('.mic-btn i').classList.remove('fa-microphone');
        document.querySelector('.mic-btn i').classList.add('fa-microphone-slash');
    };
    
    recognition.onresult = function(event) {
        const transcript = Array.from(event.results)
            .map(result => result[0])
            .map(result => result.transcript)
            .join('');
        
        document.getElementById('searchInput').value = transcript;
        handleLiveSearch(transcript);
    };
    
    recognition.onerror = function(event) {
        console.error('Speech recognition error:', event.error);
        stopVoiceSearch();
    };
    
    recognition.onend = function() {
        stopVoiceSearch();
    };
    
    return true;
}

function toggleVoiceSearch() {
    if (!recognition) {
        const supported = initVoiceSearch();
        if (!supported) {
            alert('Voice search is not supported in your browser. Try using Chrome.');
            return;
        }
    }
    
    if (isListening) {
        recognition.stop();
    } else {
        recognition.start();
    }
}

function stopVoiceSearch() {
    isListening = false;
    document.querySelector('.mic-btn').classList.remove('listening');
    document.querySelector('.mic-btn i').classList.add('fa-microphone');
    document.querySelector('.mic-btn i').classList.remove('fa-microphone-slash');
}

async function performSearch() {
    const query = document.getElementById('searchInput').value.trim();
    if (!query) { loadVideos(); return; }
    
    hideSearchResults();
    
    try {
        const res = await fetch(`${API_URL}/videos?search=${encodeURIComponent(query)}`);
        const filtered = await res.json();
        
        hideAllPages();
        document.getElementById('homePage').style.display = 'block';
        
        const grid = document.getElementById('videoGrid');
        if (!filtered || filtered.length === 0) {
            grid.innerHTML = '<div class="loading">No videos found for "' + query + '"</div>';
            return;
        }
        
        renderVideos(filtered, 'videoGrid');
        
        // Update categories to show search info
        document.getElementById('categories').innerHTML = `
            <button class="category" onclick="goHome()"><i class="fas fa-home"></i> Home</button>
            <span class="search-query-text">Results for "${query}"</span>
            <button class="category" onclick="document.getElementById('searchInput').value=''; loadVideos();">Clear</button>
        `;
    } catch (err) {
        console.error(err);
    }
}

function setCategory(cat) {
    document.querySelectorAll('.category').forEach(b => b.classList.remove('active'));
    event.target.classList.add('active');
    if (cat === 'all') {
        document.getElementById('categories').innerHTML = `
            <button class="category active" onclick="setCategory('all')">All</button>
            <button class="category" onclick="setCategory('gaming')">Gaming</button>
            <button class="category" onclick="setCategory('music')">Music</button>
            <button class="category" onclick="setCategory('programming')">Programming</button>
            <button class="category" onclick="setCategory('sports')">Sports</button>
            <button class="category" onclick="setCategory('news')">News</button>
            <button class="category" onclick="setCategory('cooking')">Cooking</button>
            <button class="category" onclick="setCategory('tech')">Technology</button>
        `;
        loadVideos();
    }
    else showExplore(cat);
}

// Upload
let selectedFile = null;

function showUploadModal() {
    if (!currentUser) { showAuthModal('login'); return; }
    document.getElementById('uploadModal').classList.add('show');
    document.body.classList.add('modal-open');
}

function closeUploadModal() {
    document.getElementById('uploadModal').classList.remove('show');
    document.getElementById('uploadForm').reset();
    selectedFile = null;
    videoElement = null;
    document.getElementById('videoThumbnailCapture').style.display = 'none';
    document.getElementById('thumbnailVideoPreview').src = '';
    document.getElementById('thumbnailPreview').src = '';
    document.getElementById('thumbnailPreview').style.display = 'none';
    document.getElementById('thumbnailVideoPreview').style.display = 'block';
    document.getElementById('selectedThumbnail').value = '';
    document.body.classList.remove('modal-open');
}

let videoElement = null;

function handleFileSelect(e) {
    selectedFile = e.target.files[0];
    if (selectedFile) {
        document.getElementById('fileName').textContent = selectedFile.name;
        
        // Show thumbnail capture section
        document.getElementById('videoThumbnailCapture').style.display = 'block';
        
        // Load video for thumbnail capture
        const video = document.getElementById('thumbnailVideoPreview');
        video.src = URL.createObjectURL(selectedFile);
        videoElement = video;
        
        video.onloadedmetadata = function() {
            video.currentTime = video.duration * 0.1; // Start at 10%
        };
        
        video.onseeked = function() {
            captureThumbnail();
        };
    }
}

function seekThumbnail(value) {
    if (!videoElement) return;
    const time = (value / 100) * videoElement.duration;
    videoElement.currentTime = time;
}

function captureThumbnail() {
    if (!videoElement) return;
    
    const canvas = document.getElementById('thumbnailCanvas');
    const ctx = canvas.getContext('2d');
    
    canvas.width = 640;
    canvas.height = 360;
    
    ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
    
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    document.getElementById('selectedThumbnail').value = dataUrl;
    
    const preview = document.getElementById('thumbnailPreview');
    preview.src = dataUrl;
    preview.style.display = 'block';
    document.getElementById('thumbnailVideoPreview').style.display = 'none';
    document.getElementById('thumbnailCanvas').style.display = 'none';
}

function handleCustomThumbnail(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = function(event) {
        document.getElementById('selectedThumbnail').value = event.target.result;
        
        const preview = document.getElementById('thumbnailPreview');
        preview.src = event.target.result;
        preview.style.display = 'block';
        document.getElementById('thumbnailVideoPreview').style.display = 'none';
        document.getElementById('thumbnailCanvas').style.display = 'none';
    };
    reader.readAsDataURL(file);
}

async function handleUpload(e) {
    e.preventDefault();
    if (!selectedFile) { alert('Select a video'); return; }
    
    const title = document.getElementById('videoTitle').value;
    const description = document.getElementById('videoDescription').value;
    const isLive = document.getElementById('videoIsLive').checked;
    const customThumbnail = document.getElementById('selectedThumbnail').value;
    
    const formData = new FormData();
    formData.append('video', selectedFile);
    formData.append('title', title);
    formData.append('description', description);
    formData.append('isLive', isLive);
    
    // Add custom thumbnail if selected
    if (customThumbnail && customThumbnail.startsWith('data:')) {
        formData.append('customThumbnail', customThumbnail);
    }
    
    try {
        const res = await fetch(`${API_URL}/videos`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: formData
        });
        const data = await res.json();
        if (res.ok) {
            alert(isLive ? 'Live stream uploaded!' : 'Video uploaded!');
            closeUploadModal();
            showMyVideos();
        } else {
            alert(data.error || 'Upload failed');
        }
    } catch (err) {
        alert('Error uploading');
    }
}

// Profile & Channel Settings
function showEditProfileModal() {
    if (!currentUser) { showAuthModal('login'); return; }
    document.getElementById('profileUsername').value = currentUser.username || '';
    document.getElementById('profileEmail').value = currentUser.email || '';
    document.getElementById('avatarPreview').textContent = currentUser.avatar || currentUser.username?.charAt(0) || 'U';
    document.getElementById('editProfileModal').classList.add('show');
    document.body.classList.add('modal-open');
}

function closeEditProfileModal() {
    document.getElementById('editProfileModal').classList.remove('show');
    document.body.classList.remove('modal-open');
}

function previewAvatar(e) {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(e) {
            document.getElementById('avatarPreview').textContent = '';
            document.getElementById('avatarPreview').style.backgroundImage = `url(${e.target.result})`;
            document.getElementById('avatarPreview').style.backgroundSize = 'cover';
        };
        reader.readAsDataURL(file);
    }
}

async function saveProfile(e) {
    e.preventDefault();
    const username = document.getElementById('profileUsername').value;
    const email = document.getElementById('profileEmail').value;
    const avatarFile = document.getElementById('avatarFile').files[0];
    
    const formData = new FormData();
    if (username) formData.append('username', username);
    if (email) formData.append('email', email);
    if (avatarFile) formData.append('avatar', avatarFile);
    
    try {
        const res = await fetch(`${API_URL}/profile`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: formData
        });
        if (res.ok) {
            currentUser = await res.json();
            updateAuthUI();
            alert('Profile updated!');
            closeEditProfileModal();
        } else {
            const data = await res.json();
            alert(data.error || 'Error updating profile');
        }
    } catch (err) {
        alert('Error updating profile');
    }
}

function showEditChannelModal() {
    if (!currentUser) { showAuthModal('login'); return; }
    document.getElementById('channelDescription').value = currentUser.channel_description || '';
    document.getElementById('editChannelModal').classList.add('show');
    document.body.classList.add('modal-open');
}

function closeEditChannelModal() {
    document.getElementById('editChannelModal').classList.remove('show');
    document.getElementById('editChannelForm').reset();
    document.getElementById('channelAvatarPreview').style.backgroundImage = '';
    document.getElementById('channelAvatarPreview').innerHTML = '<i class="fas fa-user"></i>';
    const bannerPreview = document.getElementById('bannerPreview');
    bannerPreview.querySelector('i').style.display = 'block';
    bannerPreview.querySelector('span').style.display = 'block';
    document.getElementById('bannerImagePreview').style.display = 'none';
    document.body.classList.remove('modal-open');
}

function previewBanner(e) {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(e) {
            const preview = document.getElementById('bannerImagePreview');
            preview.src = e.target.result;
            preview.style.display = 'block';
            preview.style.width = '100%';
            preview.style.height = '100%';
            preview.style.objectFit = 'cover';
            preview.style.borderRadius = '8px';
            
            const container = document.getElementById('bannerPreview');
            container.querySelector('i').style.display = 'none';
            container.querySelector('span').style.display = 'none';
        };
        reader.readAsDataURL(file);
    }
}

function previewChannelAvatar(e) {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(e) {
            const preview = document.getElementById('channelAvatarPreview');
            preview.style.backgroundImage = `url(${e.target.result})`;
            preview.style.backgroundSize = 'cover';
            preview.innerHTML = '';
        };
        reader.readAsDataURL(file);
    }
}

async function saveChannel(e) {
    e.preventDefault();
    const channelDescription = document.getElementById('channelDescription').value;
    const bannerFile = document.getElementById('bannerFile').files[0];
    const avatarFile = document.getElementById('channelAvatarFile').files[0];
    
    const formData = new FormData();
    formData.append('channelDescription', channelDescription);
    if (bannerFile) formData.append('banner', bannerFile);
    if (avatarFile) formData.append('channelAvatar', avatarFile);
    
    try {
        const res = await fetch(`${API_URL}/channel`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: formData
        });
        if (res.ok) {
            currentUser = await res.json();
            alert('Channel updated!');
            closeEditChannelModal();
            if (currentChannelId === currentUser.id) {
                showChannelPage(currentUser.id);
            }
        } else {
            const data = await res.json();
            alert(data.error || 'Error updating channel');
        }
    } catch (err) {
        alert('Error updating channel');
    }
}

// Analytics
async function showAnalytics() {
    if (!currentUser) { showAuthModal('login'); return; }
    
    try {
        const res = await fetch(`${API_URL}/analytics/user`, { headers: getAuthHeaders() });
        const data = await res.json();
        
        document.getElementById('totalWatchTime').textContent = Math.floor(data.totalWatchTime || 0);
        document.getElementById('videosWatched').textContent = data.videosWatched || 0;
        
        // Render chart
        const chartContainer = document.getElementById('watchChart');
        const maxTime = Math.max(...data.watchTimeByDay.map(d => d.time), 1);
        
        chartContainer.innerHTML = data.watchTimeByDay.map(d => `
            <div class="chart-bar">
                <span class="chart-bar-label">${d.date}</span>
                <div class="chart-bar-fill" style="width: ${(d.time / maxTime) * 100}%"></div>
                <span class="chart-bar-value">${d.time}m</span>
            </div>
        `).join('') || '<p style="color: var(--text-secondary)">No data yet</p>';
        
        document.getElementById('analyticsModal').classList.add('show');
        document.body.classList.add('modal-open');
    } catch (err) {
        alert('Error loading analytics');
    }
}

function closeAnalyticsModal() {
    document.getElementById('analyticsModal').classList.remove('show');
    document.body.classList.remove('modal-open');
}

async function showChannelAnalytics() {
    if (!currentUser) { showAuthModal('login'); return; }
    
    try {
        const res = await fetch(`${API_URL}/analytics/channel`, { headers: getAuthHeaders() });
        const data = await res.json();
        
        document.getElementById('channelTotalViews').textContent = formatViews(data.totalViews);
        document.getElementById('channelSubscribers').textContent = formatViews(data.subscribers);
        document.getElementById('channelLikes').textContent = formatViews(data.totalLikes);
        
        document.getElementById('topVideosList').innerHTML = data.topVideos.map((v, i) => `
            <div class="top-video-item">
                <span class="top-video-rank">${i + 1}</span>
                <div class="top-video-info">
                    <h4>${v.title}</h4>
                    <p>${formatViews(v.views)} views • ${v.date}</p>
                </div>
            </div>
        `).join('') || '<p>No videos yet</p>';
        
        document.getElementById('channelAnalyticsModal').classList.add('show');
        document.body.classList.add('modal-open');
    } catch (err) {
        alert('Error loading channel analytics');
    }
}

function closeChannelAnalyticsModal() {
    document.getElementById('channelAnalyticsModal').classList.remove('show');
    document.body.classList.remove('modal-open');
}

// Report History
async function showReportHistory() {
    if (!currentUser) { showAuthModal('login'); return; }
    
    try {
        const res = await fetch(`${API_URL}/reports`, { headers: getAuthHeaders() });
        const reports = await res.json();
        
        document.getElementById('reportHistoryList').innerHTML = reports.map(r => `
            <div class="report-item">
                <div class="report-icon"><i class="fas fa-flag"></i></div>
                <div class="report-info">
                    <h4>${r.video_title}</h4>
                    <p>Reason: ${r.reason} • ${formatDate(r.created_at)}</p>
                </div>
                <span class="report-status">${r.status}</span>
            </div>
        `).join('') || '<p style="padding: 20px; text-align: center; color: var(--text-secondary)">No reports</p>';
        
        document.getElementById('reportHistoryModal').classList.add('show');
        document.body.classList.add('modal-open');
    } catch (err) {
        alert('Error loading reports');
    }
}

function closeReportHistoryModal() {
    document.getElementById('reportHistoryModal').classList.remove('show');
    document.body.classList.remove('modal-open');
}

// Report Video
function showReportModal() {
    if (!currentUser) { showAuthModal('login'); return; }
    document.getElementById('reportModal').classList.add('show');
    document.body.classList.add('modal-open');
}

function closeReportModal() {
    document.getElementById('reportModal').classList.remove('show');
    document.getElementById('reportForm').reset();
    document.body.classList.remove('modal-open');
}

async function submitReport(e) {
    e.preventDefault();
    const reason = document.getElementById('reportReason').value;
    
    try {
        const res = await fetch(`${API_URL}/reports`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({ videoId: currentVideoId, reason })
        });
        if (res.ok) {
            alert('Report submitted!');
            closeReportModal();
        } else {
            alert('Error submitting report');
        }
    } catch (err) {
        alert('Error submitting report');
    }
}

// Settings toggles
async function showPlaybackSettings() {
    const speeds = ['0.5', '0.75', '1', '1.25', '1.5', '2'];
    const speed = prompt('Enter playback speed (0.5, 0.75, 1, 1.25, 1.5, 2):', '1');
    if (speed && speeds.includes(speed)) {
        document.getElementById('currentPlaybackSpeed').textContent = speed + 'x';
        await fetch(`${API_URL}/settings`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({ playbackSpeed: speed })
        });
    }
}

async function toggleAutoplay() {
    const toggle = document.getElementById('autoplayToggle');
    const status = document.getElementById('autoplayStatus');
    const isEnabled = toggle.classList.contains('fa-toggle-on');
    
    toggle.classList.toggle('fa-toggle-on');
    toggle.classList.toggle('fa-toggle-off');
    status.textContent = isEnabled ? 'Disabled' : 'Enabled';
    
    await fetch(`${API_URL}/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ autoplay: !isEnabled })
    });
}

async function toggleNotifications() {
    const toggle = document.getElementById('notifToggle');
    const status = document.getElementById('notifStatus');
    const isEnabled = toggle.classList.contains('fa-toggle-on');
    
    toggle.classList.toggle('fa-toggle-on');
    toggle.classList.toggle('fa-toggle-off');
    status.textContent = isEnabled ? 'Disabled' : 'Enabled';
    
    await fetch(`${API_URL}/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ notifications: !isEnabled })
    });
}

// Live Stream Functions
let mediaStream = null;
let mediaRecorder = null;
let recordedChunks = [];
let currentLiveStreamId = null;
let liveChatInterval = null;
let isStreaming = false;
let streamingStartTime = null;
let streamingTimerInterval = null;

function showGoLiveModal() {
    if (!currentUser) { showAuthModal('login'); return; }
    document.getElementById('goLiveModal').classList.add('show');
    document.body.classList.add('modal-open');
}

function closeGoLiveModal() {
    if (!isStreaming) {
        document.getElementById('goLiveModal').classList.remove('show');
        document.getElementById('goLiveForm').reset();
        stopCameraPreview();
        document.body.classList.remove('modal-open');
    }
}

async function startCameraPreviewOnly() {
    try {
        mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        const previewVideo = document.getElementById('livePreviewVideo');
        previewVideo.srcObject = mediaStream;
        previewVideo.style.display = 'block';
        document.querySelector('.live-preview').querySelector('i').style.display = 'none';
        document.querySelector('.live-preview').querySelector('p').style.display = 'none';
        document.getElementById('startCameraBtn').textContent = 'Camera Active';
        document.getElementById('startCameraBtn').disabled = true;
    } catch (err) {
        console.error('Error accessing camera:', err);
        alert('Could not access camera. Please grant permission.');
    }
}

async function startLiveStream(e) {
    e.preventDefault();
    if (!currentUser) { showAuthModal('login'); return; }
    
    const title = document.getElementById('liveTitle').value;
    const description = document.getElementById('liveDescription').value;
    
    if (!mediaStream) {
        await startCameraPreviewOnly();
    }
    
    try {
        const res = await fetch(`${API_URL}/live/start`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({ title, description })
        });
        
        const data = await res.json();
        if (res.ok) {
            currentLiveStreamId = data.id;
            isStreaming = true;
            streamingStartTime = Date.now();
            
            document.getElementById('liveStreamId').value = data.id;
            document.getElementById('liveStreamKey').value = data.streamKey;
            document.getElementById('goLiveForm').style.display = 'none';
            document.getElementById('streamingControls').style.display = 'block';
            
            mediaRecorder = new MediaRecorder(mediaStream, { mimeType: 'video/webm;codecs=vp9' });
            recordedChunks = [];
            
            mediaRecorder.ondataavailable = (e) => {
                if (e.data.size > 0) {
                    recordedChunks.push(e.data);
                }
            };
            
            mediaRecorder.start(2000);
            
            streamingTimerInterval = setInterval(updateStreamingTime, 1000);
            
            alert('Live stream started! Stream Key: ' + data.streamKey);
        } else {
            alert(data.error || 'Failed to start stream');
        }
    } catch (err) {
        alert('Error starting live stream');
    }
}

function updateStreamingTime() {
    if (!streamingStartTime) return;
    const elapsed = Math.floor((Date.now() - streamingStartTime) / 1000);
    const hours = Math.floor(elapsed / 3600).toString().padStart(2, '0');
    const minutes = Math.floor((elapsed % 3600) / 60).toString().padStart(2, '0');
    const seconds = (elapsed % 60).toString().padStart(2, '0');
    document.getElementById('streamingTime').textContent = `${hours}:${minutes}:${seconds}`;
}

function stopCameraPreview() {
    if (streamingTimerInterval) {
        clearInterval(streamingTimerInterval);
        streamingTimerInterval = null;
    }
    if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
        mediaStream = null;
    }
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
        mediaRecorder = null;
    }
    
    const previewVideo = document.getElementById('livePreviewVideo');
    if (previewVideo) {
        previewVideo.srcObject = null;
        previewVideo.style.display = 'none';
    }
    
    document.querySelector('.live-preview').querySelector('i').style.display = 'block';
    document.querySelector('.live-preview').querySelector('p').style.display = 'block';
    
    const startBtn = document.getElementById('startCameraBtn');
    if (startBtn) {
        startBtn.textContent = 'Start Camera';
        startBtn.disabled = false;
    }
}

function toggleCamera() {
    if (mediaStream) {
        const videoTrack = mediaStream.getVideoTracks()[0];
        if (videoTrack) {
            videoTrack.enabled = !videoTrack.enabled;
            const icon = document.getElementById('cameraIcon');
            icon.classList.toggle('fa-camera');
            icon.classList.toggle('fa-camera-slash');
        }
    }
}

function toggleMic() {
    if (mediaStream) {
        const audioTrack = mediaStream.getAudioTracks()[0];
        if (audioTrack) {
            audioTrack.enabled = !audioTrack.enabled;
            const icon = document.getElementById('micIcon');
            icon.classList.toggle('fa-microphone');
            icon.classList.toggle('fa-microphone-slash');
        }
    }
}

async function stopAndUploadLive() {
    if (!confirm('Stop live stream and upload recording to your channel?')) return;
    
    stopCameraPreview();
    
    const streamId = currentLiveStreamId;
    const title = document.getElementById('liveTitle').value;
    const description = document.getElementById('liveDescription').value;
    
    document.getElementById('streamingControls').style.display = 'none';
    document.getElementById('goLiveForm').style.display = 'block';
    document.getElementById('goLiveForm').reset();
    
    if (recordedChunks.length > 0) {
        await uploadRecordedStream(streamId, title, description);
    } else {
        await endLiveStreamAPI(streamId);
    }
    
    currentLiveStreamId = null;
    isStreaming = false;
    streamingStartTime = null;
}

async function uploadRecordedStream(streamId, title, description) {
    const blob = new Blob(recordedChunks, { type: 'video/webm' });
    const file = new File([blob], `live-stream-${streamId}.webm`, { type: 'video/webm' });
    
    const formData = new FormData();
    formData.append('video', file);
    formData.append('title', title + ' (Live Stream)');
    formData.append('description', (description || '') + '\n\nThis is a recording of a live stream.');
    
    try {
        const res = await fetch(`${API_URL}/videos`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: formData
        });
        
        const data = await res.json();
        if (res.ok) {
            alert('Live stream recorded and uploaded to your channel!');
            await endLiveStreamAPI(streamId);
            showMyVideos();
        } else {
            alert('Stream ended but upload failed: ' + data.error);
            await endLiveStreamAPI(streamId);
        }
    } catch (err) {
        console.error('Upload error:', err);
        alert('Stream ended. Recording upload failed.');
        await endLiveStreamAPI(streamId);
    }
    
    recordedChunks = [];
}

async function endLiveStreamAPI(streamId) {
    try {
        await fetch(`${API_URL}/live/${streamId}/end`, {
            method: 'DELETE',
            headers: getAuthHeaders()
        });
    } catch (err) {
        console.error('Error ending stream:', err);
    }
}

async function cancelLiveStream() {
    if (!confirm('Cancel live stream? The recording will NOT be uploaded.')) return;
    
    stopCameraPreview();
    recordedChunks = [];
    
    if (currentLiveStreamId) {
        await endLiveStreamAPI(currentLiveStreamId);
    }
    
    document.getElementById('streamingControls').style.display = 'none';
    document.getElementById('goLiveForm').style.display = 'block';
    document.getElementById('goLiveForm').reset();
    
    currentLiveStreamId = null;
    isStreaming = false;
    streamingStartTime = null;
}

// Watch Live Stream (for viewers)
async function watchLiveStream(streamId) {
    currentLiveStreamId = streamId;
    hideAllPages();
    document.getElementById('liveViewer').style.display = 'block';
    
    try {
        const res = await fetch(`${API_URL}/live/${streamId}`);
        const stream = await res.json();
        
        if (res.ok) {
            document.getElementById('liveViewerTitle').textContent = stream.title;
            document.getElementById('liveInfoTitle').textContent = stream.title;
            document.getElementById('liveChannelIcon').textContent = stream.channel.avatar || stream.channel.name?.charAt(0) || 'C';
            document.getElementById('liveChannelName').textContent = stream.channel.name;
            document.getElementById('liveChannelSubs').textContent = formatViews(stream.channel.subscribers || 0) + ' subscribers';
            document.getElementById('liveDescription').textContent = stream.description || 'Live stream in progress';
            document.getElementById('liveViewerCount').textContent = formatViews(stream.viewerCount);
            
            currentChannelId = stream.channel.id;
            await checkLiveSubscription(stream.channel.id);
            
            fetch(`${API_URL}/live/${streamId}/view`, { method: 'POST' });
            
            loadLiveChat(streamId);
            
            liveChatInterval = setInterval(() => {
                loadLiveChat(streamId);
            }, 5000);
        } else {
            alert('Stream not found');
            closeLiveViewer();
        }
    } catch (err) {
        console.error(err);
        alert('Error loading stream');
        closeLiveViewer();
    }
}

function closeLiveViewer() {
    document.getElementById('liveViewer').style.display = 'none';
    if (liveChatInterval) {
        clearInterval(liveChatInterval);
        liveChatInterval = null;
    }
    currentLiveStreamId = null;
    goHome();
}

async function loadLiveChat(streamId) {
    try {
        const res = await fetch(`${API_URL}/live/${streamId}/chat?limit=50`);
        const messages = await res.json();
        
        document.getElementById('liveChatMessages').innerHTML = messages.map(m => `
            <div class="chat-message">
                <div class="chat-avatar">${m.user.avatar || m.user.username?.charAt(0) || 'U'}</div>
                <div class="chat-content">
                    <span class="chat-username">${m.user.username}</span>
                    <span class="chat-text">${m.message}</span>
                </div>
            </div>
        `).join('') || '<p style="padding: 10px; color: var(--text-secondary);">No messages yet</p>';
        
        const chatContainer = document.getElementById('liveChatMessages');
        chatContainer.scrollTop = chatContainer.scrollHeight;
    } catch (err) {
        console.error(err);
    }
}

async function sendLiveChat(e) {
    if (e && e.key !== 'Enter') return;
    sendLiveChatMessage();
}

async function sendLiveChatMessage() {
    if (!currentLiveStreamId) return;
    if (!currentUser) { showAuthModal('login'); return; }
    
    const input = document.getElementById('liveChatInput');
    const message = input.value.trim();
    if (!message) return;
    
    try {
        const res = await fetch(`${API_URL}/live/${currentLiveStreamId}/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({ message })
        });
        
        if (res.ok) {
            input.value = '';
            loadLiveChat(currentLiveStreamId);
        }
    } catch (err) {
        console.error(err);
    }
}

async function checkLiveSubscription(channelId) {
    const btn = document.getElementById('liveSubscribeBtn');
    if (!btn) return;
    if (!currentUser || currentUser.id === channelId) {
        btn.style.display = currentUser && currentUser.id === channelId ? 'none' : 'block';
        btn.textContent = 'Subscribe';
        btn.classList.remove('subscribed');
        return;
    }
    try {
        const res = await fetch(`${API_URL}/subscribe/check/${channelId}`, { headers: getAuthHeaders() });
        const data = await res.json();
        btn.classList.toggle('subscribed', data.subscribed);
        btn.textContent = data.subscribed ? 'Subscribed' : 'Subscribe';
    } catch (err) { console.error(err); }
}

async function toggleLiveSubscribe() {
    const btn = document.getElementById('liveSubscribeBtn');
    if (!btn || !currentChannelId) return;
    if (!currentUser) { showAuthModal('login'); return; }
    
    const isSubscribed = btn.classList.contains('subscribed');
    try {
        const res = await fetch(`${API_URL}/subscribe/${currentChannelId}`, {
            method: isSubscribed ? 'DELETE' : 'POST',
            headers: getAuthHeaders()
        });
        const data = await res.json();
        btn.classList.toggle('subscribed', data.subscribed);
        btn.textContent = data.subscribed ? 'Subscribed' : 'Subscribe';
    } catch (err) { console.error(err); }
}

async function watchLiveStream(streamId) {
    currentLiveStreamId = streamId;
    hideAllPages();
    document.getElementById('liveViewer').style.display = 'block';
    
    try {
        const res = await fetch(`${API_URL}/live/${streamId}`);
        const stream = await res.json();
        
        if (res.ok) {
            document.getElementById('liveViewerTitle').textContent = stream.title;
            document.getElementById('liveInfoTitle').textContent = stream.title;
            document.getElementById('liveChannelIcon').textContent = stream.channel.avatar || stream.channel.name?.charAt(0) || 'C';
            document.getElementById('liveChannelName').textContent = stream.channel.name;
            document.getElementById('liveChannelSubs').textContent = formatViews(stream.channel.subscribers || 0) + ' subscribers';
            document.getElementById('liveDescription').textContent = stream.description || 'Live stream in progress';
            document.getElementById('liveViewerCount').textContent = formatViews(stream.viewerCount);
            
            await checkLiveSubscription(stream.channel.id);
            
            fetch(`${API_URL}/live/${streamId}/view`, { method: 'POST' });
            
            loadLiveChat(streamId);
            
            liveChatInterval = setInterval(() => {
                loadLiveChat(streamId);
            }, 5000);
        } else {
            alert('Stream not found');
            closeLiveViewer();
        }
    } catch (err) {
        console.error(err);
        alert('Error loading stream');
        closeLiveViewer();
    }
}

function closeLiveViewer() {
    document.getElementById('liveViewer').style.display = 'none';
    if (liveChatInterval) {
        clearInterval(liveChatInterval);
        liveChatInterval = null;
    }
    currentLiveStreamId = null;
    goHome();
}

async function loadLiveChat(streamId) {
    try {
        const res = await fetch(`${API_URL}/live/${streamId}/chat?limit=50`);
        const messages = await res.json();
        
        document.getElementById('liveChatMessages').innerHTML = messages.map(m => `
            <div class="chat-message">
                <div class="chat-avatar">${m.user.avatar || m.user.username?.charAt(0) || 'U'}</div>
                <div class="chat-content">
                    <span class="chat-username">${m.user.username}</span>
                    <span class="chat-text">${m.message}</span>
                </div>
            </div>
        `).join('') || '<p style="padding: 10px; color: var(--text-secondary);">No messages yet</p>';
        
        const chatContainer = document.getElementById('liveChatMessages');
        chatContainer.scrollTop = chatContainer.scrollHeight;
    } catch (err) {
        console.error(err);
    }
}

async function sendLiveChat(e) {
    if (e && e.key !== 'Enter') return;
    sendLiveChatMessage();
}

async function sendLiveChatMessage() {
    if (!currentLiveStreamId) return;
    if (!currentUser) { showAuthModal('login'); return; }
    
    const input = document.getElementById('liveChatInput');
    const message = input.value.trim();
    if (!message) return;
    
    try {
        const res = await fetch(`${API_URL}/live/${currentLiveStreamId}/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({ message })
        });
        
        if (res.ok) {
            input.value = '';
            loadLiveChat(currentLiveStreamId);
        }
    } catch (err) {
        console.error(err);
    }
}

async function checkLiveSubscription(channelId) {
    const btn = document.getElementById('liveSubscribeBtn');
    if (!currentUser || currentUser.id === channelId) {
        btn.style.display = currentUser && currentUser.id === channelId ? 'none' : 'block';
        btn.textContent = 'Subscribe';
        btn.classList.remove('subscribed');
        return;
    }
    try {
        const res = await fetch(`${API_URL}/subscribe/check/${channelId}`, { headers: getAuthHeaders() });
        const data = await res.json();
        btn.classList.toggle('subscribed', data.subscribed);
        btn.textContent = data.subscribed ? 'Subscribed' : 'Subscribe';
    } catch (err) { console.error(err); }
}

async function toggleLiveSubscribe() {
    const btn = document.getElementById('liveSubscribeBtn');
    const channelId = currentChannelId;
    if (!currentUser) { showAuthModal('login'); return; }
    
    const isSubscribed = btn.classList.contains('subscribed');
    try {
        const res = await fetch(`${API_URL}/subscribe/${channelId}`, {
            method: isSubscribed ? 'DELETE' : 'POST',
            headers: getAuthHeaders()
        });
        const data = await res.json();
        btn.classList.toggle('subscribed', data.subscribed);
        btn.textContent = data.subscribed ? 'Subscribed' : 'Subscribe';
    } catch (err) { console.error(err); }
}

async function endLiveStream(streamId) {
    if (!confirm('Are you sure you want to end this live stream?')) return;
    
    try {
        const res = await fetch(`${API_URL}/live/${streamId}/end`, {
            method: 'DELETE',
            headers: getAuthHeaders()
        });
        
        if (res.ok) {
            alert('Live stream ended');
            closeLiveViewer();
        } else {
            const data = await res.json();
            alert(data.error || 'Failed to end stream');
        }
    } catch (err) {
        alert('Error ending stream');
    }
}

async function loadAllLiveStreams() {
    try {
        const res = await fetch(`${API_URL}/live`);
        const streams = await res.json();
        return streams;
    } catch (err) {
        console.error(err);
        return [];
    }
}

// Init
async function init() {
    loadTheme();
    
    const token = getToken();
    if (token) {
        try {
            const res = await fetch(`${API_URL}/auth/me`, { headers: getAuthHeaders() });
            if (res.ok) currentUser = await res.json();
            else localStorage.removeItem('token');
        } catch (err) { console.error(err); }
    }
    
    updateAuthUI();
    loadVideos();
    initVoiceSearch();
    
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.user-menu')) document.getElementById('dropdownMenu')?.classList.remove('show');
        if (!e.target.closest('.search-results') && !e.target.closest('.search-box')) {
            document.getElementById('searchResults')?.classList.remove('show');
        }
    });
}

init();
