const express = require('express');
const cors = require('cors');
const path = require('path');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const { db, initDatabase } = require('./database');

const app = express();
const PORT = process.env.PORT || 3001;
const JWT_SECRET = 'youtube-clone-secret-key-2026';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, path.join(__dirname, 'uploads'));
    },
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname);
        cb(null, `${uuidv4()}${ext}`);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 500 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowedTypes = /mp4|webm|ogg|jpg|jpeg|png|gif|webm/;
        const ext = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mime = allowedTypes.test(file.mimetype) || file.mimetype.includes('webm');
        if (ext || mime) {
            cb(null, true);
        } else {
            cb(new Error('Invalid file type'));
        }
    }
});

function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) {
        req.userId = null;
        return next();
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            req.userId = null;
        } else {
            req.userId = user.id;
        }
        next();
    });
}

function generateToken(user) {
    return jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
}

// Auth routes
app.post('/api/auth/register', (req, res) => {
    const { username, email, password } = req.body;
    
    if (!username || !email || !password) {
        return res.status(400).json({ error: 'All fields are required' });
    }

    const hashedPassword = bcrypt.hashSync(password, 10);
    
    db.run(
        'INSERT INTO users (username, email, password, avatar) VALUES (?, ?, ?, ?)',
        [username, email, hashedPassword, username.charAt(0).toUpperCase()],
        function(err) {
            if (err) {
                return res.status(400).json({ error: 'Username or email already exists' });
            }
            const token = generateToken({ id: this.lastID, username });
            res.json({ 
                token, 
                user: { id: this.lastID, username, email, avatar: username.charAt(0).toUpperCase() } 
            });
        }
    );
});

app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body;
    
    db.get('SELECT * FROM users WHERE email = ?', [email], (err, user) => {
        if (err || !user) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        if (!bcrypt.compareSync(password, user.password)) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        const token = generateToken(user);
        res.json({ 
            token, 
            user: { 
                id: user.id, 
                username: user.username, 
                email: user.email, 
                avatar: user.avatar,
                channelDescription: user.channel_description || '',
                banner: user.banner || ''
            } 
        });
    });
});

app.get('/api/auth/me', authenticateToken, (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    db.get('SELECT id, username, email, avatar, channel_description, banner FROM users WHERE id = ?', [req.userId], (err, user) => {
        if (err || !user) {
            return res.status(404).json({ error: 'User not found' });
        }
        res.json(user);
    });
});

app.put('/api/auth/profile', authenticateToken, (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    const { channelDescription, banner } = req.body;
    
    db.run(
        'UPDATE users SET channel_description = ?, banner = ? WHERE id = ?',
        [channelDescription, banner, req.userId],
        function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            res.json({ message: 'Profile updated' });
        }
    );
});

function getSubscriberCount(channelId) {
    return new Promise((resolve) => {
        db.get('SELECT COUNT(*) as count FROM subscriptions WHERE channel_id = ?', [channelId], (err, row) => {
            resolve(row ? row.count : 0);
        });
    });
}

app.get('/api/users/:id/subscribers', async (req, res) => {
    const count = await getSubscriberCount(req.params.id);
    res.json({ count });
});

app.get('/api/subscribe/check/:channelId', authenticateToken, (req, res) => {
    const channelId = req.params.channelId;
    
    if (!req.userId) {
        return res.json({ subscribed: false });
    }
    
    db.get(
        'SELECT * FROM subscriptions WHERE subscriber_id = ? AND channel_id = ?',
        [req.userId, channelId],
        (err, sub) => {
            res.json({ subscribed: !!sub });
        }
    );
});

app.post('/api/subscribe/:channelId', authenticateToken, (req, res) => {
    const channelId = req.params.channelId;
    
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    if (req.userId == channelId) {
        return res.status(400).json({ error: 'Cannot subscribe to yourself' });
    }
    
    db.run(
        'INSERT OR IGNORE INTO subscriptions (subscriber_id, channel_id) VALUES (?, ?)',
        [req.userId, channelId],
        async function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            const count = await getSubscriberCount(channelId);
            res.json({ 
                message: this.changes ? 'Subscribed' : 'Already subscribed', 
                subscribed: !!this.changes,
                subscriberCount: count
            });
        }
    );
});

app.delete('/api/subscribe/:channelId', authenticateToken, (req, res) => {
    const channelId = req.params.channelId;
    
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    db.run(
        'DELETE FROM subscriptions WHERE subscriber_id = ? AND channel_id = ?',
        [req.userId, channelId],
        async function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            const count = await getSubscriberCount(channelId);
            res.json({ message: 'Unsubscribed', subscribed: false, subscriberCount: count });
        }
    );
});

app.get('/api/subscriptions', authenticateToken, (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    db.all(`
        SELECT u.id, u.username, u.avatar, u.channel_description
        FROM subscriptions s
        JOIN users u ON s.channel_id = u.id
        WHERE s.subscriber_id = ?
    `, [req.userId], (err, channels) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(channels);
    });
});

// Channel routes
app.get('/api/channels/:id', (req, res) => {
    const channelId = req.params.id;
    
    db.get('SELECT id, username, avatar, channel_description, banner FROM users WHERE id = ?', [channelId], async (err, channel) => {
        if (err || !channel) {
            return res.status(404).json({ error: 'Channel not found' });
        }
        
        const subscriberCount = await getSubscriberCount(channelId);
        
        db.get('SELECT COUNT(*) as count FROM videos WHERE user_id = ?', [channelId], (err, videoCount) => {
            db.get('SELECT COUNT(*) as count FROM subscriptions WHERE channel_id = ?', [channelId], (err, subCount) => {
                res.json({
                    ...channel,
                    subscriberCount,
                    videoCount: videoCount ? videoCount.count : 0,
                    totalViews: Math.floor(Math.random() * 10000000) + 100000
                });
            });
        });
    });
});

app.get('/api/channels/:id/videos', (req, res) => {
    const channelId = req.params.id;
    
    db.all(`
        SELECT v.*, u.username as channel_name, u.avatar as channel_avatar
        FROM videos v
        JOIN users u ON v.user_id = u.id
        WHERE v.user_id = ?
        ORDER BY v.created_at DESC
    `, [channelId], (err, videos) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        
        res.json(videos.map(v => ({
            id: v.id,
            title: v.title,
            thumbnail: v.thumbnail,
            duration: v.duration,
            views: v.views,
            date: formatDate(v.created_at),
            createdAt: v.created_at
        })));
    });
});

// Video routes
app.get('/api/videos', (req, res) => {
    const { search, sort = 'date', limit = 50, offset = 0 } = req.query;
    
    let query = `
        SELECT v.*, u.username as channel_name, u.avatar as channel_avatar,
        (SELECT COUNT(*) FROM likes WHERE video_id = v.id AND type = 'like') as likes_count,
        (SELECT COUNT(*) FROM likes WHERE video_id = v.id AND type = 'dislike') as dislikes_count,
        (SELECT COUNT(*) FROM comments WHERE video_id = v.id) as comments_count
        FROM videos v
        JOIN users u ON v.user_id = u.id
        WHERE v.is_live = 0
    `;
    
    const params = [];
    const conditions = [];
    
    if (search) {
        conditions.push('(v.title LIKE ? OR v.description LIKE ?)');
        params.push(`%${search}%`, `%${search}%`);
    }
    
    if (conditions.length > 0) {
        query += ' AND ' + conditions.join(' AND ');
    }
    
    if (sort === 'views') {
        query += ' ORDER BY v.views DESC';
    } else if (sort === 'rating') {
        query += ' ORDER BY likes_count DESC';
    } else {
        query += ' ORDER BY v.created_at DESC';
    }
    
    query += ' LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));
    
    db.all(query, params, async (err, videos) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        
        const formattedVideos = await Promise.all(videos.map(async v => {
            return {
                id: v.id,
                title: v.title,
                description: v.description,
                thumbnail: v.thumbnail,
                videoUrl: v.video_url,
                channel: {
                    id: v.user_id,
                    name: v.channel_name,
                    avatar: v.avatar
                },
                views: v.views,
                likes: v.likes_count,
                dislikes: v.dislikes_count,
                commentsCount: v.comments_count,
                duration: v.duration,
                uploadedAt: v.created_at,
                uploadedAgo: formatDate(v.created_at)
            };
        }));
        
        res.json(formattedVideos);
    });
});

app.get('/api/videos/trending', (req, res) => {
    db.all(`
        SELECT v.*, u.username as channel_name, u.avatar as channel_avatar,
        (SELECT COUNT(*) FROM likes WHERE video_id = v.id AND type = 'like') as likes_count
        FROM videos v
        JOIN users u ON v.user_id = u.id
        WHERE v.is_live = 0
        ORDER BY (v.views * 1 + likes_count * 10) DESC
        LIMIT 50
    `, [], async (err, videos) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        
        const formattedVideos = videos.map(v => ({
            id: v.id,
            title: v.title,
            thumbnail: v.thumbnail,
            channel: {
                id: v.user_id,
                name: v.channel_name,
                avatar: v.avatar
            },
            views: v.views,
            duration: v.duration,
            uploadedAgo: formatDate(v.created_at)
        }));
        
        res.json(formattedVideos);
    });
});

app.get('/api/videos/live', (req, res) => {
    db.all(`
        SELECT v.*, u.username as channel_name, u.avatar as channel_avatar
        FROM videos v
        JOIN users u ON v.user_id = u.id
        WHERE v.is_live = 1
        ORDER BY v.created_at DESC
    `, [], (err, videos) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        
        res.json(videos.map(v => ({
            id: v.id,
            title: v.title,
            thumbnail: v.thumbnail,
            channel: {
                id: v.user_id,
                name: v.channel_name,
                avatar: v.avatar
            },
            views: v.views,
            isLive: true
        })));
    });
});

app.get('/api/videos/explore', (req, res) => {
    const { category } = req.query;
    
    let query = `
        SELECT v.*, u.username as channel_name, u.avatar as channel_avatar
        FROM videos v
        JOIN users u ON v.user_id = u.id
        WHERE v.is_live = 0
    `;
    
    if (category && category !== 'all') {
        query += ` AND (v.title LIKE '%${category}%' OR v.description LIKE '%${category}%')`;
    }
    
    query += ' ORDER BY v.views DESC LIMIT 30';
    
    db.all(query, [], (err, videos) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        
        res.json(videos.map(v => ({
            id: v.id,
            title: v.title,
            thumbnail: v.thumbnail,
            channel: {
                id: v.user_id,
                name: v.channel_name,
                avatar: v.avatar
            },
            views: v.views,
            duration: v.duration,
            uploadedAgo: formatDate(v.created_at)
        })));
    });
});

app.get('/api/videos/:id', async (req, res) => {
    const videoId = req.params.id;
    
    db.get(`
        SELECT v.*, u.username as channel_name, u.avatar as channel_avatar
        FROM videos v
        JOIN users u ON v.user_id = u.id
        WHERE v.id = ?
    `, [videoId], async (err, video) => {
        if (err || !video) {
            return res.status(404).json({ error: 'Video not found' });
        }
        
        db.run('UPDATE videos SET views = views + 1 WHERE id = ?', [videoId]);
        
        const likesCount = await new Promise(resolve => {
            db.get('SELECT COUNT(*) as count FROM likes WHERE video_id = ? AND type = ?', [videoId, 'like'], (err, row) => {
                resolve(row ? row.count : 0);
            });
        });
        
        const dislikesCount = await new Promise(resolve => {
            db.get('SELECT COUNT(*) as count FROM likes WHERE video_id = ? AND type = ?', [videoId, 'dislike'], (err, row) => {
                resolve(row ? row.count : 0);
            });
        });
        
        const subscriberCount = await getSubscriberCount(video.user_id);
        
        res.json({
            id: video.id,
            title: video.title,
            description: video.description,
            thumbnail: video.thumbnail,
            videoUrl: video.video_url,
            channel: {
                id: video.user_id,
                name: video.channel_name,
                avatar: video.channel_avatar,
                subscribers: subscriberCount
            },
            views: video.views + 1,
            likes: likesCount,
            dislikes: dislikesCount,
            duration: video.duration,
            uploadedAt: video.created_at,
            uploadedAgo: formatDate(video.created_at),
            isLive: video.is_live || 0
        });
    });
});

app.post('/api/videos', authenticateToken, upload.single('video'), (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    const { title, description, duration, isLive } = req.body;
    
    if (!title || !req.file) {
        return res.status(400).json({ error: 'Title and video file are required' });
    }
    
    // Check for custom thumbnail (base64 data URL)
    let thumbnail = req.body.customThumbnail;
    let savedThumbnailPath = null;
    
    if (thumbnail && thumbnail.startsWith('data:')) {
        // Save custom thumbnail to uploads folder
        const base64Data = thumbnail.replace(/^data:image\/\w+;base64,/, '');
        const thumbnailFileName = `thumb_${Date.now()}.jpg`;
        const thumbnailPath = path.join(__dirname, 'uploads', thumbnailFileName);
        
        require('fs').writeFileSync(thumbnailPath, Buffer.from(base64Data, 'base64'));
        savedThumbnailPath = '/uploads/' + thumbnailFileName;
        thumbnail = savedThumbnailPath;
    } else {
        thumbnail = `https://picsum.photos/seed/${Date.now()}/640/360`;
    }
    
    db.run(
        'INSERT INTO videos (title, description, thumbnail, video_url, user_id, duration, is_live) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [title, description, thumbnail, '/uploads/' + req.file.filename, req.userId, duration || '0:00', isLive ? 1 : 0],
        function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            res.json({ 
                id: this.lastID, 
                message: 'Video uploaded successfully',
                videoUrl: '/uploads/' + req.file.filename,
                thumbnail
            });
        }
    );
});

app.delete('/api/videos/:id', authenticateToken, (req, res) => {
    const videoId = req.params.id;
    
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    db.get('SELECT user_id, video_url FROM videos WHERE id = ?', [videoId], (err, video) => {
        if (!video || video.user_id !== req.userId) {
            return res.status(403).json({ error: 'Not authorized' });
        }
        
        db.run('DELETE FROM videos WHERE id = ?', [videoId]);
        
        if (video.video_url && fs.existsSync(path.join(__dirname, video.video_url))) {
            fs.unlinkSync(path.join(__dirname, video.video_url));
        }
        
        res.json({ message: 'Video deleted' });
    });
});

app.get('/api/videos/:id/like-status', authenticateToken, (req, res) => {
    const videoId = req.params.id;
    
    if (!req.userId) {
        return res.json({ liked: false, disliked: false });
    }
    
    db.get(
        'SELECT type FROM likes WHERE user_id = ? AND video_id = ?',
        [req.userId, videoId],
        (err, like) => {
            res.json({
                liked: like && like.type === 'like',
                disliked: like && like.type === 'dislike'
            });
        }
    );
});

app.post('/api/videos/:id/like', authenticateToken, async (req, res) => {
    const videoId = req.params.id;
    const { type } = req.body;
    
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    db.get('SELECT * FROM likes WHERE user_id = ? AND video_id = ?', [req.userId, videoId], async (err, existing) => {
        if (existing) {
            if (existing.type === type) {
                db.run('DELETE FROM likes WHERE id = ?', [existing.id]);
                const likes = await getLikesCount(videoId);
                const dislikes = await getDislikesCount(videoId);
                res.json({ message: 'Like removed', liked: false, disliked: false, likes, dislikes });
            } else {
                db.run('UPDATE likes SET type = ? WHERE id = ?', [type, existing.id]);
                const likes = await getLikesCount(videoId);
                const dislikes = await getDislikesCount(videoId);
                res.json({ message: 'Like updated', liked: type === 'like', disliked: type === 'dislike', likes, dislikes });
            }
        } else {
            db.run('INSERT INTO likes (user_id, video_id, type) VALUES (?, ?, ?)', [req.userId, videoId, type]);
            const likes = await getLikesCount(videoId);
            const dislikes = await getDislikesCount(videoId);
            res.json({ message: 'Liked', liked: type === 'like', disliked: type === 'dislike', likes, dislikes });
        }
    });
});

function getLikesCount(videoId) {
    return new Promise(resolve => {
        db.get('SELECT COUNT(*) as count FROM likes WHERE video_id = ? AND type = ?', [videoId, 'like'], (err, row) => {
            resolve(row ? row.count : 0);
        });
    });
}

function getDislikesCount(videoId) {
    return new Promise(resolve => {
        db.get('SELECT COUNT(*) as count FROM likes WHERE video_id = ? AND type = ?', [videoId, 'dislike'], (err, row) => {
            resolve(row ? row.count : 0);
        });
    });
}

app.get('/api/videos/:id/comments', (req, res) => {
    const videoId = req.params.id;
    
    db.all(`
        SELECT c.*, u.username, u.avatar
        FROM comments c
        JOIN users u ON c.user_id = u.id
        WHERE c.video_id = ? AND c.parent_id IS NULL
        ORDER BY c.created_at DESC
    `, [videoId], async (err, comments) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        
        const commentsWithReplies = await Promise.all(comments.map(async (c) => {
            const replies = await new Promise(resolve => {
                db.all(`
                    SELECT c.*, u.username, u.avatar
                    FROM comments c
                    JOIN users u ON c.user_id = u.id
                    WHERE c.parent_id = ?
                    ORDER BY c.created_at ASC
                `, [c.id], (err, replies) => {
                    resolve(replies || []);
                });
            });
            
            return {
                id: c.id,
                user: { id: c.user_id, username: c.username, avatar: c.avatar },
                content: c.content,
                date: formatDate(c.created_at),
                replies: replies.map(r => ({
                    id: r.id,
                    user: { id: r.user_id, username: r.username, avatar: r.avatar },
                    content: r.content,
                    date: formatDate(r.created_at)
                }))
            };
        }));
        
        res.json(commentsWithReplies);
    });
});

app.post('/api/videos/:id/comments', authenticateToken, (req, res) => {
    const videoId = req.params.id;
    const { content, parentId } = req.body;
    
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    if (!content) {
        return res.status(400).json({ error: 'Comment content is required' });
    }
    
    db.run(
        'INSERT INTO comments (video_id, user_id, content, parent_id) VALUES (?, ?, ?, ?)',
        [videoId, req.userId, content, parentId || null],
        function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            
            db.get('SELECT u.username, u.avatar FROM users u WHERE u.id = ?', [req.userId], (err, user) => {
                res.json({
                    id: this.lastID,
                    user: { id: req.userId, username: user.username, avatar: user.avatar },
                    content,
                    date: 'Just now',
                    replies: []
                });
            });
        }
    );
});

// Playlist routes
app.get('/api/playlists', authenticateToken, (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    db.all(`
        SELECT p.*, 
        (SELECT COUNT(*) FROM playlist_videos WHERE playlist_id = p.id) as video_count
        FROM playlists p
        WHERE p.user_id = ?
        ORDER BY p.created_at DESC
    `, [req.userId], (err, playlists) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(playlists);
    });
});

app.post('/api/playlists', authenticateToken, (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    const { name, description, privacy = 'private' } = req.body;
    
    if (!name) {
        return res.status(400).json({ error: 'Playlist name is required' });
    }
    
    db.run(
        'INSERT INTO playlists (name, description, privacy, user_id) VALUES (?, ?, ?, ?)',
        [name, description, privacy, req.userId],
        function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            res.json({ id: this.lastID, name, description, privacy });
        }
    );
});

app.get('/api/playlists/:id', authenticateToken, (req, res) => {
    const playlistId = req.params.id;
    
    db.get('SELECT * FROM playlists WHERE id = ?', [playlistId], (err, playlist) => {
        if (err || !playlist) {
            return res.status(404).json({ error: 'Playlist not found' });
        }
        
        db.all(`
            SELECT v.*, pv.position
            FROM playlist_videos pv
            JOIN videos v ON pv.video_id = v.id
            JOIN users u ON v.user_id = u.id
            WHERE pv.playlist_id = ?
            ORDER BY pv.position
        `, [playlistId], (err, videos) => {
            res.json({
                ...playlist,
                videos: videos.map(v => ({
                    id: v.id,
                    title: v.title,
                    thumbnail: v.thumbnail,
                    duration: v.duration,
                    channel: { name: v.username },
                    views: v.views,
                    date: formatDate(v.created_at)
                }))
            });
        });
    });
});

app.post('/api/playlists/:id/videos', authenticateToken, (req, res) => {
    const playlistId = req.params.id;
    const { videoId } = req.body;
    
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    db.get('SELECT * FROM playlists WHERE id = ? AND user_id = ?', [playlistId, req.userId], (err, playlist) => {
        if (!playlist) {
            return res.status(404).json({ error: 'Playlist not found' });
        }
        
        db.run(
            'INSERT OR IGNORE INTO playlist_videos (playlist_id, video_id, position) VALUES (?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM playlist_videos WHERE playlist_id = ?))',
            [playlistId, videoId, playlistId],
            function(err) {
                res.json({ message: 'Video added to playlist' });
            }
        );
    });
});

// History
app.get('/api/history', authenticateToken, (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    db.all(`
        SELECT v.*, u.username as channel_name, u.avatar as channel_avatar, wv.watched_at as last_watched
        FROM watch_history wv
        JOIN videos v ON wv.video_id = v.id
        JOIN users u ON v.user_id = u.id
        WHERE wv.user_id = ?
        ORDER BY wv.watched_at DESC
        LIMIT 20
    `, [req.userId], (err, videos) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(videos);
    });
});

app.post('/api/history/:videoId', authenticateToken, (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    const videoId = req.params.videoId;
    
    db.run(`
        INSERT OR REPLACE INTO watch_history (user_id, video_id, watched_at)
        VALUES (?, ?, datetime('now'))
    `, [req.userId, videoId], (err) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ message: 'Added to history' });
    });
});

app.delete('/api/history', authenticateToken, (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    db.run('DELETE FROM watch_history WHERE user_id = ?', [req.userId], (err) => {
        res.json({ message: 'History cleared' });
    });
});

app.get('/api/liked-videos', authenticateToken, (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    db.all(`
        SELECT v.*, u.username as channel_name, u.avatar as channel_avatar
        FROM likes l
        JOIN videos v ON l.video_id = v.id
        JOIN users u ON v.user_id = u.id
        WHERE l.user_id = ? AND l.type = 'like'
        ORDER BY l.created_at DESC
    `, [req.userId], (err, videos) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(videos);
    });
});

app.get('/api/my-videos', authenticateToken, (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    db.all(`
        SELECT v.*, u.username as channel_name, u.avatar as channel_avatar
        FROM videos v
        JOIN users u ON v.user_id = u.id
        WHERE v.user_id = ?
        ORDER BY v.created_at DESC
    `, [req.userId], (err, videos) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(videos);
    });
});

// Video streaming
app.get('/api/stream/:id', (req, res) => {
    const videoId = req.params.id;
    
    db.get('SELECT video_url FROM videos WHERE id = ?', [videoId], (err, video) => {
        if (err || !video) {
            return res.status(404).json({ error: 'Video not found' });
        }
        
        const videoPath = path.join(__dirname, video.video_url);
        
        if (!fs.existsSync(videoPath)) {
            return res.status(404).json({ error: 'Video file not found' });
        }
        
        const stat = fs.statSync(videoPath);
        const fileSize = stat.size;
        const range = req.headers.range;
        
        if (range) {
            const parts = range.replace(/bytes=/, "").split("-");
            const start = parseInt(parts[0], 10);
            const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
            const chunksize = (end - start) + 1;
            const file = fs.createReadStream(videoPath, { start, end });
            const head = {
                'Content-Range': `bytes ${start}-${end}/${fileSize}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': chunksize,
                'Content-Type': 'video/mp4',
            };
            res.writeHead(206, head);
            file.pipe(res);
        } else {
            const head = {
                'Content-Length': fileSize,
                'Content-Type': 'video/mp4',
            };
            res.writeHead(200, head);
            fs.createReadStream(videoPath).pipe(res);
        }
    });
});

// Create tables
db.run(`CREATE TABLE IF NOT EXISTS watch_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    video_id INTEGER NOT NULL,
    watched_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (video_id) REFERENCES videos(id),
    UNIQUE(user_id, video_id)
)`);

db.run(`CREATE TABLE IF NOT EXISTS playlists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    privacy TEXT DEFAULT 'private',
    user_id INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
)`);

db.run(`CREATE TABLE IF NOT EXISTS playlist_videos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    playlist_id INTEGER NOT NULL,
    video_id INTEGER NOT NULL,
    position INTEGER DEFAULT 0,
    FOREIGN KEY (playlist_id) REFERENCES playlists(id),
    FOREIGN KEY (video_id) REFERENCES videos(id),
    UNIQUE(playlist_id, video_id)
)`);

db.run(`CREATE TABLE IF NOT EXISTS watch_analytics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    video_id INTEGER NOT NULL,
    watch_time INTEGER DEFAULT 0,
    watched_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (video_id) REFERENCES videos(id)
)`);

db.run(`CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    video_id INTEGER NOT NULL,
    reason TEXT NOT NULL,
    status TEXT DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (video_id) REFERENCES videos(id)
)`);

db.run(`CREATE TABLE IF NOT EXISTS user_settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL UNIQUE,
    theme TEXT DEFAULT 'dark',
    playback_speed TEXT DEFAULT '1',
    autoplay INTEGER DEFAULT 1,
    subtitles INTEGER DEFAULT 0,
    notifications INTEGER DEFAULT 1,
    FOREIGN KEY (user_id) REFERENCES users(id)
)`);

db.run(`CREATE TABLE IF NOT EXISTS live_streams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    stream_key TEXT UNIQUE,
    thumbnail TEXT,
    video_id INTEGER,
    status TEXT DEFAULT 'live',
    viewer_count INTEGER DEFAULT 0,
    started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    ended_at DATETIME,
    FOREIGN KEY (user_id) REFERENCES users(id)
)`);

db.run(`CREATE TABLE IF NOT EXISTS live_chat (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    stream_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    message TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (stream_id) REFERENCES live_streams(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
)`);

// Watch Analytics - Track watch time
app.post('/api/analytics/watch', authenticateToken, (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    const { videoId, watchTime } = req.body;
    
    db.run(
        'INSERT INTO watch_analytics (user_id, video_id, watch_time) VALUES (?, ?, ?)',
        [req.userId, videoId, watchTime || 0],
        function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            res.json({ message: 'Watch time recorded' });
        }
    );
});

// Get user watch analytics
app.get('/api/analytics/user', authenticateToken, (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    // Total watch time
    db.get(
        'SELECT SUM(watch_time) as total_time FROM watch_analytics WHERE user_id = ?',
        [req.userId],
        (err, total) => {
            // Videos watched
            db.get(
                'SELECT COUNT(DISTINCT video_id) as videos_watched FROM watch_analytics WHERE user_id = ?',
                [req.userId],
                (err, videos) => {
                    // Watch time by day (last 7 days)
                    db.all(`
                        SELECT DATE(watched_at) as date, SUM(watch_time) as time
                        FROM watch_analytics
                        WHERE user_id = ? AND watched_at > datetime('now', '-7 days')
                        GROUP BY DATE(watched_at)
                        ORDER BY date
                    `, [req.userId], (err, byDay) => {
                        res.json({
                            totalWatchTime: total?.total_time || 0,
                            videosWatched: videos?.videos_watched || 0,
                            watchTimeByDay: byDay || []
                        });
                    });
                }
            );
        }
    );
});

// Get channel analytics (for video owners)
app.get('/api/analytics/channel', authenticateToken, (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    // Get all videos by user
    db.all('SELECT id, title, views, created_at FROM videos WHERE user_id = ?', [req.userId], (err, videos) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        
        const videoIds = videos.map(v => v.id);
        
        if (videoIds.length === 0) {
            return res.json({
                totalVideos: 0,
                totalViews: 0,
                totalWatchTime: 0,
                topVideos: [],
                subscribers: 0,
                recentVideos: []
            });
        }
        
        const placeholders = videoIds.map(() => '?').join(',');
        
        // Get total likes
        db.get(`SELECT COUNT(*) as likes FROM likes WHERE video_id IN (${placeholders}) AND type = 'like'`, videoIds, (err, likes) => {
            // Get watch analytics
            db.get(`SELECT SUM(watch_time) as watch_time FROM watch_analytics WHERE video_id IN (${placeholders})`, videoIds, (err, watchTime) => {
                // Get subscriber count
                getSubscriberCount(req.userId).then(subscriberCount => {
                    // Top videos by views
                    const topVideos = [...videos].sort((a, b) => b.views - a.views).slice(0, 5);
                    
                    res.json({
                        totalVideos: videos.length,
                        totalViews: videos.reduce((sum, v) => sum + v.views, 0),
                        totalWatchTime: watchTime?.watch_time || 0,
                        totalLikes: likes?.likes || 0,
                        subscribers: subscriberCount,
                        topVideos: topVideos.map(v => ({
                            id: v.id,
                            title: v.title,
                            views: v.views,
                            date: formatDate(v.created_at)
                        })),
                        recentVideos: videos.slice(0, 5).map(v => ({
                            id: v.id,
                            title: v.title,
                            views: v.views,
                            date: formatDate(v.created_at)
                        }))
                    });
                });
            });
        });
    });
});

// Report Video
app.post('/api/reports', authenticateToken, (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    const { videoId, reason } = req.body;
    
    if (!videoId || !reason) {
        return res.status(400).json({ error: 'Video ID and reason are required' });
    }
    
    db.run(
        'INSERT INTO reports (user_id, video_id, reason) VALUES (?, ?, ?)',
        [req.userId, videoId, reason],
        function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            res.json({ message: 'Report submitted' });
        }
    );
});

// Get user reports
app.get('/api/reports', authenticateToken, (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    db.all(`
        SELECT r.*, v.title as video_title
        FROM reports r
        JOIN videos v ON r.video_id = v.id
        WHERE r.user_id = ?
        ORDER BY r.created_at DESC
    `, [req.userId], (err, reports) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(reports);
    });
});

// Update user profile
app.put('/api/profile', authenticateToken, upload.single('avatar'), (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    const { username, email } = req.body;
    let avatar = null;
    
    if (req.file) {
        avatar = '/uploads/' + req.file.filename;
    }
    
    let query = 'UPDATE users SET ';
    let params = [];
    
    if (username) {
        query += 'username = ?, ';
        params.push(username);
    }
    if (email) {
        query += 'email = ?, ';
        params.push(email);
    }
    if (avatar) {
        query += 'avatar = ?, ';
        params.push(avatar);
    }
    
    if (params.length === 0) {
        return res.status(400).json({ error: 'No fields to update' });
    }
    
    query = query.slice(0, -2) + ' WHERE id = ?';
    params.push(req.userId);
    
    db.run(query, params, function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        
        db.get('SELECT id, username, email, avatar, channel_description, banner FROM users WHERE id = ?', [req.userId], (err, user) => {
            res.json(user);
        });
    });
});

// Update channel settings
app.put('/api/channel', authenticateToken, upload.fields([{ name: 'banner', maxCount: 1 }, { name: 'channelAvatar', maxCount: 1 }]), (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    const { channelDescription, channelAvatarBase64 } = req.body;
    let banner = null;
    let channelAvatar = null;
    
    // Handle file uploads
    if (req.files) {
        if (req.files.banner && req.files.banner[0]) {
            banner = '/uploads/' + req.files.banner[0].filename;
        }
        if (req.files.channelAvatar && req.files.channelAvatar[0]) {
            channelAvatar = '/uploads/' + req.files.channelAvatar[0].filename;
        }
    }
    
    // Handle base64 avatar
    if (channelAvatarBase64 && channelAvatarBase64.startsWith('data:')) {
        const base64Data = channelAvatarBase64.replace(/^data:image\/\w+;base64,/, '');
        const avatarFileName = `avatar_${Date.now()}.jpg`;
        const avatarPath = path.join(__dirname, 'uploads', avatarFileName);
        require('fs').writeFileSync(avatarPath, Buffer.from(base64Data, 'base64'));
        channelAvatar = '/uploads/' + avatarFileName;
    }
    
    let query = 'UPDATE users SET ';
    let params = [];
    
    if (channelDescription !== undefined) {
        query += 'channel_description = ?, ';
        params.push(channelDescription);
    }
    if (banner) {
        query += 'banner = ?, ';
        params.push(banner);
    }
    if (channelAvatar) {
        query += 'avatar = ?, ';
        params.push(channelAvatar);
    }
    
    if (params.length === 0) {
        return res.status(400).json({ error: 'No fields to update' });
    }
    
    query = query.slice(0, -2) + ' WHERE id = ?';
    params.push(req.userId);
    
    db.run(query, params, function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        
        db.get('SELECT id, username, email, avatar, channel_description, banner FROM users WHERE id = ?', [req.userId], (err, user) => {
            res.json(user);
        });
    });
});

// Get user settings
app.get('/api/settings', authenticateToken, (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    db.get('SELECT * FROM user_settings WHERE user_id = ?', [req.userId], (err, settings) => {
        if (!settings) {
            // Create default settings
            db.run('INSERT INTO user_settings (user_id) VALUES (?)', [req.userId]);
            settings = {
                user_id: req.userId,
                theme: 'dark',
                playbackSpeed: '1',
                autoplay: true,
                subtitles: false,
                notifications: true
            };
        }
        res.json(settings);
    });
});

// Update user settings
app.put('/api/settings', authenticateToken, (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    const { theme, playbackSpeed, autoplay, subtitles, notifications } = req.body;
    
    db.run(`
        INSERT OR REPLACE INTO user_settings (user_id, theme, playback_speed, autoplay, subtitles, notifications)
        VALUES (?, ?, ?, ?, ?, ?)
    `, [req.userId, theme || 'dark', playbackSpeed || '1', autoplay ? 1 : 0, subtitles ? 1 : 0, notifications ? 1 : 0], function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ message: 'Settings updated' });
    });
});

// Get all videos with filters
app.get('/api/all-videos', (req, res) => {
    const { sort = 'date', category, limit = 100 } = req.query;
    
    let query = `
        SELECT v.*, u.username as channel_name, u.avatar as channel_avatar
        FROM videos v
        JOIN users u ON v.user_id = u.id
        WHERE 1=1
    `;
    
    if (category && category !== 'all') {
        query += ` AND (v.title LIKE '%${category}%' OR v.description LIKE '%${category}%')`;
    }
    
    if (sort === 'views') {
        query += ' ORDER BY v.views DESC';
    } else if (sort === 'likes') {
        query += ' ORDER BY v.likes DESC';
    } else {
        query += ' ORDER BY v.created_at DESC';
    }
    
    query += ` LIMIT ${parseInt(limit)}`;
    
    db.all(query, [], (err, videos) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(videos);
    });
});

// Live Stream Routes
app.post('/api/live/start', authenticateToken, (req, res) => {
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    const { title, description } = req.body;
    
    if (!title) {
        return res.status(400).json({ error: 'Title is required' });
    }
    
    const streamKey = uuidv4();
    const thumbnail = `https://picsum.photos/seed/${Date.now()}/640/360`;
    
    db.run(
        'INSERT INTO live_streams (user_id, title, description, stream_key, thumbnail, status) VALUES (?, ?, ?, ?, ?, ?)',
        [req.userId, title, description || '', streamKey, thumbnail, 'live'],
        function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            res.json({
                id: this.lastID,
                title,
                description,
                streamKey,
                streamUrl: `/api/live/stream/${this.lastID}`,
                thumbnail,
                status: 'live'
            });
        }
    );
});

app.get('/api/live/:id', (req, res) => {
    const streamId = req.params.id;
    
    db.get(`
        SELECT ls.*, u.username as channel_name, u.avatar as channel_avatar
        FROM live_streams ls
        JOIN users u ON ls.user_id = u.id
        WHERE ls.id = ? AND ls.status = 'live'
    `, [streamId], (err, stream) => {
        if (err || !stream) {
            return res.status(404).json({ error: 'Live stream not found' });
        }
        
        res.json({
            id: stream.id,
            title: stream.title,
            description: stream.description,
            thumbnail: stream.thumbnail,
            channel: {
                id: stream.user_id,
                name: stream.channel_name,
                avatar: stream.channel_avatar
            },
            status: stream.status,
            viewerCount: stream.viewer_count || 0,
            startedAt: stream.started_at
        });
    });
});

app.post('/api/live/:id/view', (req, res) => {
    const streamId = req.params.id;
    
    db.run('UPDATE live_streams SET viewer_count = viewer_count + 1 WHERE id = ?', [streamId], (err) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ message: 'Viewer counted' });
    });
});

app.delete('/api/live/:id/end', authenticateToken, (req, res) => {
    const streamId = req.params.id;
    
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    db.get('SELECT * FROM live_streams WHERE id = ? AND user_id = ?', [streamId, req.userId], (err, stream) => {
        if (!stream) {
            return res.status(404).json({ error: 'Stream not found' });
        }
        
        db.run('UPDATE live_streams SET status = ? WHERE id = ?', ['ended', streamId], (err) => {
            res.json({ message: 'Stream ended' });
        });
    });
});

app.get('/api/live/:id/chat', (req, res) => {
    const streamId = req.params.id;
    const { limit = 50 } = req.query;
    
    db.all(`
        SELECT lc.*, u.username, u.avatar
        FROM live_chat lc
        JOIN users u ON lc.user_id = u.id
        WHERE lc.stream_id = ?
        ORDER BY lc.created_at DESC
        LIMIT ?
    `, [streamId, parseInt(limit)], (err, messages) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(messages.map(m => ({
            id: m.id,
            user: { id: m.user_id, username: m.username, avatar: m.avatar },
            message: m.message,
            timestamp: m.created_at
        })));
    });
});

app.post('/api/live/:id/chat', authenticateToken, (req, res) => {
    const streamId = req.params.id;
    
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    const { message } = req.body;
    
    if (!message) {
        return res.status(400).json({ error: 'Message is required' });
    }
    
    db.run(
        'INSERT INTO live_chat (stream_id, user_id, message) VALUES (?, ?, ?)',
        [streamId, req.userId, message],
        function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            
            db.get('SELECT u.username, u.avatar FROM users u WHERE u.id = ?', [req.userId], (err, user) => {
                res.json({
                    id: this.lastID,
                    user: { id: req.userId, username: user.username, avatar: user.avatar },
                    message,
                    timestamp: new Date().toISOString()
                });
            });
        }
    );
});

app.get('/api/live', (req, res) => {
    db.all(`
        SELECT ls.*, u.username as channel_name, u.avatar as channel_avatar
        FROM live_streams ls
        JOIN users u ON ls.user_id = u.id
        WHERE ls.status = 'live'
        ORDER BY ls.started_at DESC
    `, [], (err, streams) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(streams.map(s => ({
            id: s.id,
            title: s.title,
            description: s.description,
            thumbnail: s.thumbnail,
            channel: {
                id: s.user_id,
                name: s.channel_name,
                avatar: s.channel_avatar
            },
            viewerCount: s.viewer_count || 0,
            status: s.status,
            startedAt: s.started_at
        })));
    });
});

app.put('/api/live/:id/video', authenticateToken, (req, res) => {
    const streamId = req.params.id;
    const { videoId } = req.body;
    
    if (!req.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    db.get('SELECT * FROM live_streams WHERE id = ? AND user_id = ?', [streamId, req.userId], (err, stream) => {
        if (!stream) {
            return res.status(404).json({ error: 'Stream not found' });
        }
        
        db.run('UPDATE live_streams SET video_id = ? WHERE id = ?', [videoId, streamId], (err) => {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            res.json({ message: 'Video linked to stream' });
        });
    });
});

app.get('/api/live/:id/video', (req, res) => {
    const streamId = req.params.id;
    
    db.get('SELECT video_id FROM live_streams WHERE id = ?', [streamId], (err, stream) => {
        if (err || !stream || !stream.video_id) {
            return res.status(404).json({ error: 'No video found' });
        }
        
        db.get('SELECT id, title, video_url, thumbnail FROM videos WHERE id = ?', [stream.video_id], (err, video) => {
            if (err || !video) {
                return res.status(404).json({ error: 'Video not found' });
            }
            res.json(video);
        });
    });
});

function formatDate(date) {
    const now = new Date();
    const diff = now - new Date(date);
    const seconds = Math.floor(diff / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);
    const months = Math.floor(days / 30);
    const years = Math.floor(days / 365);
    
    if (years > 0) return `${years} year${years > 1 ? 's' : ''} ago`;
    if (months > 0) return `${months} month${months > 1 ? 's' : ''} ago`;
    if (days > 0) return `${days} day${days > 1 ? 's' : ''} ago`;
    if (hours > 0) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
    if (minutes > 0) return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
    return 'Just now';
}

if (!fs.existsSync(path.join(__dirname, 'uploads'))) {
    fs.mkdirSync(path.join(__dirname, 'uploads'));
}

initDatabase();

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
