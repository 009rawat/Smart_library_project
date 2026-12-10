const express = require("express");
const cors = require("cors");
const Database = require("better-sqlite3");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs");

const app = express();
const PORT = 5001;

// ================= MIDDLEWARE =================

app.use(cors());
app.use(express.json({ limit: "6mb" }));

// ================= DATABASE =================

const db = new Database(
  path.join(__dirname, "library.db")
);

// Book cover images are stored locally; only generated filenames are saved in SQLite.
const coverDirectory = path.join(__dirname, "uploads", "book-covers");
fs.mkdirSync(coverDirectory, { recursive: true });
app.use("/api/book-covers/files", express.static(coverDirectory, {
  fallthrough: false,
  maxAge: "7d",
  setHeaders: (res) => res.setHeader("X-Content-Type-Options", "nosniff"),
}));

db.pragma("foreign_keys = ON");

// ================= CREATE TABLES =================

db.exec(`
  CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    author TEXT NOT NULL,
    status TEXT DEFAULT 'Available'
  );

  CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS issues (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id TEXT NOT NULL,
    book_id INTEGER NOT NULL,
    issue_date TEXT NOT NULL,
    due_date TEXT NOT NULL,
    return_date TEXT,
    FOREIGN KEY(student_id) REFERENCES students(id),
    FOREIGN KEY(book_id) REFERENCES books(id)
  );
`);

// Student registration date migration. Existing rows remain NULL because their
// original registration date cannot be reconstructed reliably.
const registrationStudentColumns = db.prepare("PRAGMA table_info(students)").all();
if (!registrationStudentColumns.some((column) => column.name === "registration_date")) {
  db.exec("ALTER TABLE students ADD COLUMN registration_date TEXT");
}

// Multi-copy inventory migration: old titles start with one physical copy.
const bookColumns = db.prepare("PRAGMA table_info(books)").all();
if (!bookColumns.some((column) => column.name === "total_copies")) {
  db.exec("ALTER TABLE books ADD COLUMN total_copies INTEGER NOT NULL DEFAULT 1");
}
if (!bookColumns.some((column) => column.name === "cover_image")) {
  db.exec("ALTER TABLE books ADD COLUMN cover_image TEXT");
}

// ================= FINE PAYMENT MIGRATION =================

// Add column safely without deleting existing records.

const issueColumns = db.prepare(
  "PRAGMA table_info(issues)"
).all();

if (!issueColumns.some((column) => column.name === "fine_paid")) {
  db.exec(`
    ALTER TABLE issues
    ADD COLUMN fine_paid INTEGER NOT NULL DEFAULT 0
  `);
}

// ================= PARTIAL FINE PAYMENT MIGRATION =================

// Keep all existing issue records. Store each payment separately so that
// a student can pay a fine in multiple instalments.
db.exec(`
  CREATE TABLE IF NOT EXISTS fine_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    issue_id INTEGER NOT NULL,
    amount REAL NOT NULL CHECK(amount > 0),
    payment_date TEXT NOT NULL,
    FOREIGN KEY(issue_id) REFERENCES issues(id)
  );
`);

// Move older fully-paid fines into the payment ledger once.
const oldPaidIssues = db.prepare(`
  SELECT i.id, i.due_date, i.return_date
  FROM issues i
  WHERE i.fine_paid = 1
    AND i.return_date IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM fine_payments p WHERE p.issue_id = i.id
    )
`).all();

const migrateOldPayments = db.transaction(() => {
  const insert = db.prepare(`
    INSERT INTO fine_payments (issue_id, amount, payment_date)
    VALUES (?, ?, ?)
  `);

  for (const issue of oldPaidIssues) {
    const lateDays = Math.max(
      0,
      Math.floor((Date.parse(issue.return_date + 'T00:00:00Z') -
        Date.parse(issue.due_date + 'T00:00:00Z')) / 86400000)
    );
    const fine = lateDays * 5;
    if (fine > 0) insert.run(issue.id, fine, issue.return_date);
  }
});
migrateOldPayments();

// ================= SMART LIBRARY ADDITIONS =================
// Non-destructive tables and column migration. Existing books, students,
// issues and fine-payment records are left untouched.
const studentColumns = db.prepare("PRAGMA table_info(students)").all();
if (!studentColumns.some((column) => column.name === "is_active")) {
  db.exec("ALTER TABLE students ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1");
}

for (const [column, definition] of [
  ["membership_type", "TEXT NOT NULL DEFAULT 'Standard'"],
  ["membership_start", "TEXT"],
  ["membership_end", "TEXT"],
]) {
  if (!studentColumns.some((item) => item.name === column)) {
    db.exec(`ALTER TABLE students ADD COLUMN ${column} ${definition}`);
  }
}

db.exec(`
  CREATE TABLE IF NOT EXISTS book_reservations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id TEXT NOT NULL,
    book_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'Waiting',
    reserved_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(student_id) REFERENCES students(id),
    FOREIGN KEY(book_id) REFERENCES books(id)
  );
  CREATE TABLE IF NOT EXISTS book_ratings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id INTEGER NOT NULL,
    student_id TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(book_id, student_id),
    FOREIGN KEY(book_id) REFERENCES books(id),
    FOREIGN KEY(student_id) REFERENCES students(id)
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS seats (
    id INTEGER PRIMARY KEY
  );
  CREATE TABLE IF NOT EXISTS seat_allocations (
    student_id TEXT PRIMARY KEY,
    seat_id INTEGER NOT NULL UNIQUE,
    allocated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(student_id) REFERENCES students(id),
    FOREIGN KEY(seat_id) REFERENCES seats(id)
  );
  CREATE TABLE IF NOT EXISTS activity_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);
const addDefaultSeats = db.prepare("INSERT OR IGNORE INTO seats (id) VALUES (?)");
const seedSeats = db.transaction(() => {
  for (let seat = 1; seat <= 20; seat += 1) addDefaultSeats.run(seat);
});
seedSeats();

function logActivity(message) {
  if (message && String(message).trim()) {
    db.prepare("INSERT INTO activity_log (message) VALUES (?)").run(String(message).trim());
  }
}

// ================= SECURE ADMIN AUTH =================
db.exec(`
  CREATE TABLE IF NOT EXISTS admin_users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS admin_sessions (
    token_hash TEXT PRIMARY KEY,
    admin_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    FOREIGN KEY(admin_id) REFERENCES admin_users(id) ON DELETE CASCADE
  );
`);

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}
function safeEqual(a, b) {
  const aa = Buffer.from(a, "hex"); const bb = Buffer.from(b, "hex");
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}
function hashToken(token) { return crypto.createHash("sha256").update(token).digest("hex"); }

// One-time recovery code is generated on backend startup and printed only
// in the local backend terminal. It is not stored in the database.
let adminRecoveryCode = db.prepare("SELECT COUNT(*) AS count FROM admin_users").get().count > 0
  ? crypto.randomBytes(6).toString("hex").toUpperCase()
  : null;

app.get("/api/auth/status", (req, res) => {
  res.json({ needsSetup: db.prepare("SELECT COUNT(*) AS count FROM admin_users").get().count === 0 });
});
app.post("/api/auth/setup", (req, res) => {
  try {
    if (db.prepare("SELECT COUNT(*) AS count FROM admin_users").get().count !== 0) return res.status(403).json({ error: "Admin account is already configured." });
    const username = String(req.body.username || "").trim(); const password = String(req.body.password || "");
    if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(username)) return res.status(400).json({ error: "Username must be 3–30 characters (letters, numbers, ., _, -)." });
    if (password.length < 5) return res.status(400).json({ error: "Password must contain at least 5 characters." });
    const salt = crypto.randomBytes(16).toString("hex");
    db.prepare("INSERT INTO admin_users (username, password_hash, password_salt) VALUES (?, ?, ?)").run(username, hashPassword(password, salt), salt);
    res.status(201).json({ message: "Admin account created. Please log in." });
  } catch (error) { res.status(400).json({ error: error.message }); }
});
app.post("/api/auth/recover", (req, res) => {
  try {
    const code = String(req.body.recoveryCode || "").trim().toUpperCase();
    const username = String(req.body.username || "rawat").trim();
    const password = String(req.body.password || "");

    if (!adminRecoveryCode) {
      return res.status(403).json({ error: "Recovery is unavailable. Restart the backend and use the recovery code shown in its terminal." });
    }
    const supplied = Buffer.from(code);
    const expected = Buffer.from(adminRecoveryCode);
    if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) {
      return res.status(403).json({ error: "Invalid recovery code." });
    }
    if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(username)) {
      return res.status(400).json({ error: "Username must be 3–30 characters (letters, numbers, ., _, -)." });
    }
    if (password.length < 5) {
      return res.status(400).json({ error: "Password must contain at least 5 characters." });
    }

    const admin = db.prepare("SELECT id FROM admin_users ORDER BY id LIMIT 1").get();
    if (!admin) return res.status(404).json({ error: "No admin account was found." });

    const salt = crypto.randomBytes(16).toString("hex");
    db.prepare("UPDATE admin_users SET username = ?, password_hash = ?, password_salt = ? WHERE id = ?")
      .run(username, hashPassword(password, salt), salt, admin.id);
    db.prepare("DELETE FROM admin_sessions").run();
    adminRecoveryCode = null;

    res.json({ message: "Admin credentials reset successfully. Please log in." });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post("/api/auth/login", (req, res) => {
  const username = String(req.body.username || "").trim(); const password = String(req.body.password || "");
  const admin = db.prepare("SELECT * FROM admin_users WHERE username = ?").get(username);
  if (!admin || !safeEqual(hashPassword(password, admin.password_salt), admin.password_hash)) return res.status(401).json({ error: "Invalid username or password." });
  const token = crypto.randomBytes(32).toString("hex"); const expiresAt = Date.now() + 12 * 60 * 60 * 1000;
  db.prepare("INSERT INTO admin_sessions (token_hash, admin_id, expires_at) VALUES (?, ?, ?)").run(hashToken(token), admin.id, expiresAt);
  res.json({ token, username: admin.username, expiresAt });
});
app.get("/api/auth/me", (req, res) => {
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "Not authenticated." });
  const session = db.prepare("SELECT a.username, s.expires_at AS expiresAt FROM admin_sessions s JOIN admin_users a ON a.id=s.admin_id WHERE s.token_hash=?").get(hashToken(token));
  if (!session || session.expiresAt < Date.now()) return res.status(401).json({ error: "Session expired." });
  res.json({ username: session.username, expiresAt: session.expiresAt });
});
app.post("/api/auth/logout", (req, res) => {
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (token) db.prepare("DELETE FROM admin_sessions WHERE token_hash=?").run(hashToken(token));
  res.json({ message: "Logged out." });
});

// Protect every library-data endpoint. Only the auth endpoints above are public.
app.use("/api", (req, res, next) => {
  if (req.path.startsWith("/auth/")) return next();
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "Please log in to continue." });
  const session = db.prepare("SELECT admin_id, expires_at FROM admin_sessions WHERE token_hash=?").get(hashToken(token));
  if (!session || session.expires_at < Date.now()) {
    if (session) db.prepare("DELETE FROM admin_sessions WHERE token_hash=?").run(hashToken(token));
    return res.status(401).json({ error: "Session expired. Please log in again." });
  }
  next();
});

// ================= SAMPLE BOOKS =================

const bookCount = db.prepare(
  "SELECT COUNT(*) AS count FROM books"
).get().count;

if (bookCount === 0) {
  const insertBook = db.prepare(`
    INSERT INTO books (name, author, status)
    VALUES (?, ?, 'Available')
  `);

  const sampleBooks = [
    ["The Alchemist", "Paulo Coelho"],
    ["Atomic Habits", "James Clear"],
    ["Rich Dad Poor Dad", "Robert Kiyosaki"],
    ["Wings of Fire", "A. P. J. Abdul Kalam"],
    ["The Psychology of Money", "Morgan Housel"]
  ];

  const insertSamples = db.transaction(() => {
    sampleBooks.forEach((book) => {
      insertBook.run(book[0], book[1]);
    });
  });

  insertSamples();
}

// Add an expanded starter catalogue without touching existing books.
// Each newly-added title starts with two physical copies; reruns do not duplicate them.
const expandedCatalogue = [
  ["Clean Code", "Robert C. Martin"],
  ["The Pragmatic Programmer", "David Thomas & Andrew Hunt"],
  ["Introduction to Algorithms", "Thomas H. Cormen"],
  ["Database System Concepts", "Abraham Silberschatz"],
  ["Operating System Concepts", "Abraham Silberschatz"],
  ["Computer Networks", "Andrew S. Tanenbaum"],
  ["Computer Organization and Design", "David A. Patterson"],
  ["Artificial Intelligence: A Modern Approach", "Stuart Russell"],
  ["Python Crash Course", "Eric Matthes"],
  ["Head First Java", "Kathy Sierra"],
  ["The Lean Startup", "Eric Ries"],
  ["Deep Work", "Cal Newport"],
  ["Ikigai", "Héctor García & Francesc Miralles"],
  ["The Power of Habit", "Charles Duhigg"],
  ["Think and Grow Rich", "Napoleon Hill"],
  ["Sapiens", "Yuval Noah Harari"],
  ["The Guide", "R. K. Narayan"],
  ["Train to Pakistan", "Khushwant Singh"],
  ["A Brief History of Time", "Stephen Hawking"],
  ["The Fault in Our Stars", "John Green"]
];
const addCatalogueBook = db.prepare(`
  INSERT INTO books (name, author, status, total_copies)
  SELECT ?, ?, 'Available', 2
  WHERE NOT EXISTS (SELECT 1 FROM books WHERE lower(name)=lower(?) AND lower(author)=lower(?))
`);
const addExpandedCatalogue = db.transaction(() => {
  for (const [name, author] of expandedCatalogue) {
    addCatalogueBook.run(name, author, name, author);
  }
});
addExpandedCatalogue();

// ================= HELPER FUNCTIONS =================

function saveBookCover(dataUrl) {
  if (!dataUrl) return null;
  if (typeof dataUrl !== "string" || dataUrl.length > 5_000_000) {
    throw new Error("Cover image is too large. Choose an image under 3.5 MB.");
  }
  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) throw new Error("Use a JPG, PNG or WebP image only.");
  const extension = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], "base64");
  if (!buffer.length || buffer.length > 3_500_000) throw new Error("Cover image must be smaller than 3.5 MB.");
  const signatures = {
    jpg: buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
    png: buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])),
    webp: buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP",
  };
  if (!signatures[extension]) throw new Error("The selected file is not a valid image.");
  const filename = `${crypto.randomBytes(16).toString("hex")}.${extension}`;
  fs.writeFileSync(path.join(coverDirectory, filename), buffer, { flag: "wx" });
  return `/api/book-covers/files/${filename}`;
}

function normalizeBookText(value) {
  return String(value || "").toLowerCase()
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

function titleMatchScore(candidateTitle, wantedTitle) {
  const candidate = normalizeBookText(candidateTitle);
  const wanted = normalizeBookText(wantedTitle);
  if (!candidate || !wanted) return 0;
  if (candidate === wanted) return 100;
  if (candidate.startsWith(wanted) || wanted.startsWith(candidate)) return 75;
  const wantedWords = new Set(wanted.split(" "));
  const candidateWords = new Set(candidate.split(" "));
  const overlap = [...wantedWords].filter((word) => candidateWords.has(word)).length;
  return Math.round((overlap / Math.max(wantedWords.size, 1)) * 60);
}

async function downloadCoverAsDataUrl(imageUrl) {
  const safeUrl = new URL(imageUrl);
  if (safeUrl.protocol !== "https:" || !["books.google.com", "books.googleusercontent.com", "covers.openlibrary.org"].includes(safeUrl.hostname)) {
    throw new Error("The cover provider returned an unsupported image URL.");
  }
  const response = await fetch(safeUrl, {
    redirect: "follow",
    signal: AbortSignal.timeout(12000),
    headers: { "User-Agent": "SmartLibrary/1.0 book-cover-fetcher" },
  });
  if (!response.ok) throw new Error("The cover image could not be downloaded.");
  const contentType = (response.headers.get("content-type") || "").split(";")[0].toLowerCase();
  const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
  if (!allowedTypes.has(contentType)) throw new Error("The online service did not return a supported image.");
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length < 1000 || buffer.length > 3_500_000) throw new Error("The online cover has an invalid size.");
  const valid = contentType === "image/jpeg"
    ? buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
    : contentType === "image/png"
      ? buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
      : buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
  if (!valid) throw new Error("The online service returned an invalid image file.");
  return `data:${contentType};base64,${buffer.toString("base64")}`;
}

async function findBookCover(title, author = "") {
  const query = String(title || "").trim();
  const authorQuery = String(author || "").trim();
  if (!query) throw new Error("Enter a book title first.");

  // Provider 1: Google Books. Search title + author first to avoid unrelated editions.
  const googleQueries = [
    [query, authorQuery].filter(Boolean).join(" "),
    query,
  ];
  for (const googleQuery of [...new Set(googleQueries)]) {
    try {
      const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(googleQuery)}&maxResults=20&printType=books`;
      const response = await fetch(url, { signal: AbortSignal.timeout(9000) });
      if (!response.ok) continue;
      const data = await response.json();
      const candidates = (data.items || []).map((item) => {
        const info = item.volumeInfo || {};
        const image = info.imageLinks?.extraLarge || info.imageLinks?.large || info.imageLinks?.medium || info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail;
        const titleScore = titleMatchScore(info.title, query);
        const authors = (info.authors || []).join(" ");
        const authorScore = authorQuery ? titleMatchScore(authors, authorQuery) : 0;
        return { title: info.title || query, image, score: titleScore + (authorQuery ? authorScore * 0.35 : 0) };
      }).filter((item) => item.image && item.score >= 55).sort((a, b) => b.score - a.score);
      for (const candidate of candidates.slice(0, 4)) {
        try {
          const imageUrl = candidate.image.replace(/^http:\/\//i, "https://").replace(/&zoom=\d+/g, "");
          const dataUrl = await downloadCoverAsDataUrl(imageUrl);
          return { dataUrl, title: candidate.title, provider: "Google Books" };
        } catch { /* try the next matching edition/provider */ }
      }
    } catch { /* continue with Open Library */ }
  }

  // Provider 2: Open Library, scoring title and author rather than taking the first cover.
  const openLibraryQueries = [
    { title: query, author: authorQuery },
    { title: query, author: "" },
  ];
  for (const params of openLibraryQueries) {
    try {
      const search = new URL("https://openlibrary.org/search.json");
      search.searchParams.set("title", params.title);
      if (params.author) search.searchParams.set("author", params.author);
      search.searchParams.set("limit", "30");
      search.searchParams.set("fields", "title,author_name,cover_i");
      const response = await fetch(search, { signal: AbortSignal.timeout(9000) });
      if (!response.ok) continue;
      const data = await response.json();
      const candidates = (data.docs || []).map((item) => {
        const titleScore = titleMatchScore(item.title, query);
        const authorScore = authorQuery ? titleMatchScore((item.author_name || []).join(" "), authorQuery) : 0;
        return { ...item, score: titleScore + (authorQuery ? authorScore * 0.35 : 0) };
      }).filter((item) => item.cover_i && item.score >= 55).sort((a, b) => b.score - a.score);
      for (const candidate of candidates.slice(0, 5)) {
        try {
          const dataUrl = await downloadCoverAsDataUrl(`https://covers.openlibrary.org/b/id/${candidate.cover_i}-L.jpg`);
          return { dataUrl, title: candidate.title || query, provider: "Open Library" };
        } catch { /* try another edition */ }
      }
    } catch { /* try next query */ }
  }
  throw new Error(`Automatic cover not found for "${query}"${authorQuery ? ` by ${authorQuery}` : ""}. Try a shorter title or upload the cover manually.`);
}

function getBooks() {
  return db.prepare(`
    SELECT b.id, b.name, b.author, b.cover_image AS coverImage, b.total_copies AS totalCopies,
      ROUND(COALESCE((SELECT AVG(r.rating) FROM book_ratings r WHERE r.book_id=b.id), 0), 1) AS averageRating,
      (SELECT COUNT(*) FROM book_ratings r WHERE r.book_id=b.id) AS ratingCount,
      (SELECT COUNT(*) FROM issues i WHERE i.book_id=b.id AND i.return_date IS NULL) AS issuedCopies,
      (b.total_copies - (SELECT COUNT(*) FROM issues i WHERE i.book_id=b.id AND i.return_date IS NULL)) AS availableCopies,
      CASE WHEN (b.total_copies - (SELECT COUNT(*) FROM issues i WHERE i.book_id=b.id AND i.return_date IS NULL)) > 0 THEN 'Available' ELSE 'Issued' END AS status
    FROM books b ORDER BY b.id
  `).all();
}

function getIssueHistory() {
  return db.prepare(`
    SELECT
      i.id AS issueId,
      i.student_id AS studentId,
      s.name AS studentName,
      i.book_id AS bookId,
      b.name AS bookName,
      b.author AS author,
      i.issue_date AS issueDate,
      i.due_date AS dueDate,
      i.return_date AS returnDate,
      i.fine_paid AS finePaid,
      (
        SELECT COALESCE(SUM(p.amount), 0)
        FROM fine_payments p
        WHERE p.issue_id = i.id
      ) AS paidAmount,
      CASE
        WHEN i.return_date IS NOT NULL THEN 'Returned'
        ELSE 'Issued'
      END AS status
    FROM issues i
    JOIN students s ON i.student_id = s.id
    JOIN books b ON i.book_id = b.id
    ORDER BY i.id DESC
  `).all();
}

// ================= DATE VALIDATION =================

function isValidDate(date) {
  if (typeof date !== "string") return false;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }

  const [year, month, day] = date.split("-").map(Number);

  const parsed = new Date(
    Date.UTC(year, month - 1, day)
  );

  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

// ================= HOME ROUTE =================

app.get("/", (req, res) => {
  res.json({
    message: "Smart Library API is running!",
    status: "OK"
  });
});

// ================= DASHBOARD =================

app.get("/api/dashboard", (req, res) => {
  try {
    const totalBooks = db.prepare("SELECT COALESCE(SUM(total_copies),0) AS count FROM books").get().count;

    const totalStudents = db.prepare(
      "SELECT COUNT(*) AS count FROM students"
    ).get().count;

    const issuedBooks = db.prepare(`
      SELECT COUNT(*) AS count
      FROM issues
      WHERE return_date IS NULL
    `).get().count;

    const availableBooks = totalBooks - issuedBooks;

    res.json({
      totalBooks,
      totalStudents,
      issuedBooks,
      availableBooks
    });

  } catch (error) {
    res.status(500).json({
      error: error.message
    });
  }
});

// Search Open Library and return a locally storable image payload.
app.get("/api/book-covers/search", async (req, res) => {
  try {
    const result = await findBookCover(req.query.title, req.query.author);
    res.json(result);
  } catch (error) {
    res.status(404).json({ error: error.message || "Could not find a cover." });
  }
});

// ================= BOOKS =================

// GET ALL BOOKS

app.get("/api/books", (req, res) => {
  try {
    res.json(getBooks());

  } catch (error) {
    res.status(500).json({
      error: error.message
    });
  }
});

// ADD BOOK

app.post("/api/books", (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const author = String(req.body.author || "").trim();
    const totalCopies = Number(req.body.totalCopies ?? 1);

    if (!name || !author || !Number.isInteger(totalCopies) || totalCopies < 1) {
      return res.status(400).json({
        error: "Book name and author are required."
      });
    }

    const coverImage = req.body.coverImageData ? saveBookCover(req.body.coverImageData) : null;
    const result = db.prepare(`
      INSERT INTO books (name, author, status, total_copies, cover_image)
      VALUES (?, ?, 'Available', ?, ?)
    `).run(name, author, totalCopies, coverImage);

    res.status(201).json({
      message: "Book added successfully.",
      id: result.lastInsertRowid
    });

  } catch (error) {
    res.status(400).json({
      error: error.message
    });
  }
});

// EDIT BOOK

app.put("/api/books/:id", (req, res) => {
  try {
    const oldId = Number(req.params.id);
    const newId = Number(req.body.newId ?? oldId);

    const name = String(req.body.name ?? "").trim();
    const author = String(req.body.author ?? "").trim();

    if (
      !Number.isInteger(oldId) ||
      oldId <= 0 ||
      !Number.isInteger(newId) ||
      newId <= 0
    ) {
      return res.status(400).json({
        error: "Enter a valid Book ID."
      });
    }

    const book = db.prepare(
      "SELECT * FROM books WHERE id = ?"
    ).get(oldId);

    if (!book) {
      return res.status(404).json({
        error: "Book not found."
      });
    }

    const existing = db.prepare(
      "SELECT id FROM books WHERE id = ?"
    ).get(newId);

    if (existing && oldId !== newId) {
      return res.status(400).json({
        error: "This Book ID already exists."
      });
    }

    const finalName = name || book.name;
    const finalAuthor = author || book.author;
    const totalCopies = Number(req.body.totalCopies ?? book.total_copies ?? 1);
    const coverImage = req.body.coverImageData ? saveBookCover(req.body.coverImageData) : book.cover_image || null;
    const issuedCopies = db.prepare("SELECT COUNT(*) AS count FROM issues WHERE book_id=? AND return_date IS NULL").get(oldId).count;
    if (!Number.isInteger(totalCopies) || totalCopies < 1 || totalCopies < issuedCopies) {
      return res.status(400).json({ error: `Total copies cannot be less than currently issued copies (${issuedCopies}).` });
    }

    const updateBook = db.transaction(() => {
      db.pragma("defer_foreign_keys = ON");

      db.prepare(`
        UPDATE books
        SET id = ?, name = ?, author = ?, total_copies = ?, cover_image = ?
        WHERE id = ?
      `).run(newId, finalName, finalAuthor, totalCopies, coverImage, oldId);

      if (oldId !== newId) {
        db.prepare(`
          UPDATE issues
          SET book_id = ?
          WHERE book_id = ?
        `).run(newId, oldId);
      }
    });

    updateBook();

    res.json({
      message: "Book updated successfully."
    });

  } catch (error) {
    res.status(400).json({
      error: error.message
    });
  }
});

// ================= STUDENTS =================

// GET ALL STUDENTS

app.get("/api/students", (req, res) => {
  try {
    const students = db.prepare(`
      SELECT id, name, registration_date AS registrationDate,
        membership_type AS membershipType,
        membership_start AS membershipStart, membership_end AS membershipEnd
      FROM students
      WHERE is_active = 1
      ORDER BY name
    `).all();

    res.json(students);

  } catch (error) {
    res.status(500).json({
      error: error.message
    });
  }
});

// REGISTER STUDENT

app.post("/api/students", (req, res) => {
  try {
    const id = String(req.body.id || "").trim();
    const name = String(req.body.name || "").trim();

    if (!id || !name) {
      return res.status(400).json({
        error: "Student ID and name are required."
      });
    }

    const membershipStart = getTodayLocal();
    const membershipEnd = new Date(`${membershipStart}T00:00:00`);
    membershipEnd.setFullYear(membershipEnd.getFullYear() + 1);
    const endText = `${membershipEnd.getFullYear()}-${String(membershipEnd.getMonth()+1).padStart(2,"0")}-${String(membershipEnd.getDate()).padStart(2,"0")}`;
    db.prepare(`
      INSERT INTO students (id, name, membership_type, membership_start, membership_end, registration_date)
      VALUES (?, ?, 'Standard', ?, ?, ?)
    `).run(id, name, membershipStart, endText, getTodayLocal());

    res.status(201).json({
      message: "Student registered successfully."
    });

  } catch (error) {
    if (
      error.code === "SQLITE_CONSTRAINT_PRIMARYKEY" ||
      error.code === "SQLITE_CONSTRAINT_UNIQUE"
    ) {
      return res.status(400).json({
        error: "This Student ID already exists."
      });
    }

    res.status(400).json({
      error: error.message
    });
  }
});

// EDIT STUDENT

app.put("/api/students/:id", (req, res) => {
  try {
    const oldId = String(req.params.id).trim();
    const newId = String(req.body.newId ?? oldId).trim();

    const name = String(req.body.name ?? "").trim();
    const registrationDate = req.body.registrationDate === null || req.body.registrationDate === ""
      ? null
      : String(req.body.registrationDate ?? "").trim();

    if (registrationDate && !/^\d{4}-\d{2}-\d{2}$/.test(registrationDate)) {
      return res.status(400).json({ error: "Enter a valid registration date." });
    }

    if (!oldId || !newId) {
      return res.status(400).json({
        error: "Enter a valid Student ID."
      });
    }

    const student = db.prepare(
      "SELECT * FROM students WHERE id = ?"
    ).get(oldId);

    if (!student) {
      return res.status(404).json({
        error: "Student not found."
      });
    }

    const existing = db.prepare(
      "SELECT id FROM students WHERE id = ?"
    ).get(newId);

    if (existing && oldId !== newId) {
      return res.status(400).json({
        error: "This Student ID already exists."
      });
    }

    const finalName = name || student.name;

    const updateStudent = db.transaction(() => {
      db.pragma("defer_foreign_keys = ON");

      db.prepare(`
        UPDATE students
        SET id = ?, name = ?, registration_date = COALESCE(?, registration_date)
        WHERE id = ?
      `).run(newId, finalName, registrationDate, oldId);

      if (oldId !== newId) {
        db.prepare(`
          UPDATE issues
          SET student_id = ?
          WHERE student_id = ?
        `).run(newId, oldId);
        db.prepare("UPDATE seat_allocations SET student_id = ? WHERE student_id = ?").run(newId, oldId);
        db.prepare("UPDATE book_reservations SET student_id = ? WHERE student_id = ?").run(newId, oldId);
        db.prepare("UPDATE book_ratings SET student_id = ? WHERE student_id = ?").run(newId, oldId);
      }
      logActivity(`Student ${newId} details updated`);
    });

    updateStudent();

    res.json({
      message: "Student updated successfully."
    });

  } catch (error) {
    res.status(400).json({
      error: error.message
    });
  }
});

// ================= STUDENT PROFILE & SOFT DELETE =================
app.get("/api/students/:id/profile", (req, res) => {
  try {
    const studentId = String(req.params.id).trim();
    const student = db.prepare(`SELECT id, name, is_active AS isActive, membership_type AS membershipType,
      membership_start AS membershipStart, membership_end AS membershipEnd
      FROM students WHERE id = ?`).get(studentId);
    if (!student) return res.status(404).json({ error: "Student not found." });
    const history = getIssueHistory().filter((item) => String(item.studentId) === studentId);
    const currentBooks = history.filter((item) => item.status === "Issued");
    const seat = db.prepare("SELECT seat_id AS seatId FROM seat_allocations WHERE student_id = ?").get(studentId) || null;
    const pendingFine = db.prepare(`
      SELECT COALESCE(SUM(MAX(0,
        CAST((julianday(COALESCE(i.return_date, date('now','localtime'))) - julianday(i.due_date)) AS INTEGER) * 5
        - (SELECT COALESCE(SUM(p.amount), 0) FROM fine_payments p WHERE p.issue_id = i.id)
      )), 0) AS amount
      FROM issues i WHERE i.student_id = ?
    `).get(studentId).amount;
    res.json({ student, currentBooks, history, seat, pendingFine: Number(pendingFine || 0), totalBorrowed: history.length });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.delete("/api/students/:id", (req, res) => {
  try {
    const studentId = String(req.params.id).trim();
    const student = db.prepare("SELECT id FROM students WHERE id = ? AND is_active = 1").get(studentId);
    if (!student) return res.status(404).json({ error: "Active student not found." });
    const activeIssues = db.prepare("SELECT COUNT(*) AS count FROM issues WHERE student_id = ? AND return_date IS NULL").get(studentId).count;
    const pendingFine = db.prepare(`
      SELECT COALESCE(SUM(MAX(0,
        CAST((julianday(COALESCE(i.return_date, date('now','localtime'))) - julianday(i.due_date)) AS INTEGER) * 5
        - (SELECT COALESCE(SUM(p.amount), 0) FROM fine_payments p WHERE p.issue_id = i.id)
      )), 0) AS amount FROM issues i WHERE i.student_id = ?
    `).get(studentId).amount;
    if (activeIssues > 0) return res.status(400).json({ error: "Return all issued books before deleting this student." });
    if (Number(pendingFine) > 0) return res.status(400).json({ error: `Clear pending fine of ₹${pendingFine} before deleting this student.` });
    db.prepare("UPDATE students SET is_active = 0 WHERE id = ?").run(studentId);
    db.prepare("DELETE FROM seat_allocations WHERE student_id = ?").run(studentId);
    logActivity(`Student ${studentId} was deactivated`);
    res.json({ message: "Student deleted from active records. History and payments are preserved." });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

// ================= SEAT MANAGEMENT =================
app.get("/api/seats", (req, res) => {
  try {
    const seats = db.prepare(`
      SELECT s.id, sa.student_id AS studentId, st.name AS studentName,
        CASE WHEN sa.student_id IS NULL THEN 0 ELSE 1 END AS occupied,
        (SELECT GROUP_CONCAT(b.name, ', ') FROM issues i JOIN books b ON b.id = i.book_id
          WHERE i.student_id = sa.student_id AND i.return_date IS NULL) AS currentBooks
      FROM seats s
      LEFT JOIN seat_allocations sa ON sa.seat_id = s.id
      LEFT JOIN students st ON st.id = sa.student_id
      ORDER BY s.id
    `).all();
    res.json(seats.map((seat) => ({ ...seat, occupied: Boolean(seat.occupied), currentBooks: seat.currentBooks || "" })));
  } catch (error) { res.status(500).json({ error: error.message }); }
});

// ================= PERMANENT ACTIVITY LOG =================
app.get("/api/activities", (req, res) => {
  try { res.json(db.prepare("SELECT id, message, created_at AS createdAt FROM activity_log ORDER BY id DESC LIMIT 30").all()); }
  catch (error) { res.status(500).json({ error: error.message }); }
});
app.post("/api/activities", (req, res) => {
  try {
    const message = String(req.body.message || "").trim();
    if (!message) return res.status(400).json({ error: "Activity message is required." });
    logActivity(message);
    res.status(201).json({ message: "Activity saved." });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

// ================= ISSUE BOOK =================

app.post("/api/issue", (req, res) => {
  try {
    const studentId = String(
      req.body.studentId || ""
    ).trim();

    const bookId = Number(req.body.bookId);

    const issueDate = req.body.issueDate;
    const dueDate = req.body.dueDate;
    const seatRequired = req.body.seatRequired === true;
    const requestedSeatId = Number(req.body.seatId);

    if (
      !studentId ||
      !Number.isInteger(bookId) ||
      bookId <= 0
    ) {
      return res.status(400).json({
        error: "Select a valid student and book."
      });
    }

    if (
      !isValidDate(issueDate) ||
      !isValidDate(dueDate)
    ) {
      return res.status(400).json({
        error: "Please enter valid issue and due dates."
      });
    }

    if (dueDate < issueDate) {
      return res.status(400).json({
        error: "Due date cannot be before issue date."
      });
    }

    const student = db.prepare(
      "SELECT * FROM students WHERE id = ? AND is_active = 1"
    ).get(studentId);

    if (!student) {
      return res.status(404).json({
        error: "Student not found. Register the student first."
      });
    }
    if (student.membership_end && student.membership_end < issueDate) {
      return res.status(400).json({ error: `Membership expired on ${student.membership_end}. Renew the student's membership before issuing a book.` });
    }

    const book = db.prepare(
      "SELECT * FROM books WHERE id = ?"
    ).get(bookId);

    if (!book) {
      return res.status(404).json({
        error: "Book not found."
      });
    }

    const activeCount = db.prepare("SELECT COUNT(*) AS count FROM issues WHERE book_id=? AND return_date IS NULL").get(bookId).count;
    if (activeCount >= Number(book.total_copies || 1)) {
      return res.status(400).json({ error: "All copies of this book are currently issued." });
    }
    const readyReservation = db.prepare(`
      SELECT id, student_id FROM book_reservations
      WHERE book_id = ? AND status = 'Ready'
      ORDER BY reserved_at, id LIMIT 1
    `).get(bookId);
    if (readyReservation && readyReservation.student_id !== studentId) {
      return res.status(400).json({ error: `This copy is reserved for student ${readyReservation.student_id}.` });
    }

    const existingAllocation = db.prepare("SELECT seat_id FROM seat_allocations WHERE student_id = ?").get(studentId);
    if (seatRequired && !existingAllocation && (!Number.isInteger(requestedSeatId) || requestedSeatId <= 0)) {
      return res.status(400).json({ error: "Select an available seat or choose No." });
    }

    const issueTransaction = db.transaction(() => {
      if (seatRequired && !existingAllocation) {
        const freeSeat = db.prepare("SELECT id FROM seats WHERE id = ? AND id NOT IN (SELECT seat_id FROM seat_allocations)").get(requestedSeatId);
        if (!freeSeat) throw new Error("Selected seat is not available. Refresh seats and try again.");
        db.prepare("INSERT INTO seat_allocations (student_id, seat_id) VALUES (?, ?)").run(studentId, requestedSeatId);
      }
      const result = db.prepare(`
        INSERT INTO issues (student_id, book_id, issue_date, due_date)
        VALUES (?, ?, ?, ?)
      `).run(studentId, bookId, issueDate, dueDate);
      db.prepare(`
        UPDATE book_reservations SET status = 'Fulfilled'
        WHERE id = (
          SELECT id FROM book_reservations
          WHERE book_id = ? AND student_id = ? AND status = 'Ready'
          ORDER BY reserved_at, id LIMIT 1
        )
      `).run(bookId, studentId);
      const issuedNow = db.prepare("SELECT COUNT(*) AS count FROM issues WHERE book_id = ? AND return_date IS NULL").get(bookId).count;
      const readyNow = db.prepare("SELECT COUNT(*) AS count FROM book_reservations WHERE book_id = ? AND status = 'Ready'").get(bookId).count;
      if (Number(book.total_copies) - issuedNow - readyNow > 0) {
        const nextWaiting = db.prepare("SELECT id FROM book_reservations WHERE book_id = ? AND status = 'Waiting' ORDER BY reserved_at, id LIMIT 1").get(bookId);
        if (nextWaiting) db.prepare("UPDATE book_reservations SET status = 'Ready' WHERE id = ?").run(nextWaiting.id);
      }
      logActivity(`Book ${book.name} issued to ${student.name}`);
      return result.lastInsertRowid;
    });
    const issueId = issueTransaction();

    res.status(201).json({ message: "Book issued successfully.", issueId });

  } catch (error) {
    res.status(400).json({
      error: error.message
    });
  }
});

// ================= ISSUE HISTORY =================

app.get("/api/issues", (req, res) => {
  try {
    res.json(getIssueHistory());

  } catch (error) {
    res.status(500).json({
      error: error.message
    });
  }
});

// ================= UPDATE ISSUE DUE DATE =================
app.patch("/api/issues/:id/due-date", (req, res) => {
  try {
    const issueId = Number(req.params.id);
    const dueDate = req.body.dueDate;
    if (!Number.isInteger(issueId) || issueId <= 0) {
      return res.status(400).json({ error: "Invalid issue ID." });
    }
    if (!isValidDate(dueDate)) {
      return res.status(400).json({ error: "Enter a valid due date." });
    }
    const issue = db.prepare("SELECT id, issue_date, return_date FROM issues WHERE id = ?").get(issueId);
    if (!issue) return res.status(404).json({ error: "Issue record not found." });
    if (issue.return_date !== null) {
      return res.status(400).json({ error: "Due date can only be changed for currently issued books." });
    }
    if (dueDate < issue.issue_date) {
      return res.status(400).json({ error: "Due date cannot be before the issue date." });
    }
    db.prepare("UPDATE issues SET due_date = ? WHERE id = ? AND return_date IS NULL").run(dueDate, issueId);
    logActivity(`Due date updated for issue #${issueId} to ${dueDate}`);
    res.json({ message: "Due date updated successfully.", issueId, dueDate });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// ================= RETURN BOOK =================

app.post("/api/return/:id", (req, res) => {
  try {
    const issueId = Number(req.params.id);
    const returnDate = req.body.returnDate;

    if (!Number.isInteger(issueId) || issueId <= 0) {
      return res.status(400).json({ error: "Invalid issue ID." });
    }
    if (!isValidDate(returnDate)) {
      return res.status(400).json({ error: "Enter a valid return date." });
    }

    const issue = db.prepare("SELECT * FROM issues WHERE id = ?").get(issueId);
    if (!issue) return res.status(404).json({ error: "Issue record not found." });
    if (issue.return_date !== null) {
      return res.status(400).json({ error: "This book has already been returned." });
    }
    if (returnDate < issue.issue_date) {
      return res.status(400).json({ error: "Return date cannot be before issue date." });
    }

    const lateDays = Math.max(0, Math.floor((
      Date.parse(returnDate + "T00:00:00Z") -
      Date.parse(issue.due_date + "T00:00:00Z")
    ) / 86400000));
    const fine = lateDays * 5;
    const markPaid = req.body.finePaid === true;

    const saveReturn = db.transaction(() => {
      db.prepare(`UPDATE issues SET return_date = ?, fine_paid = 0 WHERE id = ?`)
        .run(returnDate, issueId);

      const remainingIssues = db.prepare("SELECT COUNT(*) AS count FROM issues WHERE student_id = ? AND return_date IS NULL").get(issue.student_id).count;
      if (remainingIssues === 0) db.prepare("DELETE FROM seat_allocations WHERE student_id = ?").run(issue.student_id);
      logActivity(`Book #${issue.book_id} returned by student ${issue.student_id}`);
      const nextReservation = db.prepare(`
        SELECT id FROM book_reservations
        WHERE book_id = ? AND status = 'Waiting'
        ORDER BY reserved_at, id LIMIT 1
      `).get(issue.book_id);
      if (nextReservation) {
        db.prepare("UPDATE book_reservations SET status = 'Ready' WHERE id = ?").run(nextReservation.id);
      }

      // Backward compatibility: if an older frontend confirms full payment
      // during return, record it as a payment instead of losing that detail.
      if (markPaid && fine > 0) {
        db.prepare(`
          INSERT INTO fine_payments (issue_id, amount, payment_date)
          VALUES (?, ?, ?)
        `).run(issueId, fine, returnDate);
        db.prepare("UPDATE issues SET fine_paid = 1 WHERE id = ?").run(issueId);
      }
    });
    saveReturn();

    res.json({ message: "Book returned successfully.", fine });
  } catch (error) {
    console.error("Return book error:", error);
    res.status(400).json({ error: error.message });
  }
});

// ================= FEE MANAGEMENT =================

function getTodayLocal() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function calculateFine(dueDate, endDate) {
  const days = Math.max(0, Math.floor((
    Date.parse(endDate + "T00:00:00Z") -
    Date.parse(dueDate + "T00:00:00Z")
  ) / 86400000));
  return days * 5;
}

app.get("/api/fees", (req, res) => {
  try {
    const today = getTodayLocal();
    const issues = getIssueHistory();
    const getPayments = db.prepare(`
      SELECT id, amount, payment_date AS paymentDate
      FROM fine_payments WHERE issue_id = ? ORDER BY id DESC
    `);

    const fees = issues.map((item) => {
      const fine = calculateFine(item.dueDate, item.returnDate || today);
      const paidAmount = Number(item.paidAmount || 0);
      const pendingAmount = Math.max(0, fine - paidAmount);
      const paymentStatus = fine === 0 ? "No Fine" :
        pendingAmount === 0 ? "Paid" :
        paidAmount > 0 ? "Partially Paid" : "Pending";

      return {
        ...item,
        fine,
        paidAmount,
        pendingAmount,
        paymentStatus,
        paymentHistory: getPayments.all(item.issueId)
      };
    }).filter((item) => item.fine > 0 || item.paidAmount > 0);

    res.json(fees);
  } catch (error) {
    console.error("Fee records error:", error);
    res.status(500).json({ error: "Could not load fee records." });
  }
});

app.post("/api/collect-fine/:id", (req, res) => {
  try {
    const issueId = Number(req.params.id);
    const amount = Number(req.body.amount);

    if (!Number.isInteger(issueId) || issueId <= 0) {
      return res.status(400).json({ error: "Invalid issue ID." });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: "Enter a valid payment amount." });
    }

    const issue = db.prepare(`
      SELECT id, due_date, return_date, fine_paid FROM issues WHERE id = ?
    `).get(issueId);
    if (!issue) return res.status(404).json({ error: "Issue record not found." });
    if (!issue.return_date) {
      return res.status(400).json({ error: "Return the book before collecting its fine. The fine can change until return." });
    }

    const fine = calculateFine(issue.due_date, issue.return_date);
    const paidAmount = Number(db.prepare(`
      SELECT COALESCE(SUM(amount), 0) AS total FROM fine_payments WHERE issue_id = ?
    `).get(issueId).total);
    const pendingAmount = Math.max(0, fine - paidAmount);

    if (pendingAmount <= 0) {
      return res.status(400).json({ error: "No pending fine for this book." });
    }
    if (amount > pendingAmount + 0.000001) {
      return res.status(400).json({ error: `Maximum pending amount is ₹${pendingAmount}.` });
    }

    const newPaidAmount = paidAmount + amount;
    const newPendingAmount = Math.max(0, fine - newPaidAmount);

    const savePayment = db.transaction(() => {
      db.prepare(`
        INSERT INTO fine_payments (issue_id, amount, payment_date)
        VALUES (?, ?, ?)
      `).run(issueId, amount, getTodayLocal());
      db.prepare("UPDATE issues SET fine_paid = ? WHERE id = ?")
        .run(newPendingAmount === 0 ? 1 : 0, issueId);
    });
    savePayment();

    res.json({
      message: "Payment recorded successfully.",
      fine,
      paidAmount: newPaidAmount,
      pendingAmount: newPendingAmount,
      status: newPendingAmount === 0 ? "Paid" : "Partially Paid"
    });
  } catch (error) {
    console.error("Fine payment error:", error);
    res.status(500).json({ error: "Could not record payment." });
  }
});


// ================= MEMBERSHIP MANAGEMENT =================
app.get("/api/memberships", (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT id, name, membership_type AS membershipType,
        membership_start AS membershipStart, membership_end AS membershipEnd,
        CASE WHEN membership_end IS NULL OR membership_end >= date('now','localtime')
          THEN 'Active' ELSE 'Expired' END AS membershipStatus
      FROM students WHERE is_active = 1 ORDER BY name
    `).all();
    res.json(rows);
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.put("/api/students/:id/membership", (req, res) => {
  try {
    const studentId = String(req.params.id).trim();
    const type = String(req.body.membershipType || "Standard").trim();
    const start = String(req.body.membershipStart || "").trim();
    const end = String(req.body.membershipEnd || "").trim();
    if (!["Standard", "Premium", "Annual", "Semester"].includes(type)) {
      return res.status(400).json({ error: "Choose a valid membership type." });
    }
    if (!isValidDate(start) || !isValidDate(end) || end < start) {
      return res.status(400).json({ error: "Enter valid membership dates. End date must not be before start date." });
    }
    const result = db.prepare(`
      UPDATE students SET membership_type = ?, membership_start = ?, membership_end = ?
      WHERE id = ? AND is_active = 1
    `).run(type, start, end, studentId);
    if (!result.changes) return res.status(404).json({ error: "Active student not found." });
    logActivity(`Membership updated for student ${studentId}`);
    res.json({ message: "Membership updated successfully." });
  } catch (error) { res.status(400).json({ error: error.message }); }
});

// ================= BOOK RESERVATIONS =================
app.get("/api/reservations", (req, res) => {
  try {
    res.json(db.prepare(`
      SELECT r.id, r.student_id AS studentId, s.name AS studentName,
        r.book_id AS bookId, b.name AS bookName, b.author,
        r.status, r.reserved_at AS reservedAt
      FROM book_reservations r
      JOIN students s ON s.id = r.student_id
      JOIN books b ON b.id = r.book_id
      WHERE r.status IN ('Waiting','Ready')
      ORDER BY CASE r.status WHEN 'Ready' THEN 0 ELSE 1 END, r.reserved_at, r.id
    `).all());
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.post("/api/reservations", (req, res) => {
  try {
    const studentId = String(req.body.studentId || "").trim();
    const bookId = Number(req.body.bookId);
    const student = db.prepare("SELECT id FROM students WHERE id = ? AND is_active = 1").get(studentId);
    const book = db.prepare("SELECT * FROM books WHERE id = ?").get(bookId);
    if (!student || !book) return res.status(404).json({ error: "Select a valid active student and book." });
    const duplicate = db.prepare(`
      SELECT id FROM book_reservations
      WHERE student_id = ? AND book_id = ? AND status IN ('Waiting','Ready')
    `).get(studentId, bookId);
    if (duplicate) return res.status(400).json({ error: "This student already has an active reservation for this book." });
    const activeIssues = db.prepare("SELECT COUNT(*) AS count FROM issues WHERE book_id = ? AND return_date IS NULL").get(bookId).count;
    const readyReservations = db.prepare("SELECT COUNT(*) AS count FROM book_reservations WHERE book_id = ? AND status = 'Ready'").get(bookId).count;
    const availableCopies = Number(book.total_copies) - activeIssues - readyReservations;
    const status = availableCopies > 0 ? "Ready" : "Waiting";
    const result = db.prepare(`
      INSERT INTO book_reservations (student_id, book_id, status) VALUES (?, ?, ?)
    `).run(studentId, bookId, status);
    logActivity(`${book.name} reserved for student ${studentId}`);
    res.status(201).json({ message: status === "Ready" ? "Book is available and marked ready for issue." : "Reservation added to waiting queue.", id: result.lastInsertRowid, status });
  } catch (error) { res.status(400).json({ error: error.message }); }
});

app.patch("/api/reservations/:id/cancel", (req, res) => {
  try {
    const id = Number(req.params.id);
    const reservation = db.prepare("SELECT * FROM book_reservations WHERE id = ? AND status IN ('Waiting','Ready')").get(id);
    if (!reservation) return res.status(404).json({ error: "Active reservation not found." });
    db.prepare("UPDATE book_reservations SET status = 'Cancelled' WHERE id = ?").run(id);
    if (reservation.status === "Ready") {
      const next = db.prepare(`
        SELECT id FROM book_reservations WHERE book_id = ? AND status = 'Waiting'
        ORDER BY reserved_at, id LIMIT 1
      `).get(reservation.book_id);
      if (next) db.prepare("UPDATE book_reservations SET status = 'Ready' WHERE id = ?").run(next.id);
    }
    logActivity(`Reservation ${id} cancelled`);
    res.json({ message: "Reservation cancelled." });
  } catch (error) { res.status(400).json({ error: error.message }); }
});

// ================= BOOK RATINGS & RECOMMENDATIONS =================
app.get("/api/recommendations", (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT b.id, b.name, b.author, b.cover_image AS coverImage, b.total_copies AS totalCopies,
        (SELECT COUNT(*) FROM issues i WHERE i.book_id = b.id) AS borrowCount,
        ROUND(COALESCE((SELECT AVG(r.rating) FROM book_ratings r WHERE r.book_id = b.id), 0), 1) AS averageRating,
        (SELECT COUNT(*) FROM book_ratings r WHERE r.book_id = b.id) AS ratingCount,
        (SELECT GROUP_CONCAT(DISTINCT s2.id) FROM issues i2
          JOIN students s2 ON s2.id = i2.student_id WHERE i2.book_id = b.id) AS borrowedBy
      FROM books b
      WHERE EXISTS (SELECT 1 FROM book_ratings r WHERE r.book_id = b.id)
      ORDER BY ((SELECT COUNT(*) FROM issues i WHERE i.book_id = b.id) * 0.6 +
        COALESCE((SELECT AVG(r.rating) FROM book_ratings r WHERE r.book_id = b.id), 0) * 2.4) DESC,
        b.name COLLATE NOCASE
    `).all();
    res.json(rows);
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.post("/api/book-ratings", (req, res) => {
  try {
    const bookId = Number(req.body.bookId);
    const studentId = String(req.body.studentId || "").trim();
    const rating = Number(req.body.rating);
    if (!Number.isInteger(bookId) || !studentId || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: "Choose a student, book and a rating from 1 to 5 stars." });
    }
    if (!db.prepare("SELECT id FROM books WHERE id = ?").get(bookId)) return res.status(404).json({ error: "Book not found." });
    if (!db.prepare("SELECT id FROM students WHERE id = ? AND is_active = 1").get(studentId)) return res.status(404).json({ error: "Active student not found." });
    db.prepare(`
      INSERT INTO book_ratings (book_id, student_id, rating)
      VALUES (?, ?, ?)
      ON CONFLICT(book_id, student_id) DO UPDATE SET rating = excluded.rating, created_at = CURRENT_TIMESTAMP
    `).run(bookId, studentId, rating);
    logActivity(`Student ${studentId} rated book #${bookId} ${rating}/5`);
    res.json({ message: "Rating saved successfully." });
  } catch (error) { res.status(400).json({ error: error.message }); }
});

// ================= SERVER =================

app.listen(PORT, () => {
  console.log("--------------------------------");
  console.log("Smart Library Backend Started");
  console.log(`Server: http://localhost:${PORT}`);
  console.log("Database: library.db");
  if (adminRecoveryCode) {
    console.log("ONE-TIME ADMIN RECOVERY CODE (keep private): " + adminRecoveryCode);
    console.log("Use this code on the Admin Login > Reset Admin Password screen.");
  }
  console.log("--------------------------------");
});

// ================= GRACEFUL SHUTDOWN =================

process.on("SIGINT", () => {
  db.close();
  process.exit(0);
});

process.on("SIGTERM", () => {
  db.close();
  process.exit(0);
});
