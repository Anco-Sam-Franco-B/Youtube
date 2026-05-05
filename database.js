const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'youtube.db');
const db = new sqlite3.Database(dbPath);

function initDatabase() {
    db.serialize(() => {
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            avatar TEXT DEFAULT 'U',
            channel_description TEXT DEFAULT '',
            banner TEXT DEFAULT '',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS videos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            description TEXT,
            thumbnail TEXT,
            video_url TEXT NOT NULL,
            user_id INTEGER NOT NULL,
            views INTEGER DEFAULT 0,
            duration TEXT,
            is_live INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS comments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            video_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            content TEXT NOT NULL,
            parent_id INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (video_id) REFERENCES videos(id),
            FOREIGN KEY (user_id) REFERENCES users(id)
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS subscriptions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            subscriber_id INTEGER NOT NULL,
            channel_id INTEGER NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (subscriber_id) REFERENCES users(id),
            FOREIGN KEY (channel_id) REFERENCES users(id),
            UNIQUE(subscriber_id, channel_id)
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS likes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            video_id INTEGER NOT NULL,
            type TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id),
            FOREIGN KEY (video_id) REFERENCES videos(id),
            UNIQUE(user_id, video_id)
        )`);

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

        console.log('Database initialized successfully');
        seedData();
    });
}

function seedData() {
    db.get("SELECT COUNT(*) as count FROM users", (err, row) => {
        if (row.count === 0) {
            const bcrypt = require('bcryptjs');
            const hashedPassword = bcrypt.hashSync('password123', 10);

            const users = [
                ['CodeMaster', 'codemaster@example.com', hashedPassword, 'C', 'Learn programming with CodeMaster'],
                ['Tech Trends', 'techtrends@example.com', hashedPassword, 'T', 'Stay updated with latest tech'],
                ['LoFi Beats', 'lofibits@example.com', hashedPassword, 'L', 'Relaxing music for studying'],
                ['Web Dev', 'webdev@example.com', hashedPassword, 'W', 'Web development tutorials'],
                ['AI Explorer', 'aiexplorer@example.com', hashedPassword, 'A', 'Exploring artificial intelligence'],
                ['Gaming Pro', 'gamingpro@example.com', hashedPassword, 'G', 'Pro gaming content'],
                ['Sports Central', 'sportscentral@example.com', hashedPassword, 'S', 'All sports news'],
                ['News Daily', 'newsdaily@example.com', hashedPassword, 'N', 'Daily news updates']
            ];

            const insertUser = `INSERT INTO users (username, email, password, avatar, channel_description) VALUES (?, ?, ?, ?, ?)`;
            
            users.forEach(user => {
                db.run(insertUser, user);
            });

            setTimeout(() => {
                const videos = [
                    ['Building a YouTube Clone with HTML & CSS', 'Learn how to build a YouTube clone from scratch using HTML, CSS, and JavaScript.', 'https://picsum.photos/seed/yt1/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 1, 1200000, '15:32'],
                    ['Top 10 Programming Languages in 2026', 'Discover the most popular programming languages of 2026.', 'https://picsum.photos/seed/yt2/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 2, 890000, '22:15'],
                    ['Relaxing Music for Programming', 'The ultimate relaxing lo-fi beats for your programming sessions.', 'https://picsum.photos/seed/yt3/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 3, 5400000, '10:00:00'],
                    ['React vs Vue vs Angular', 'A comprehensive comparison of the three most popular JavaScript frameworks.', 'https://picsum.photos/seed/yt4/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 4, 2100000, '18:45'],
                    ['Building a REST API from Scratch', 'Learn how to build a production-ready REST API.', 'https://picsum.photos/seed/yt5/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 1, 456000, '45:20'],
                    ['CSS Grid vs Flexbox', 'Master CSS Grid and Flexbox with this complete guide.', 'https://picsum.photos/seed/yt6/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 2, 1800000, '12:30'],
                    ['Python Machine Learning Tutorial', 'Complete machine learning tutorial using Python.', 'https://picsum.photos/seed/yt7/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 5, 3200000, '1:30:00'],
                    ['VS Code Tips and Tricks 2026', 'Boost your productivity with these essential VS Code tips.', 'https://picsum.photos/seed/yt8/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 4, 720000, '20:00'],
                    ['How I Built a $1M Startup', 'The complete story of how I built a successful startup.', 'https://picsum.photos/seed/yt9/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 5, 4500000, '35:15'],
                    ['Docker & Kubernetes Complete Guide', 'Master containerization with Docker and Kubernetes.', 'https://picsum.photos/seed/yt10/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 1, 980000, '2:15:00'],
                    ['TypeScript Deep Dive', 'Advanced TypeScript concepts including generics and decorators.', 'https://picsum.photos/seed/yt11/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 2, 650000, '55:00'],
                    ['Web Security Fundamentals', 'Learn about OWASP Top 10 and how to secure your web apps.', 'https://picsum.photos/seed/yt12/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 4, 1100000, '40:30'],
                    ['JavaScript Crash Course', 'Learn JavaScript from scratch in this comprehensive tutorial.', 'https://picsum.photos/seed/yt13/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 1, 2500000, '1:45:00'],
                    ['Node.js Express Tutorial', 'Build server-side applications with Node.js and Express.', 'https://picsum.photos/seed/yt14/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 4, 890000, '1:20:00'],
                    ['MongoDB Complete Guide', 'Everything you need to know about MongoDB.', 'https://picsum.photos/seed/yt15/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 1, 670000, '50:00'],
                    ['React Hooks Tutorial', 'Master React Hooks with practical examples.', 'https://picsum.photos/seed/yt16/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 4, 1200000, '35:00'],
                    ['Next.js Full Course', 'Build production-ready apps with Next.js.', 'https://picsum.photos/seed/yt17/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 2, 980000, '2:00:00'],
                    ['Git & GitHub Tutorial', 'Learn version control with Git and GitHub.', 'https://picsum.photos/seed/yt18/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 1, 1500000, '45:00'],
                    ['AWS for Beginners', 'Get started with Amazon Web Services.', 'https://picsum.photos/seed/yt19/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 2, 780000, '1:15:00'],
                    ['UI/UX Design Principles', 'Learn the fundamentals of UI/UX design.', 'https://picsum.photos/seed/yt20/640/360', 'https://www.w3schools.com/html/mov_bbb.mp4', 3, 560000, '30:00']
                ];

                const insertVideo = `INSERT INTO videos (title, description, thumbnail, video_url, user_id, views, duration) VALUES (?, ?, ?, ?, ?, ?, ?)`;
                
                videos.forEach(video => {
                    db.run(insertVideo, video);
                });

                setTimeout(() => {
                    const comments = [
                        [1, 1, 'Great tutorial! Really helped me understand the concepts.'],
                        [1, 2, 'Can you make a part 2 covering more advanced topics?'],
                        [1, 3, "I've been coding for 5 years and still learned something new!"],
                        [2, 4, 'Great content as always!'],
                        [2, 5, 'Very informative, thanks for sharing!'],
                        [3, 1, 'Perfect for studying, love this channel!'],
                        [4, 2, 'Finally I understand the difference!'],
                        [5, 3, "Best API tutorial I've found"]
                    ];

                    const insertComment = `INSERT INTO comments (video_id, user_id, content) VALUES (?, ?, ?)`;
                    comments.forEach(comment => {
                        db.run(insertComment, comment);
                    });

                    console.log('Seed data added successfully');
                }, 500);
            }, 500);
        }
    });
}

module.exports = { db, initDatabase };
