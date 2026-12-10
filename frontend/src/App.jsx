import { useEffect, useState } from "react";
import "./App.css";

// Authenticated requests for all protected library APIs.
async function apiFetch(url, options = {}) {
  const token = sessionStorage.getItem("libraryAdminToken");
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(url, { ...options, headers });
  if (response.status === 401) {
    sessionStorage.removeItem("libraryAdminToken");
    sessionStorage.removeItem("libraryAdminUsername");
    window.dispatchEvent(new Event("library-auth-expired"));
  }
  return response;
}

// Local date in YYYY-MM-DD format
function getLocalDate() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function App() {
  // ================= STATES =================

  const [page, setPage] = useState("Dashboard");

  const [books, setBooks] = useState([]);
  const [students, setStudents] = useState([]);
  const [issueHistory, setIssueHistory] = useState([]);
  const [feeRecords, setFeeRecords] = useState([]);
  const [feeFilter, setFeeFilter] = useState("Pending");
  const [feeSearch, setFeeSearch] = useState("");
  const [historySearch, setHistorySearch] = useState("");
const [historyStatusFilter, setHistoryStatusFilter] = useState("All");
const [historyPaymentFilter, setHistoryPaymentFilter] = useState("All");
const [issuedStudentSearch, setIssuedStudentSearch] = useState("");
  const [issuedStudentFilter, setIssuedStudentFilter] = useState("All");
  const [editingDueDateId, setEditingDueDateId] = useState(null);
  const [dueDateDraft, setDueDateDraft] = useState("");
  const [savingDueDate, setSavingDueDate] = useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Login
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [adminUsername, setAdminUsername] = useState(sessionStorage.getItem("libraryAdminUsername") || "");
  const [setupUsername, setSetupUsername] = useState("");
  const [setupPassword, setSetupPassword] = useState("");

  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [showPasswordRecovery, setShowPasswordRecovery] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState("");
  const [recoveryUsername, setRecoveryUsername] = useState("rawat");
  const [recoveryPassword, setRecoveryPassword] = useState("");
  const [showProfile, setShowProfile] = useState(false);

  // Books
  const [search, setSearch] = useState("");
  const [bookStatusFilter, setBookStatusFilter] = useState("All");
  const [showAddBook, setShowAddBook] = useState(false);

  const [newBookName, setNewBookName] = useState("");
  const [newBookAuthor, setNewBookAuthor] = useState("");
  const [newBookCopies, setNewBookCopies] = useState("1");
  const [newBookCoverData, setNewBookCoverData] = useState("");
  const [coverSearchLoading, setCoverSearchLoading] = useState(false);
  const [editBookCoverData, setEditBookCoverData] = useState("");

  const [editingBook, setEditingBook] = useState(null);
  const [editBookId, setEditBookId] = useState("");
  const [editBookName, setEditBookName] = useState("");
  const [editBookAuthor, setEditBookAuthor] = useState("");
  const [editBookCopies, setEditBookCopies] = useState("1");

  // Students
  const [newStudentId, setNewStudentId] = useState("");
  const [newStudentName, setNewStudentName] = useState("");

  const [editingStudent, setEditingStudent] = useState(null);
  const [editStudentId, setEditStudentId] = useState("");
  const [editStudentName, setEditStudentName] = useState("");
  const [editStudentRegistrationDate, setEditStudentRegistrationDate] = useState("");

  // Issue
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [selectedBook, setSelectedBook] = useState("");

  const [issueDate, setIssueDate] = useState(getLocalDate());
  const [dueDate, setDueDate] = useState("");
  const [filterStudentId, setFilterStudentId] = useState("");
  

  // Seats
  const [seats, setSeats] = useState([]);
  const [seatRequired, setSeatRequired] = useState("No");
  const [selectedSeatId, setSelectedSeatId] = useState("");
  const [activities, setActivities] = useState([]);
  const [showAllActivities, setShowAllActivities] = useState(false);
  const [studentProfile, setStudentProfile] = useState(null);
  const [reservations, setReservations] = useState([]);
  const [memberships, setMemberships] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [reservationStudentId, setReservationStudentId] = useState("");
  const [reservationBookId, setReservationBookId] = useState("");
  const [ratingStudentId, setRatingStudentId] = useState("");
  const [ratingBookId, setRatingBookId] = useState("");
  const [ratingValue, setRatingValue] = useState(5);
  const [membershipEditId, setMembershipEditId] = useState("");
  const [membershipType, setMembershipType] = useState("Standard");
  const [membershipStart, setMembershipStart] = useState(getLocalDate());
  const [membershipEnd, setMembershipEnd] = useState("");

  // ================= CONSTANTS =================

  const FINE_PER_DAY = 5;
  const today = getLocalDate();

  const menu = [
    { name: "Dashboard", icon: "🏠" },
    { name: "Books", icon: "📚" },
    { name: "Students", icon: "👥" },
    { name: "Reservations", icon: "📌" },
    { name: "Membership", icon: "🎫" },
    { name: "Recommendations", icon: "⭐" },
    { name: "Issue / Return", icon: "🔄" },
    { name: "Issue History", icon: "📋" },
    { name: "Issued Books", icon: "🎓" },
    { name: "Fee Management", icon: "💰" },
    { name: "Seats", icon: "💺" },
    { name: "About Us", icon: "ℹ️" },
  ];

  // ================= LOGIN =================

  async function handleLogin(e) {
    e.preventDefault();
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: loginUsername, password: loginPassword })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Login failed.");
      sessionStorage.setItem("libraryAdminToken", result.token);
      sessionStorage.setItem("libraryAdminUsername", result.username);
      setAdminUsername(result.username); setIsLoggedIn(true); setLoginError("");
      setLoginUsername(""); setLoginPassword(""); setPage("Dashboard");
    } catch (err) { setLoginError(err.message); }
  }

  async function handleAdminRecovery(e) {
    e.preventDefault();
    setLoginError("");
    try {
      const response = await fetch("/api/auth/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recoveryCode,
          username: recoveryUsername,
          password: recoveryPassword,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not reset admin password.");
      setShowPasswordRecovery(false);
      setLoginUsername(recoveryUsername);
      setLoginPassword("");
      setRecoveryCode("");
      setRecoveryPassword("");
      setLoginError("Admin credentials reset. Please log in with your new password.");
    } catch (err) {
      setLoginError(err.message);
    }
  }

  async function handleAdminSetup(e) {
    e.preventDefault();
    try {
      const response = await fetch("/api/auth/setup", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: setupUsername, password: setupPassword })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not create admin account.");
      setNeedsAdminSetup(false); setLoginUsername(setupUsername);
      setSetupUsername(""); setSetupPassword(""); setLoginError("Admin account created. Please log in.");
    } catch (err) { setLoginError(err.message); }
  }

  async function handleLogout() {
    try { await apiFetch("/api/auth/logout", { method: "POST" }); } catch {}
    sessionStorage.removeItem("libraryAdminToken");
    sessionStorage.removeItem("libraryAdminUsername");
    setIsLoggedIn(false); setShowProfile(false); setPage("Dashboard");
  }

  // ================= ACTIVITIES =================

 async function addActivity(text) {
  try {
    const response = await apiFetch("/api/activities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text }),
    });

    if (!response.ok) {
      throw new Error("Activity could not be saved.");
    }

    await loadActivities();
  } catch (err) {
    console.error("Activity log could not be saved:", err);
  }
}

  // ================= LOAD DATA =================

  async function loadBooks() {
    try {
      const response = await apiFetch("/api/books");
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not load books.");
      }

      setBooks(result);
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadStudents() {
    try {
      const response = await apiFetch("/api/students");
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not load students.");
      }

      setStudents(result);
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadIssueHistory() {
    try {
      const response = await apiFetch("/api/issues");
      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Could not load issue history."
        );
      }

      setIssueHistory(result);
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveDueDate(issueId) {
    if (!dueDateDraft) {
      setError("Please select a new due date.");
      return;
    }
    setSavingDueDate(true);
    setError("");
    setMessage("");
    try {
      const response = await apiFetch(`/api/issues/${issueId}/due-date`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dueDate: dueDateDraft }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update due date.");
      await loadIssueHistory();
      setEditingDueDateId(null);
      setDueDateDraft("");
      setMessage("Due date updated successfully.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingDueDate(false);
    }
  }

  async function loadFees() {
    try {
      const response = await apiFetch("/api/fees");
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load fee records.");
      setFeeRecords(result);
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadSeats() {
    try {
      const response = await apiFetch("/api/seats");
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load seats.");
      setSeats(result);
    } catch (err) { setError(err.message); }
  }

async function loadActivities() {
  try {
    const response = await apiFetch("/api/activities");
    const result = await response.json();

    if (response.ok) {
      setActivities(result);
    }
  } catch (err) {
    setError(err.message);
  }
}

  async function loadReservations() {
    try {
      const response = await apiFetch("/api/reservations");
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load reservations.");
      setReservations(result);
    } catch (err) { setError(err.message); }
  }

  async function loadMemberships() {
    try {
      const response = await apiFetch("/api/memberships");
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load memberships.");
      setMemberships(result);
    } catch (err) { setError(err.message); }
  }

  async function loadRecommendations() {
    try {
      const response = await apiFetch("/api/recommendations");
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load recommendations.");
      setRecommendations(result);
    } catch (err) { setError(err.message); }
  }

  async function addReservation() {
    if (!reservationStudentId || !reservationBookId) {
      setMessage("Select a student and a book to reserve.");
      return;
    }
    try {
      const response = await apiFetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: reservationStudentId, bookId: Number(reservationBookId) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not reserve book.");
      setMessage(result.message);
      setReservationBookId("");
      await Promise.all([loadReservations(), loadBooks()]);
      addActivity(`Reservation created for ${reservationStudentId}`);
    } catch (err) { setMessage(err.message); }
  }

  async function cancelReservation(id) {
    try {
      const response = await apiFetch(`/api/reservations/${id}/cancel`, { method: "PATCH" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not cancel reservation.");
      setMessage(result.message);
      await loadReservations();
    } catch (err) { setMessage(err.message); }
  }

  function startMembershipEdit(item) {
    setMembershipEditId(item.id);
    setMembershipType(item.membershipType || "Standard");
    setMembershipStart(item.membershipStart || getLocalDate());
    setMembershipEnd(item.membershipEnd || "");
  }

  async function saveMembership() {
    if (!membershipEditId || !membershipStart || !membershipEnd) {
      setMessage("Choose a student and membership dates.");
      return;
    }
    try {
      const response = await apiFetch(`/api/students/${encodeURIComponent(membershipEditId)}/membership`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ membershipType, membershipStart, membershipEnd }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update membership.");
      setMessage(result.message);
      setMembershipEditId("");
      await loadMemberships();
      await loadStudents();
    } catch (err) { setMessage(err.message); }
  }

  async function submitBookRating() {
    if (!ratingStudentId || !ratingBookId) {
      setMessage("Select a student and a book before rating.");
      return;
    }
    try {
      const response = await apiFetch("/api/book-ratings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: ratingStudentId, bookId: Number(ratingBookId), rating: Number(ratingValue) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save rating.");
      setMessage(result.message);
      await loadRecommendations();
      await loadBooks();
    } catch (err) { setMessage(err.message); }
  }

  useEffect(() => {
    async function restoreAdminSession() {
      try {
        const statusResponse = await fetch("/api/auth/status");
        const status = await statusResponse.json();
        setNeedsAdminSetup(Boolean(status.needsSetup));
        const token = sessionStorage.getItem("libraryAdminToken");
        if (!token) return;
        const meResponse = await fetch("/api/auth/me", { headers: { Authorization: `Bearer ${token}` } });
        if (!meResponse.ok) throw new Error("Session expired");
        const me = await meResponse.json(); setAdminUsername(me.username); setIsLoggedIn(true);
      } catch {
        sessionStorage.removeItem("libraryAdminToken");
        sessionStorage.removeItem("libraryAdminUsername");
      }
    }
    restoreAdminSession();
    const expire = () => { setIsLoggedIn(false); setLoginError("Session expired. Please log in again."); };
    window.addEventListener("library-auth-expired", expire);
    return () => window.removeEventListener("library-auth-expired", expire);
  }, []);

  useEffect(() => {
    if (isLoggedIn) {
      loadBooks();
      loadStudents();
      loadIssueHistory();
      loadFees();
      loadSeats();
      loadActivities();
    }
  }, [isLoggedIn]);

  // ================= DATE AND FINE =================

  function getLateDays(due, endDate = today) {
    if (!due || !endDate || endDate <= due) {
      return 0;
    }

    const dueTime = Date.parse(`${due}T00:00:00Z`);
    const endTime = Date.parse(`${endDate}T00:00:00Z`);

    return Math.max(
      0,
      Math.floor((endTime - dueTime) / 86400000)
    );
  }

  function getFine(item) {
    const endDate = item.returnDate || today;
    return getLateDays(item.dueDate, endDate) * FINE_PER_DAY;
  }

  const overdueBooks = issueHistory.filter(
    (item) =>
      item.status === "Issued" &&
      getLateDays(item.dueDate) > 0
  ).length;

  const pendingFine = feeRecords.reduce(
    (sum, item) => sum + Number(item.pendingAmount || 0), 0
  );

  const collectedFine = feeRecords.reduce(
    (sum, item) => sum + Number(item.paidAmount || 0), 0
  );

  const availableBooks = books.reduce((sum, book) => sum + Number(book.availableCopies ?? (book.status === "Available" ? 1 : 0)), 0);

  const issuedBooks = books.reduce((sum, book) => sum + Number(book.issuedCopies ?? (book.status === "Issued" ? 1 : 0)), 0);
  const totalBookCopies = books.reduce((sum, book) => sum + Number(book.totalCopies ?? 1), 0);

  const totalStudents = students.length;

  const bookAvailability = totalBookCopies
    ? Math.round((availableBooks / totalBookCopies) * 100)
    : 0;

  const monthlyIssueStats = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - (5 - index));
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return {
      label: date.toLocaleString("en-IN", { month: "short" }),
      count: issueHistory.filter((item) => String(item.issueDate || "").startsWith(key)).length,
    };
  });
  const maxMonthlyIssues = Math.max(1, ...monthlyIssueStats.map((item) => item.count));

  // ================= SEATS =================

  const availableSeats = seats.filter(
    (seat) => !seat.occupied
  ).length;

  const occupiedSeats = seats.length - availableSeats;

  const seatOccupancy = seats.length
    ? Math.round((occupiedSeats / seats.length) * 100)
    : 0;


  function readCoverFile(file, setter) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setMessage("Please choose a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > 3.5 * 1024 * 1024) {
      setMessage("Cover image must be smaller than 3.5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setter(String(reader.result || ""));
    reader.onerror = () => setMessage("Could not read the selected image.");
    reader.readAsDataURL(file);
  }

  async function searchBookCover(title, setter, author = "") {
    if (!title.trim()) { setMessage("Enter the book title first."); return; }
    setCoverSearchLoading(true);
    try {
      const response = await apiFetch(`/api/book-covers/search?title=${encodeURIComponent(title.trim())}&author=${encodeURIComponent(author.trim())}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not find a cover.");
      setter(result.dataUrl);
      setMessage(`Cover found: ${result.title} (${result.provider || "Online"})`);
    } catch (err) { setMessage(err.message); }
    finally { setCoverSearchLoading(false); }
  }

  // ================= ADD BOOK =================

  async function addBook() {
    if (!newBookName.trim() || !newBookAuthor.trim()) {
      setMessage("Please enter book name and author.");
      return;
    }

    try {
      const response = await apiFetch("/api/books", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: newBookName.trim(),
          author: newBookAuthor.trim(),
          totalCopies: Number(newBookCopies),
          coverImageData: newBookCoverData || null,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not add book.");
      }

      await loadBooks();

      addActivity(`${newBookName} added to the library`);

      setNewBookName("");
      setNewBookAuthor("");
      setNewBookCopies("1");
      setNewBookCoverData("");
      setShowAddBook(false);
      setMessage("Book added successfully!");
    } catch (err) {
      setMessage(err.message);
    }
  }

  // ================= EDIT BOOK =================

  function startEditBook(book) {
    setEditingBook(book);
    setEditBookId(String(book.id));
    setEditBookName(book.name);
    setEditBookAuthor(book.author);
    setEditBookCopies(String(book.totalCopies || 1));
    setEditBookCoverData("");
  }

  async function saveBookEdit() {
    if (
      !editBookId.trim() ||
      !editBookName.trim() ||
      !editBookAuthor.trim()
    ) {
      setMessage("Please fill all book details.");
      return;
    }

    try {
      const response = await apiFetch(
        `/api/books/${editingBook.id}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            newId: editBookId.trim(),
            name: editBookName.trim(),
            author: editBookAuthor.trim(),
            totalCopies: Number(editBookCopies),
            coverImageData: editBookCoverData || null,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not update book.");
      }

      await loadBooks();
      await loadIssueHistory();

      setEditingBook(null);
      setMessage("Book updated successfully.");
      addActivity(`${editBookName} book details updated`);
    } catch (err) {
      setMessage(err.message);
    }
  }

  // ================= REGISTER STUDENT =================

  async function registerStudent() {
    if (!newStudentId.trim() || !newStudentName.trim()) {
      setMessage("Please enter Student ID and Name.");
      return;
    }

    try {
      const response = await apiFetch("/api/students", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: newStudentId.trim(),
          name: newStudentName.trim(),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Registration failed.");
      }

      await loadStudents();

      setSelectedStudentId(newStudentId.trim());

      addActivity(`${newStudentName} registered`);

      setNewStudentId("");
      setNewStudentName("");
      setMessage("Student registered successfully!");
    } catch (err) {
      setMessage(err.message);
    }
  }

  // ================= EDIT STUDENT =================

  function startEditStudent(student) {
    setEditingStudent(student);
    setEditStudentId(String(student.id));
    setEditStudentName(student.name);
    setEditStudentRegistrationDate(student.registrationDate || getLocalDate());
  }

  async function saveStudentEdit() {
    if (!editStudentId.trim() || !editStudentName.trim()) {
      setMessage("Please fill Student ID and Name.");
      return;
    }

    try {
      const response = await apiFetch(
        `/api/students/${encodeURIComponent(editingStudent.id)}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            newId: editStudentId.trim(),
            name: editStudentName.trim(),
            registrationDate: editStudentRegistrationDate || null,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not update student.");
      }

      await loadStudents();
      await loadIssueHistory();

      if (String(selectedStudentId) === String(editingStudent.id)) {
        setSelectedStudentId(editStudentId.trim());
      }

      if (String(filterStudentId) === String(editingStudent.id)) {
        setFilterStudentId(editStudentId.trim());
      }

      setEditingStudent(null);
      setMessage("Student updated successfully.");

      addActivity(`${editStudentName} student details updated`);
    } catch (err) {
      setMessage(err.message);
    }
  }

  // ================= ISSUE BOOK =================

  async function issueBook() {
    if (!selectedStudentId || !selectedBook || !issueDate || !dueDate) {
      setMessage("Please select student, book and issue/due dates.");
      return;
    }

    if (dueDate < issueDate) {
      setMessage("Due date cannot be before issue date.");
      return;
    }

    try {
      const response = await apiFetch("/api/issue", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          studentId: selectedStudentId,
          bookId: selectedBook,
          issueDate,
          dueDate,
          seatRequired: seatRequired === "Yes",
          seatId: selectedSeatId ? Number(selectedSeatId) : null,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not issue book.");
      }

      await Promise.all([
        loadBooks(),
        loadStudents(),
        loadIssueHistory(),
        loadFees(),
        loadSeats(),
      ]);

      setSelectedStudentId("");
      setSeatRequired("No");
      setSelectedSeatId("");
      setSelectedBook("");
      setIssueDate(getLocalDate());
      setDueDate("");

      setMessage("Book issued successfully!");
      addActivity("A book was issued successfully");

    } catch (err) {
      setMessage(err.message);
    }
  }


  // ================= RETURN BOOK =================

  async function returnBook(book) {
    try {
      const response = await apiFetch("/api/issues");
      if (!response.ok) throw new Error("Could not load issue history.");
      const issues = await response.json();
      const issue = issues.find((item) =>
        Number(item.bookId) === Number(book.id) && item.status === "Issued"
      );
      if (!issue) throw new Error("Active issue record not found.");

      const returnDate = getLocalDate();
      const fineAmount = getLateDays(issue.dueDate, returnDate) * FINE_PER_DAY;
      const responseReturn = await apiFetch(`/api/return/${issue.issueId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ returnDate, finePaid: false }),
      });
      const result = await responseReturn.json();
      if (!responseReturn.ok) throw new Error(result.error || "Could not return book.");

      await Promise.all([loadBooks(), loadIssueHistory(), loadFees(), loadSeats()]);
      setMessage(fineAmount > 0
        ? `Book returned. Fine ₹${fineAmount} is pending. Collect it from Fee Management.`
        : `${book.name} returned successfully!`);
      addActivity(`${book.name} returned to the library`);
    } catch (err) {
      setMessage(err.message);
    }
  }

  // ================= COLLECT PARTIAL / FULL FINE =================

  async function collectFine(item) {
    const pending = Number(item.pendingAmount || 0);
    if (pending <= 0) {
      setMessage("No pending fine for this book.");
      return;
    }
    if (!item.returnDate) {
      setMessage("Return the book first. Fine is calculated up to the return date.");
      return;
    }

    const entered = window.prompt(
      `Student: ${item.studentName} (${item.studentId})\nBook: ${item.bookName}\nTotal Fine: ₹${item.fine}\nAlready Paid: ₹${item.paidAmount}\nRemaining: ₹${pending}\n\nEnter amount received:`,
      String(pending)
    );
    if (entered === null) return;
    const amount = Number(entered);
    if (!Number.isFinite(amount) || amount <= 0 || amount > pending) {
      setMessage(`Enter an amount greater than ₹0 and not more than ₹${pending}.`);
      return;
    }

    try {
      const response = await apiFetch(`/api/collect-fine/${item.issueId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Payment update failed.");
      await Promise.all([loadFees(), loadIssueHistory()]);
      setMessage(`₹${amount} received. Remaining fine: ₹${result.pendingAmount}.`);
      addActivity(`₹${amount} fine payment received from ${item.studentName}`);
    } catch (err) {
      setMessage(err.message);
    }
  }

  // ================= STUDENT PROFILE =================

  async function openStudentProfile(student) {
    try {
      const response = await apiFetch(`/api/students/${encodeURIComponent(student.id)}/profile`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load student profile.");
      setStudentProfile(result);
    } catch (err) { setMessage(err.message); }
  }

  async function deleteStudent() {
    if (!editingStudent) return;
    const confirmed = window.confirm(`Delete ${editingStudent.name} (${editingStudent.id}) from active student records? Previous issue history and payments will be preserved.`);
    if (!confirmed) return;
    try {
      const response = await apiFetch(`/api/students/${encodeURIComponent(editingStudent.id)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not delete student.");
      setEditingStudent(null);
      await loadStudents();
      await loadSeats();
      setMessage(result.message);
      addActivity(`${editingStudent.name} removed from active students`);
    } catch (err) { setMessage(err.message); }
  }

  // ================= NAVIGATION =================

  function navigateTo(name) {
    setPage(name);
    setMessage("");
    setError("");
    setShowProfile(false);
    setStudentProfile(null);

    if (
      name === "Issue History" ||
      name === "Issued Books" ||
      name === "Issue / Return"
    ) {
      loadIssueHistory();
      loadStudents();
    }
    if (name === "Fee Management") {
      loadFees();
      loadIssueHistory();
    }
    if (name === "Books") loadBooks();
    if (name === "Students") loadStudents();
    if (name === "Seats") loadSeats();
    if (name === "Reservations") { loadReservations(); loadStudents(); loadBooks(); }
    if (name === "Membership") loadMemberships();
    if (name === "Recommendations") { loadRecommendations(); loadStudents(); loadBooks(); }
  }
    // ================= LOGIN SCREEN =================

  if (!isLoggedIn) {
    return (
      <div className="login-page">
        <div className="login-card">
          <div className="login-logo">📚</div>

          <h1>Smart Library</h1>
          <p>Management System</p>

          <h2>{needsAdminSetup ? "Create Admin Account" : showPasswordRecovery ? "Reset Admin Password" : "Admin Login"}</h2>

          <form onSubmit={needsAdminSetup ? handleAdminSetup : showPasswordRecovery ? handleAdminRecovery : handleLogin}>
            {showPasswordRecovery && !needsAdminSetup && (
              <div className="form-group">
                <label>One-time Recovery Code</label>
                <input
                  type="text"
                  placeholder="Enter code from backend terminal"
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  required
                />
              </div>
            )}

            <div className="form-group">
              <label>Username</label>
              <input
                type="text"
                placeholder="Enter username"
                value={needsAdminSetup ? setupUsername : showPasswordRecovery ? recoveryUsername : loginUsername}
                onChange={(e) => needsAdminSetup ? setSetupUsername(e.target.value) : showPasswordRecovery ? setRecoveryUsername(e.target.value) : setLoginUsername(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label>{showPasswordRecovery ? "New Password" : "Password"}</label>
              <input
                type="password"
                placeholder={showPasswordRecovery ? "Enter new password (min. 5 characters)" : "Enter password"}
                value={needsAdminSetup ? setupPassword : showPasswordRecovery ? recoveryPassword : loginPassword}
                onChange={(e) => needsAdminSetup ? setSetupPassword(e.target.value) : showPasswordRecovery ? setRecoveryPassword(e.target.value) : setLoginPassword(e.target.value)}
                minLength={5}
                required
              />
            </div>

            {loginError && (
              <p className="message">{loginError}</p>
            )}

            <button className="primary-button login-button" type="submit">
              {needsAdminSetup ? "Create Admin Account" : showPasswordRecovery ? "Reset Password" : "Login"}
            </button>
          </form>

          {!needsAdminSetup && (
            <button
              type="button"
              className="cancel-button"
              style={{ marginTop: "12px" }}
              onClick={() => { setShowPasswordRecovery((value) => !value); setLoginError(""); }}
            >
              {showPasswordRecovery ? "Back to Login" : "Forgot Password? Reset Admin Password"}
            </button>
          )}

          <p className="login-hint">
            {needsAdminSetup ? "First-time setup: username 3–30 characters, password at least 5 characters." : showPasswordRecovery ? "Get the one-time recovery code from the backend terminal after restarting the backend." : "Smart Library Admin Portal"}
          </p>
        </div>
      </div>
    );
  }

  // ================= MAIN WEBSITE =================

  return (
    <div className="layout">

      {/* SIDEBAR */}

      <aside className="sidebar">
        <div className="brand">
          <span className="brand-icon">📚</span>

          <div>
            <h2>Smart Library</h2>
            <small>Management System</small>
          </div>
        </div>

        <p className="menu-heading">MAIN MENU</p>

        <nav>
          {menu.map((item) => (
            <button
              key={item.name}
              className={
                page === item.name
                  ? "menu-item active"
                  : "menu-item"
              }
              onClick={() => navigateTo(item.name)}
            >
              <span className="menu-icon">{item.icon}</span>
              {item.name}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <p>Administrator</p>
          <strong>{adminUsername || "Library Admin"}</strong>
          <small>Smart Library</small>

          <button
            onClick={handleLogout}
            className="logout-button"
          >
            ↪ Logout
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT */}

      <main className="main">

        {/* TOP BAR */}

        <header className="topbar">
          <div>
            <h1>{page}</h1>
            <p>Smart Library Management System</p>
          </div>

          <div className="profile-container">
            <button
              className="user-label"
              onClick={() => setShowProfile(!showProfile)}
            >
              👤 {adminUsername || "Library Admin"} ⌄
            </button>

            {showProfile && (
              <div className="profile-dropdown">
                <div className="profile-info">
                  <strong>{adminUsername || "Library Admin"}</strong>
                  <small>Administrator</small>
                </div>

                <button
                  onClick={handleLogout}
                  className="logout-button"
                >
                  ↪ Logout
                </button>
              </div>
            )}
          </div>
        </header>

        {message && (
          <p className="message">{message}</p>
        )}

        {error && (
          <p className="message">{error}</p>
        )}

        {/* ================= DASHBOARD ================= */}

        {page === "Dashboard" && (
          <>
            <div className="welcome welcome-banner">
              <div className="welcome-content">
                <span className="welcome-tag">
                  LIBRARY OVERVIEW
                </span>

                <h2>Welcome to the Library 👋</h2>

                <p>
                  Manage your books, track issues and keep
                  your library running smoothly.
                </p>
              </div>

              <div className="welcome-art">🏛️</div>
            </div>

            {/* STATISTICS */}

            <div className="stats-grid">

              <button type="button" className="stat-card stat-card-button" onClick={() => { setBookStatusFilter("All"); navigateTo("Books"); }} title="View all books">
                <div className="stat-icon blue">▤</div>
                <div><p>Total Books</p><h2>{totalBookCopies}</h2></div>
              </button>

              <button type="button" className="stat-card stat-card-button" onClick={() => { setBookStatusFilter("Available"); navigateTo("Books"); }} title="View available books">
                <div className="stat-icon green">✓</div>
                <div><p>Available Books</p><h2>{availableBooks}</h2></div>
              </button>

              <button type="button" className="stat-card stat-card-button" onClick={() => { setIssuedStudentSearch(""); setIssuedStudentFilter("All"); navigateTo("Issued Books"); }} title="View issued books">
                <div className="stat-icon orange">↗</div>
                <div><p>Issued Books</p><h2>{issuedBooks}</h2></div>
              </button>

              <button type="button" className="stat-card stat-card-button" onClick={() => navigateTo("Students")} title="View registered students">
                <div className="stat-icon purple">👥</div>
                <div><p>Total Students</p><h2>{totalStudents}</h2></div>
              </button>

              <button type="button" className="stat-card stat-card-button" onClick={() => { setIssuedStudentSearch(""); setIssuedStudentFilter("All"); navigateTo("Issued Books"); }} title="View overdue and issued books">
                <div className="stat-icon orange">⚠</div>
                <div><p>Overdue Books</p><h2>{overdueBooks}</h2></div>
              </button>

              <button type="button" className="stat-card stat-card-button" onClick={() => { setFeeFilter("Pending"); navigateTo("Fee Management"); }} title="View pending fine details">
                <div className="stat-icon orange">₹</div>
                <div><p>Pending Fine</p><h2>₹{pendingFine}</h2></div>
              </button>

              <button type="button" className="stat-card stat-card-button" onClick={() => { setFeeFilter("Collected"); navigateTo("Fee Management"); }} title="View collected fine details">
                <div className="stat-icon green">₹</div>
                <div><p>Collected Fine</p><h2>₹{collectedFine}</h2></div>
              </button>

              <button type="button" className="stat-card stat-card-button" onClick={() => navigateTo("Seats")} title="View seat availability">
                <div className="stat-icon purple">▦</div>
                <div><p>Available Seats</p><h2>{availableSeats}</h2></div>
              </button>

            </div>

            {/* DASHBOARD BOTTOM */}

            <div className="dashboard-bottom">

              <section className="panel">
                <div className="panel-heading activity-heading">
                <h3>Recent Activity</h3>

                {activities.length > 10 && (
                  <button
                    type="button"
                    className="activity-toggle"
                    onClick={() => setShowAllActivities((previous) => !previous)}
                  >
                    {showAllActivities ? "Show Less" : "See All"}
                  </button>
                )}
              </div>

{(showAllActivities ? activities : activities.slice(0, 10)).map((activity, index) => (
  <div className="activity-row" key={activity.id || index}>
    <span className="activity-dot">•</span>

    <div className="activity-content">
      <span className="activity-message">{activity.message}</span>

      <small className="activity-time">
        {activity.createdAt
          ? new Date(
              activity.createdAt.replace(" ", "T") + "Z"
            ).toLocaleString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              hour12: true,
            })
          : "Date unavailable"}
      </small>
    </div>
  </div>
))}

              {activities.length === 0 && (
                <p className="empty-message">No recent activity available.</p>
              )}
              </section>

              <section className="panel quick-panel">
                <h3>Quick Overview</h3>

                <div className="overview-row">
                  <span>Available Books</span>
                  <strong>{availableBooks}</strong>
                </div>

                <div className="overview-row">
                  <span>Issued Books</span>
                  <strong>{issuedBooks}</strong>
                </div>

                <div className="overview-row">
                  <span>Overdue Books</span>
                  <strong>{overdueBooks}</strong>
                </div>

                <div className="overview-row">
                  <span>Total Students</span>
                  <strong>{totalStudents}</strong>
                </div>

                <div className="overview-row">
                  <span>Pending Fine</span>
                  <strong>₹{pendingFine}</strong>
                </div>

                <div className="overview-row">
                  <span>Collected Fine</span>
                  <strong>₹{collectedFine}</strong>
                </div>

                <div className="overview-row">
                  <span>Seats Occupied</span>
                  <strong>{occupiedSeats}</strong>
                </div>

                <div className="progress-section">
                  <div className="progress-label">
                    <span>Book Availability</span>
                    <strong>{bookAvailability}%</strong>
                  </div>

                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{
                        width: `${bookAvailability}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="progress-section">
                  <div className="progress-label">
                    <span>Seat Occupancy</span>
                    <strong>{seatOccupancy}%</strong>
                  </div>

                  <div className="progress-track">
                    <div
                      className="progress-fill occupancy-fill"
                      style={{
                        width: `${seatOccupancy}%`,
                      }}
                    />
                  </div>
                </div>

                <button
                  className="secondary-button"
                  onClick={() => navigateTo("Books")}
                >
                  View Books
                </button>
              </section>

            </div>

            <section className="panel" style={{ marginTop: "18px" }}>
              <h3>📊 Monthly Book Issues</h3>
              <p className="section-description">Issue activity for the last six months.</p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(0, 1fr))", gap: "14px", alignItems: "end", minHeight: "150px", paddingTop: "12px" }}>
                {monthlyIssueStats.map((item) => (
                  <div key={item.label} style={{ textAlign: "center", display: "flex", flexDirection: "column", justifyContent: "end", gap: "7px", height: "140px" }}>
                    <strong>{item.count}</strong>
                    <div title={`${item.count} books issued`} style={{ height: `${Math.max(5, (item.count / maxMonthlyIssues) * 95)}px`, background: "#9a6b45", borderRadius: "7px 7px 0 0", width: "70%", margin: "0 auto" }} />
                    <small>{item.label}</small>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {/* ================= BOOKS PAGE ================= */}

        {page === "Books" && (
          <section className="panel page-panel">

            <div className="panel-heading books-heading">
              <div>
                <h3>📚 Books Collection</h3>
                <p>Manage books and their availability.</p>
              </div>

              <div className="books-actions">
                <span className="count-label">
                  {books.length} books
                </span>

                <button
                  className="primary-button"
                  onClick={() => setShowAddBook(!showAddBook)}
                >
                  {showAddBook ? "Cancel" : "+ Add New Book"}
                </button>
              </div>
            </div>

            {showAddBook && (
              <div className="add-book-form">
                <h3>Add a New Book</h3>

                <div className="form-group">
                  <label>Book Name</label>
                  <input
                    type="text"
                    placeholder="Enter book name"
                    value={newBookName}
                    onChange={(e) =>
                      setNewBookName(e.target.value)
                    }
                  />
                </div>

                <div className="form-group">
                  <label>Author Name</label>
                  <input
                    type="text"
                    placeholder="Enter author name"
                    value={newBookAuthor}
                    onChange={(e) =>
                      setNewBookAuthor(e.target.value)
                    }
                  />
                </div>

                <div className="form-group">
                  <label>Total Copies</label>
                  <input type="number" min="1" value={newBookCopies} onChange={(e) => setNewBookCopies(e.target.value)} />
                </div>
                <div className="form-group cover-form-group">
                  <label>Book Cover Image (optional)</label>
                  <div className="cover-input-row">
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => readCoverFile(e.target.files?.[0], setNewBookCoverData)} />
                    <button type="button" className="secondary-button" disabled={coverSearchLoading} onClick={() => searchBookCover(newBookName, setNewBookCoverData, newBookAuthor)}>{coverSearchLoading ? "Searching..." : "Find cover automatically"}</button>
                  </div>
                  {newBookCoverData && <div className="cover-preview-wrap"><img className="cover-preview" src={newBookCoverData} alt="New book cover preview" /><button type="button" className="cancel-button" onClick={() => setNewBookCoverData("")}>Remove image</button></div>}
                  <small>Upload a JPG, PNG or WebP (max 3.5 MB), or search online by book title.</small>
                </div>

                <button
                  className="primary-button"
                  onClick={addBook}
                >
                  Add Book
                </button>
              </div>
            )}

            {editingBook && (
              <div className="edit-book-form">
                <h3>Edit Book</h3>

                <div className="form-group">
                  <label>Book ID</label>
                  <input
                    value={editBookId}
                    onChange={(e) =>
                      setEditBookId(e.target.value)
                    }
                  />
                </div>

                <div className="form-group">
                  <label>Book Name</label>
                  <input
                    value={editBookName}
                    onChange={(e) =>
                      setEditBookName(e.target.value)
                    }
                  />
                </div>

                <div className="form-group">
                  <label>Author</label>
                  <input
                    value={editBookAuthor}
                    onChange={(e) =>
                      setEditBookAuthor(e.target.value)
                    }
                  />
                </div>

                <div className="form-group">
                  <label>Total Copies</label>
                  <input type="number" min={editingBook?.issuedCopies || 1} value={editBookCopies} onChange={(e) => setEditBookCopies(e.target.value)} />
                  <small>Currently issued: {editingBook?.issuedCopies || 0}</small>
                </div>
                <div className="form-group cover-form-group">
                  <label>Replace Book Cover (optional)</label>
                  <div className="cover-input-row">
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => readCoverFile(e.target.files?.[0], setEditBookCoverData)} />
                    <button type="button" className="secondary-button" disabled={coverSearchLoading} onClick={() => searchBookCover(editBookName, setEditBookCoverData, editBookAuthor)}>{coverSearchLoading ? "Searching..." : "Find cover automatically"}</button>
                  </div>
                  {(editBookCoverData || editingBook?.coverImage) && <div className="cover-preview-wrap"><img className="cover-preview" src={editBookCoverData || editingBook.coverImage} alt="Book cover preview" /><button type="button" className="cancel-button" onClick={() => setEditBookCoverData("")}>Keep current image</button></div>}
                </div>

                <button
                  className="primary-button"
                  onClick={saveBookEdit}
                >
                  Save Changes
                </button>

                <button
                  className="cancel-button"
                  onClick={() => setEditingBook(null)}
                >
                  Cancel
                </button>
              </div>
            )}

            {/* SEARCH AND FILTER */}

            <div className="books-actions" style={{ margin: "16px 0" }}>
              <input
                className="search-input"
                type="text"
                placeholder="Search books or authors..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />

              <select
                value={bookStatusFilter}
                onChange={(e) =>
                  setBookStatusFilter(e.target.value)
                }
              >
                <option value="All">All statuses</option>
                <option value="Available">Available</option>
                <option value="Issued">Issued</option>
              </select>
            </div>

            <div className="book-card-grid">
              {books
                .filter((book) =>
                  `${book.name} ${book.author}`.toLowerCase().includes(search.toLowerCase()) &&
                  (bookStatusFilter === "All" ||
                    (bookStatusFilter === "Available" && Number(book.availableCopies) > 0) ||
                    (bookStatusFilter === "Issued" && Number(book.issuedCopies) > 0))
                )
                .map((book) => (
                  <article className="library-book-card" key={book.id}>
                    <div className="library-book-cover">
                      {book.coverImage ? <img src={book.coverImage} alt={`${book.name} cover`} onError={(e) => { e.currentTarget.style.display = "none"; e.currentTarget.nextSibling.style.display = "flex"; }} /> : null}
                      <div className="book-cover-fallback" style={{ display: book.coverImage ? "none" : "flex" }}><span>📚</span><small>SMART LIBRARY</small></div>
                    </div>
                    <div className="library-book-info">
                      <div className="library-book-topline"><span className="book-id-label">Book #{book.id}</span><span className={`status ${Number(book.availableCopies) > 0 ? "available-status" : "issued-status"}`}>{book.status}</span></div>
                      <h4>{book.name}</h4>
                      <p className="library-book-author">{book.author}</p>
                      <div className="book-card-rating"><span className="book-stars">{"★".repeat(Math.round(Number(book.averageRating || 0)))}{"☆".repeat(5 - Math.round(Number(book.averageRating || 0)))}</span><small>{Number(book.averageRating || 0).toFixed(1)} ({book.ratingCount || 0})</small></div>
                      <div className="book-card-copies"><span>Total <b>{book.totalCopies}</b></span><span>Available <b>{book.availableCopies}</b></span><span>Issued <b>{book.issuedCopies}</b></span></div>
                      <button className="small-button book-card-edit" onClick={() => startEditBook(book)}>Edit Book</button>
                    </div>
                  </article>
                ))}
              {books.filter((book) => `${book.name} ${book.author}`.toLowerCase().includes(search.toLowerCase()) && (bookStatusFilter === "All" || (bookStatusFilter === "Available" && Number(book.availableCopies) > 0) || (bookStatusFilter === "Issued" && Number(book.issuedCopies) > 0))).length === 0 && <p className="empty-books-message">No books match your search.</p>}
            </div>

          </section>
        )}
                {/* ================= STUDENTS PAGE ================= */}

        {page === "Students" && (
          <section className="panel page-panel">

            <div className="panel-heading">
              <div>
                <h3>👥 Registered Students</h3>
                <p>View and update registered student details.</p>
              </div>

              <span className="count-label">
                {students.length} students
              </span>
            </div>

            {editingStudent && (
              <div className="edit-student-form">
                <h3>Edit Student</h3>

                <div className="form-group">
                  <label>Student ID</label>
                  <input
                    value={editStudentId}
                    onChange={(e) =>
                      setEditStudentId(e.target.value)
                    }
                  />
                </div>

                <div className="form-group">
                  <label>Student Name</label>
                  <input
                    value={editStudentName}
                    onChange={(e) =>
                      setEditStudentName(e.target.value)
                    }
                  />
                </div>

                <div className="form-group">
                  <label>Registration Date</label>
                  <input
                    type="date"
                    value={editStudentRegistrationDate}
                    onChange={(e) => setEditStudentRegistrationDate(e.target.value)}
                  />
                </div>

                <button
                  className="primary-button"
                  onClick={saveStudentEdit}
                >
                  Update Student
                </button>

                <button
                  className="small-button"
                  style={{ background: "#a33b32", color: "white", marginLeft: "8px" }}
                  onClick={deleteStudent}
                >
                  Delete Student
                </button>

                <button
                  className="cancel-button"
                  onClick={() => setEditingStudent(null)}
                >
                  Cancel
                </button>
              </div>
            )}

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Student ID</th>
                    <th>Student Name</th>
                    <th>Registration Date</th>
                    <th>Action</th>
                  </tr>
                </thead>

                <tbody>
                  {students.map((student) => (
                    <tr key={student.id}>
                      <td>{student.id}</td>
                      <td>{student.name}</td>
                      <td>{student.registrationDate ? new Date(`${student.registrationDate}T00:00:00`).toLocaleDateString("en-IN") : "Not recorded"}</td>
                      <td>
                        <button
                          className="small-button"
                          onClick={() => startEditStudent(student)}
                        >
                          Edit
                        </button>
                        <button className="small-button" style={{ marginLeft: "6px" }} onClick={() => openStudentProfile(student)}>
                          Profile
                        </button>
                      </td>
                    </tr>
                  ))}

                  {students.length === 0 && (
                    <tr>
                      <td colSpan="3">
                        No students registered yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>



          </section>
        )}


        {/* ================= BOOK RESERVATIONS ================= */}
        {page === "Reservations" && (
          <section className="panel page-panel">
            <div className="panel-heading">
              <div><h3>📌 Book Reservation System</h3><p>Reserve unavailable books and manage the waiting queue.</p></div>
              <span className="count-label">{reservations.length} active reservations</span>
            </div>
            <div className="feature-form-grid">
              <div className="form-group">
                <label>Select Student</label>
                <select value={reservationStudentId} onChange={(e) => setReservationStudentId(e.target.value)}>
                  <option value="">Select Student</option>
                  {students.map((student) => <option key={student.id} value={student.id}>{student.name} ({student.id})</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Select Book</label>
                <select value={reservationBookId} onChange={(e) => setReservationBookId(e.target.value)}>
                  <option value="">Select Book</option>
                  {books.map((book) => <option key={book.id} value={book.id}>{book.name} — {book.availableCopies} available</option>)}
                </select>
              </div>
            </div>
            <button className="primary-button" onClick={addReservation}>Create Reservation</button>
            <h3 className="feature-subheading">Reservation Queue</h3>
            <div className="table-wrap">
              <table><thead><tr><th>Student</th><th>Book</th><th>Reserved On</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {reservations.map((item) => <tr key={item.id}>
                    <td>{item.studentName} <small>({item.studentId})</small></td><td>{item.bookName}</td><td>{item.reservedAt}</td>
                    <td><span className={`status ${item.status === "Ready" ? "available-status" : "issued-status"}`}>{item.status}</span></td>
                    <td><button className="small-button" onClick={() => cancelReservation(item.id)}>Cancel</button></td>
                  </tr>)}
                  {reservations.length === 0 && <tr><td colSpan="5">No active reservations.</td></tr>}
                </tbody>
              </table>
            </div>
            <p className="section-description">When a copy is returned, the oldest waiting reservation becomes Ready. A Ready reservation gets priority when that book is issued.</p>
          </section>
        )}

        {/* ================= STUDENT MEMBERSHIP ================= */}
        {page === "Membership" && (
          <section className="panel page-panel">
            <div className="panel-heading">
              <div><h3>🎫 Student Membership</h3><p>Manage membership plans, start dates and expiry dates.</p></div>
              <span className="count-label">{memberships.filter((m) => m.membershipStatus === "Active").length} active memberships</span>
            </div>
            {membershipEditId && (
              <div className="edit-student-form membership-edit-form">
                <h3>Update Membership — {membershipEditId}</h3>
                <div className="feature-form-grid">
                  <div className="form-group"><label>Membership Plan</label>
                    <select value={membershipType} onChange={(e) => setMembershipType(e.target.value)}>
                      <option>Standard</option><option>Premium</option><option>Annual</option><option>Semester</option>
                    </select>
                  </div>
                  <div className="form-group"><label>Start Date</label><input type="date" value={membershipStart} onChange={(e) => setMembershipStart(e.target.value)} /></div>
                  <div className="form-group"><label>Expiry Date</label><input type="date" value={membershipEnd} onChange={(e) => setMembershipEnd(e.target.value)} /></div>
                </div>
                <button className="primary-button" onClick={saveMembership}>Save Membership</button>
                <button className="cancel-button" onClick={() => setMembershipEditId("")}>Cancel</button>
              </div>
            )}
            <div className="table-wrap">
              <table><thead><tr><th>Student</th><th>Plan</th><th>Start Date</th><th>Expiry Date</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {memberships.map((item) => <tr key={item.id}>
                    <td>{item.name}<small className="table-subtext">{item.id}</small></td><td>{item.membershipType}</td><td>{item.membershipStart || "—"}</td><td>{item.membershipEnd || "—"}</td>
                    <td><span className={`status ${item.membershipStatus === "Active" ? "available-status" : "issued-status"}`}>{item.membershipStatus}</span></td>
                    <td><button className="small-button" onClick={() => startMembershipEdit(item)}>Edit</button></td>
                  </tr>)}
                  {memberships.length === 0 && <tr><td colSpan="6">No active students found.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ================= SMART RECOMMENDATIONS & RATINGS ================= */}
        {page === "Recommendations" && (
          <section className="panel page-panel">
            <div className="panel-heading">
              <div><h3>⭐ Smart Book Recommendations</h3><p>Recommendations combine borrowing popularity and student star ratings.</p></div>
              <span className="count-label">Top picks for your library</span>
            </div>
            <div className="rating-entry feature-form-grid">
              <div className="form-group"><label>Student</label>
                <select value={ratingStudentId} onChange={(e) => setRatingStudentId(e.target.value)}>
                  <option value="">Select Student</option>
                  {students.map((student) => <option key={student.id} value={student.id}>{student.name} ({student.id})</option>)}
                </select>
              </div>
              <div className="form-group"><label>Book to rate</label>
                <select value={ratingBookId} onChange={(e) => setRatingBookId(e.target.value)}>
                  <option value="">Select Book</option>
                  {books.map((book) => <option key={book.id} value={book.id}>{book.name}</option>)}
                </select>
              </div>
              <div className="form-group"><label>Your rating</label>
                <select value={ratingValue} onChange={(e) => setRatingValue(e.target.value)}>
                  <option value="5">★★★★★ — Excellent</option><option value="4">★★★★☆ — Very good</option><option value="3">★★★☆☆ — Good</option><option value="2">★★☆☆☆ — Fair</option><option value="1">★☆☆☆☆ — Poor</option>
                </select>
              </div>
              <div className="form-group rating-submit-wrap"><label> </label><button className="primary-button" onClick={submitBookRating}>Submit Rating</button></div>
            </div>
            <div className="recommendation-grid">
              {recommendations.map((book, index) => (
                <article className="recommendation-card" key={book.id}>
                  <span className="recommendation-rank">#{index + 1} Recommended</span>
                  <div className="recommendation-cover">
                    {book.coverImage ? <img src={book.coverImage} alt={`${book.name} cover`} onError={(e) => { e.currentTarget.style.display = "none"; e.currentTarget.nextSibling.style.display = "flex"; }} /> : null}
                    <div className="book-cover-fallback" style={{ display: book.coverImage ? "none" : "flex" }}><span>📚</span><small>SMART LIBRARY</small></div>
                  </div>
                  <h3>{book.name}</h3><p>{book.author}</p>
                  <div className="recommendation-stars"><span>{"★".repeat(Math.round(Number(book.averageRating || 0)))}{"☆".repeat(5 - Math.round(Number(book.averageRating || 0)))}</span> <strong>{Number(book.averageRating || 0).toFixed(1)}/5</strong></div>
                  <small>{book.ratingCount} ratings · {book.borrowCount} total borrows</small>
                </article>
              ))}
              {recommendations.length === 0 && <p>No recommendations available yet. Add books and start recording ratings and issues.</p>}
            </div>
          </section>
        )}

        {/* ================= ISSUE / RETURN PAGE ================= */}

        {page === "Issue / Return" && (
          <>

            <section className="panel page-panel">
              <h3>👨‍🎓 Register Student</h3>

              <p className="section-description">
                Register a student before issuing a book.
              </p>

              <div className="form-group">
                <label>Student ID</label>
                <input
                  type="text"
                  placeholder="Enter student ID"
                  value={newStudentId}
                  onChange={(e) =>
                    setNewStudentId(e.target.value)
                  }
                />
              </div>

              <div className="form-group">
                <label>Student Name</label>
                <input
                  type="text"
                  placeholder="Enter student name"
                  value={newStudentName}
                  onChange={(e) =>
                    setNewStudentName(e.target.value)
                  }
                />
              </div>

              <button
                className="primary-button"
                onClick={registerStudent}
              >
                Register Student
              </button>
            </section>

            {/* ISSUE BOOK */}

            <section className="panel page-panel">
              <h3>📚 Issue a Book</h3>

              <p className="section-description">
                Select a registered student, available book and dates.
              </p>

              <div className="form-group">
                <label>Select Registered Student</label>

                <select
                  value={selectedStudentId}
                  onChange={(e) =>
                    setSelectedStudentId(e.target.value)
                  }
                >
                  <option value="">Select Student</option>

                  {students.map((student) => (
                    <option
                      key={student.id}
                      value={student.id}
                    >
                      {student.name} ({student.id})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Select Book</label>

                <select
                  value={selectedBook}
                  onChange={(e) =>
                    setSelectedBook(e.target.value)
                  }
                >
                  <option value="">Select Book</option>

                  {books
                    .filter((book) => Number(book.availableCopies ?? (book.status === "Available" ? 1 : 0)) > 0)
                    .map((book) => (
                      <option
                        key={book.id}
                        value={book.id}
                      >
                        {book.name}
                      </option>
                    ))}
                </select>
              </div>

              <div className="form-group">
                <label>Issue Date</label>

                <input
                  type="date"
                  max={today}
                  value={issueDate}
                  onChange={(e) => {
                    const selectedDate = e.target.value;

                    setIssueDate(selectedDate);

                    if (dueDate && dueDate < selectedDate ) {
                      setDueDate("");
                    }
                  }}
                />
              </div>

              <div className="form-group">
                <label>Due Date</label>

                <input
                  type="date"
                  min={issueDate}
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  disabled={!issueDate}
                />
              </div>

              <div className="form-group">
                <label>Seat Required?</label>
                <select value={seatRequired} onChange={(e) => { setSeatRequired(e.target.value); setSelectedSeatId(""); }}>
                  <option value="No">No</option>
                  <option value="Yes">Yes</option>
                </select>
              </div>

              {seatRequired === "Yes" && (
                <div className="form-group">
                  <label>Select Available Seat</label>
                  {seats.find((seat) => String(seat.studentId) === String(selectedStudentId)) ? (
                    <p className="section-description">This student already has Seat {seats.find((seat) => String(seat.studentId) === String(selectedStudentId)).id}. It will be reused automatically.</p>
                  ) : (
                    <select value={selectedSeatId} onChange={(e) => setSelectedSeatId(e.target.value)}>
                      <option value="">Select Seat</option>
                      {seats.filter((seat) => !seat.occupied).map((seat) => <option key={seat.id} value={seat.id}>Seat {seat.id}</option>)}
                    </select>
                  )}
                  {seats.length > 0 && seats.every((seat) => seat.occupied) && !seats.some((seat) => String(seat.studentId) === String(selectedStudentId)) && <small>All seats are currently occupied.</small>}
                </div>
              )}

              <button
                className="primary-button"
                onClick={issueBook}
              >
                Issue Book
              </button>
            </section>

            {/* BOOKS STATUS */}

            <section className="panel page-panel">
              <h3>Books Status</h3>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Book ID</th>
                      <th>Book Name</th>
                      <th>Copies (Total / Available / Issued)</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {books.map((book) => (
                      <tr key={book.id}>
                        <td>{book.id}</td>
                        <td>{book.name}</td>

                        <td>{book.totalCopies} total · {book.availableCopies} available · {book.issuedCopies} issued</td>
                        <td>
                          <span
                            className={
                              book.status === "Available"
                                ? "status available-status"
                                : "status issued-status"
                            }
                          >
                            {book.status}
                          </span>
                        </td>

                        <td>
                          {Number(book.issuedCopies) > 0 ? (
                            <button
                              className="small-button"
                              onClick={() => returnBook(book)}
                            >
                              Return
                            </button>
                          ) : (
                            <span className="muted-text">
                              Available
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}

                    {books.length === 0 && (
                      <tr>
                        <td colSpan="5">No books available.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

          </>
        )}

        {/* ================= ISSUED BOOKS PAGE ================= */}

        {page === "Issued Books" && (() => {
          const activeBooks = issueHistory.filter((item) => {
            const searchText = issuedStudentSearch.trim().toLowerCase();

            const matchesStatus = item.status === "Issued";
            const matchesSearch =
              !searchText ||
              String(item.studentName || "").toLowerCase().includes(searchText) ||
              String(item.studentId || "").toLowerCase().includes(searchText);
            const matchesDropdown =
              issuedStudentFilter === "All" ||
              String(item.studentId) === String(issuedStudentFilter);

            return matchesStatus && matchesSearch && matchesDropdown;
          });

          return (
            <section className="panel page-panel issued-books-page">
              <div className="panel-heading">
                <div>
                  <h3>🎓 Currently Issued Books</h3>
                  <p>Books currently borrowed by registered students.</p>
                </div>

                <span className="count-label">
                  {activeBooks.length} Books Issued
                </span>
              </div>

              {/* SEARCH AND STUDENT DROPDOWN */}
              <div className="issued-search-controls">
                <div className="form-group">
                  <label>🔍 Search Student Name / ID</label>
                  <input
                    type="text"
                    placeholder="Enter student name or ID..."
                    value={issuedStudentSearch}
                    onChange={(e) => setIssuedStudentSearch(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label>👥 Select Student</label>
                  <select
                    value={issuedStudentFilter}
                    onChange={(e) => setIssuedStudentFilter(e.target.value)}
                  >
                    <option value="All">All Students</option>
                    {students.map((student) => (
                      <option key={student.id} value={student.id}>
                        {student.name} ({student.id})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  className="cancel-button"
                  onClick={() => {
                    setIssuedStudentSearch("");
                    setIssuedStudentFilter("All");
                  }}
                >
                  Reset
                </button>
              </div>

              {/* ISSUED BOOKS TABLE */}
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Issue ID</th>
                      <th>Student</th>
                      <th>Book Name</th>
                      <th>Issue Date</th>
                      <th>Due Date</th>
                      <th>Fine</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {activeBooks.map((item) => {
                      const fine = getFine(item);
                      const overdue = getLateDays(item.dueDate) > 0;

                      return (
                        <tr key={item.issueId}>
                          <td>#{item.issueId}</td>
                          <td>
                            <strong>{item.studentName}</strong>
                            <br />
                            <small>{item.studentId}</small>
                          </td>
                          <td>{item.bookName}</td>
                          <td>{item.issueDate}</td>
                          <td>
                            {editingDueDateId === item.issueId ? (
                              <input
                                type="date"
                                value={dueDateDraft}
                                min={item.issueDate}
                                onChange={(e) => setDueDateDraft(e.target.value)}
                                aria-label={`New due date for issue ${item.issueId}`}
                              />
                            ) : item.dueDate}
                          </td>
                          <td><strong>₹{fine}</strong></td>
                          <td>
                            <span className={overdue ? "status issued-status" : "status available-status"}>
                              {overdue ? "Overdue" : "Issued"}
                            </span>
                          </td>
                          <td>
                            {editingDueDateId === item.issueId ? (
                              <div className="due-date-actions">
                                <button type="button" className="small-button" disabled={savingDueDate} onClick={() => saveDueDate(item.issueId)}>
                                  {savingDueDate ? "Saving..." : "Save"}
                                </button>
                                <button type="button" className="cancel-button" disabled={savingDueDate} onClick={() => { setEditingDueDateId(null); setDueDateDraft(""); }}>Cancel</button>
                              </div>
                            ) : (
                              <button type="button" className="edit-button" onClick={() => { setEditingDueDateId(item.issueId); setDueDateDraft(item.dueDate); }}>
                                Edit Due Date
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}

                    {activeBooks.length === 0 && (
                      <tr>
                        <td colSpan="8" className="issued-empty">
                          {issuedStudentSearch || issuedStudentFilter !== "All"
                            ? "No issued books found for this student."
                            : "No books are currently issued."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })()}

       {/* ================= ISSUE HISTORY ================= */}

{page === "Issue History" && (() => {
  const historyData = issueHistory.map((item) => {
    const fine = getFine(item);
    const paidAmount = Number(item.paidAmount || 0);
    const pendingAmount = Math.max(0, fine - paidAmount);

    const paymentStatus =
      fine === 0
        ? "No Fine"
        : pendingAmount === 0
        ? "Paid"
        : paidAmount > 0
        ? "Partially Paid"
        : "Pending";

    return {
      ...item,
      fine,
      paidAmount,
      pendingAmount,
      paymentStatus,
    };
  });

  const totalFine = historyData.reduce(
    (sum, item) => sum + item.fine, 0
  );

  const totalPaid = historyData.reduce(
    (sum, item) => sum + item.paidAmount, 0
  );

  const totalPending = historyData.reduce(
    (sum, item) => sum + item.pendingAmount, 0
  );

  const returnedCount = historyData.filter(
    (item) => item.status === "Returned"
  ).length;

  const filteredHistory = historyData.filter((item) => {
    const query = historySearch.trim().toLowerCase();

    const matchesSearch =
      !query ||
      String(item.studentName).toLowerCase().includes(query) ||
      String(item.studentId).toLowerCase().includes(query) ||
      String(item.bookName).toLowerCase().includes(query) ||
      String(item.issueId).toLowerCase().includes(query);

    const matchesStatus =
      historyStatusFilter === "All" ||
      item.status === historyStatusFilter;

    const matchesPayment =
      historyPaymentFilter === "All" ||
      item.paymentStatus === historyPaymentFilter;

    return matchesSearch && matchesStatus && matchesPayment;
  });

  return (
    <>
      <section className="history-intro panel">
        <div>
          <span className="history-eyebrow">LIBRARY RECORDS</span>
          <h2>📋 Issue History</h2>
          <p>
            Track every issued and returned book, along with fine
            and payment details.
          </p>
        </div>

        <div className="history-total-badge">
          <strong>{issueHistory.length}</strong>
          <span>Total Records</span>
        </div>
      </section>

      {/* SUMMARY CARDS */}

      <section className="history-stats">
        <div className="history-stat">
          <span className="history-stat-icon">📚</span>
          <div>
            <p>Total Issues</p>
            <h3>{issueHistory.length}</h3>
          </div>
        </div>

        <div className="history-stat">
          <span className="history-stat-icon green">↩</span>
          <div>
            <p>Returned Books</p>
            <h3>{returnedCount}</h3>
          </div>
        </div>

        <div className="history-stat">
          <span className="history-stat-icon orange">₹</span>
          <div>
            <p>Pending Fine</p>
            <h3>₹{totalPending}</h3>
          </div>
        </div>

        <div className="history-stat">
          <span className="history-stat-icon green">✓</span>
          <div>
            <p>Collected Fine</p>
            <h3>₹{totalPaid}</h3>
          </div>
        </div>
      </section>

      {/* HISTORY TABLE */}

      <section className="panel page-panel history-panel">
        <div className="panel-heading">
          <div>
            <h3>All Transactions</h3>
            <p>
              Fine rate: ₹{FINE_PER_DAY} per overdue day.
              Total calculated fine: ₹{totalFine}
            </p>
          </div>

          <span className="count-label">
            {filteredHistory.length} Records
          </span>
        </div>

        {/* SEARCH AND FILTERS */}

        <div className="history-filters">
          <input
            type="text"
            placeholder="Search student, ID, book or issue ID..."
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
          />

          <select
            value={historyStatusFilter}
            onChange={(e) => setHistoryStatusFilter(e.target.value)}
          >
            <option value="All">All Book Status</option>
            <option value="Issued">Currently Issued</option>
            <option value="Returned">Returned</option>
          </select>

          <select
            value={historyPaymentFilter}
            onChange={(e) => setHistoryPaymentFilter(e.target.value)}
          >
            <option value="All">All Payments</option>
            <option value="Pending">Pending</option>
            <option value="Partially Paid">Partially Paid</option>
            <option value="Paid">Paid</option>
            <option value="No Fine">No Fine</option>
          </select>
        </div>

        <div className="table-wrap history-table-wrap">
          <table className="history-table">
            <thead>
              <tr>
                <th>Issue ID</th>
                <th>Student Details</th>
                <th>Book</th>
                <th>Issue Date</th>
                <th>Due Date</th>
                <th>Return Date</th>
                <th>Book Status</th>
                <th>Fine</th>
                <th>Payment</th>
              </tr>
            </thead>

            <tbody>
              {filteredHistory.map((item) => (
                <tr key={item.issueId}>
                  <td>
                    <span className="history-id">
                      #{item.issueId}
                    </span>
                  </td>

                  <td>
                    <div className="history-student">
                      <strong>{item.studentName}</strong>
                      <small>{item.studentId}</small>
                    </div>
                  </td>

                  <td>
                    <strong className="history-book">
                      {item.bookName}
                    </strong>
                  </td>

                  <td>{item.issueDate}</td>
                  <td>{item.dueDate}</td>
                  <td>{item.returnDate || "—"}</td>

                  <td>
                    <span
                      className={
                        item.status === "Returned"
                          ? "status available-status"
                          : "status issued-status"
                      }
                    >
                      {item.status}
                    </span>
                  </td>

                  <td>
                    <strong className="history-fine">
                      ₹{item.fine}
                    </strong>
                  </td>

                  <td>
                    <div className="history-payment">
                      <span
                        className={
                          item.paymentStatus === "Paid" ||
                          item.paymentStatus === "No Fine"
                            ? "status available-status"
                            : "status issued-status"
                        }
                      >
                        {item.paymentStatus}
                      </span>

                      {item.fine > 0 && (
                        <small>
                          ₹{item.paidAmount} / ₹{item.fine} paid
                        </small>
                      )}

                      {item.pendingAmount > 0 &&
                        item.status === "Returned" && (
                          <button
                            className="small-button"
                            onClick={() => collectFine(item)}
                          >
                            Collect Payment
                          </button>
                        )}
                    </div>
                  </td>
                </tr>
              ))}

              {filteredHistory.length === 0 && (
                <tr>
                  <td colSpan="9" className="history-empty">
                    No matching issue records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
})()}

        {/* ================= FEE MANAGEMENT ================= */}

        {page === "Fee Management" && (() => {
          const filteredFees = feeRecords.filter((item) => {
            const query = feeSearch.trim().toLowerCase();
            const matchesSearch = !query ||
              String(item.studentName).toLowerCase().includes(query) ||
              String(item.studentId).toLowerCase().includes(query) ||
              String(item.bookName).toLowerCase().includes(query);
            const matchesFilter = feeFilter === "All" ||
              (feeFilter === "Pending" && item.pendingAmount > 0) ||
              (feeFilter === "Collected" && item.paidAmount > 0) ||
              (feeFilter === "Partially Paid" && item.paymentStatus === "Partially Paid") ||
              (feeFilter === "Paid" && item.paymentStatus === "Paid");
            return matchesSearch && matchesFilter;
          });

          return (
            <section className="panel page-panel">
              <h3>💰 Fee Management</h3>
              <p className="section-description">Student-wise fine details, installment payments and payment history.</p>

              <div className="stats-grid">
                <div className="stat-card"><div className="stat-icon orange">₹</div><div><p>Total Pending</p><h2>₹{pendingFine}</h2></div></div>
                <div className="stat-card"><div className="stat-icon green">₹</div><div><p>Total Collected</p><h2>₹{collectedFine}</h2></div></div>
              </div>

              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", margin: "20px 0" }}>
                <input className="search-input" value={feeSearch} onChange={(e) => setFeeSearch(e.target.value)} placeholder="Search student, ID or book..." />
                <select value={feeFilter} onChange={(e) => setFeeFilter(e.target.value)}>
                  <option>Pending</option><option>Partially Paid</option><option>Paid</option><option>Collected</option><option>All</option>
                </select>
              </div>

              <div className="table-wrap">
                <table>
                  <thead><tr><th>Student</th><th>Book</th><th>Due / Return</th><th>Total Fine</th><th>Paid</th><th>Remaining</th><th>Status</th><th>Action</th></tr></thead>
                  <tbody>
                    {filteredFees.map((item) => (
                      <tr key={item.issueId}>
                        <td>{item.studentName}<br /><small>{item.studentId}</small></td>
                        <td>{item.bookName}</td>
                        <td>{item.dueDate}<br /><small>{item.returnDate ? `Returned: ${item.returnDate}` : "Not returned"}</small></td>
                        <td>₹{item.fine}</td>
                        <td>₹{item.paidAmount}</td>
                        <td>₹{item.pendingAmount}</td>
                        <td><span className={item.paymentStatus === "Paid" ? "status available-status" : "status issued-status"}>{item.paymentStatus}</span></td>
                        <td>
                          {item.pendingAmount > 0 && item.returnDate ? (
                            <button className="small-button" onClick={() => collectFine(item)}>Collect</button>
                          ) : item.pendingAmount > 0 ? (
                            <span className="muted-text">Return first</span>
                          ) : <span className="muted-text">Completed</span>}
                        </td>
                      </tr>
                    ))}
                    {filteredFees.length === 0 && <tr><td colSpan="8">No fee records found for this filter.</td></tr>}
                  </tbody>
                </table>
              </div>

              <h3 style={{ marginTop: "28px" }}>Payment History</h3>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Payment Date</th><th>Student</th><th>Book</th><th>Amount Received</th></tr></thead>
                  <tbody>
                    {feeRecords.flatMap((item) => (item.paymentHistory || []).map((payment) => ({ ...payment, studentName: item.studentName, studentId: item.studentId, bookName: item.bookName, issueId: item.issueId })))
                      .sort((a, b) => String(b.paymentDate).localeCompare(String(a.paymentDate)) || b.id - a.id)
                      .map((payment) => <tr key={payment.id}><td>{payment.paymentDate}</td><td>{payment.studentName}<br /><small>{payment.studentId}</small></td><td>{payment.bookName}</td><td>₹{payment.amount}</td></tr>)}
                    {feeRecords.every((item) => !(item.paymentHistory || []).length) && <tr><td colSpan="4">No payments recorded yet.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })()}

        {/* ================= ABOUT US ================= */}

        {page === "About Us" && (
          <section className="panel page-panel">
            <div className="welcome welcome-banner">
              <div className="welcome-content">
                <span className="welcome-tag">ABOUT OUR LIBRARY</span>
                <h2>Smart Library Management System</h2>
                <p>A student-friendly space that makes reading, learning and library operations simple and organised.</p>
              </div>
              <div className="welcome-art">📚</div>
            </div>

            <h3>Who We Are</h3>
            <p>We aim to provide students with an organised library experience through easy book discovery, issue and return tracking, seat management and transparent fine records.</p>

            <h3 style={{ marginTop: "24px" }}>Our Facilities</h3>
            <div className="stats-grid">
              {[
                ["📚", "Book Collection", "Browse and manage the available library books."],
                ["🔄", "Issue & Return", "Track which student has borrowed each book."],
                ["🎓", "Student Records", "Maintain student registration and borrowing history."],
                ["💺", "Seat Management", "View and update available and occupied seats."],
                ["💰", "Fine Management", "Track pending, partial and completed fine payments."],
                ["📊", "Dashboard", "See important library activity at a glance."],
              ].map(([icon, title, description]) => (
                <div className="panel" key={title}><h3>{icon} {title}</h3><p>{description}</p></div>
              ))}
            </div>

            <h3 style={{ marginTop: "24px" }}>Library Timings & Rules</h3>
            <div className="table-wrap"><table>
              <tbody>
                <tr><th>Opening Time</th><td>9:00 AM</td></tr>
                <tr><th>Closing Time</th><td>5:00 PM</td></tr>
                <tr><th>Working Days</th><td>Monday to Saturday</td></tr>
                <tr><th>Weekly Holiday</th><td>Sunday</td></tr>
                <tr><th>Late Return Fine</th><td>₹5 per day after the due date</td></tr>
                <tr><th>Book Issue</th><td>Subject to book availability and library records</td></tr>
                <tr><th>Seat Allocation</th><td>Subject to seat availability</td></tr>
              </tbody>
            </table></div>
            <p className="section-description" style={{ marginTop: "12px" }}>Note: Timings and rules shown here are suggested defaults. Update them to match your actual library policy before presenting the project.</p>

            <h3 style={{ marginTop: "24px" }}>Our Mission</h3>
            <p>To support a comfortable learning environment and make library services more accessible, transparent and efficient for every student.</p>
            
            <div className="about-creator">
  <p>Designed & Developed By</p>
  <h3>Shivam Rawat</h3>
  <small>Smart Library Management System</small>
</div>
          </section>
          
        )}

        {/* ================= SEATS ================= */}

        {page === "Seats" && (
          <section className="panel page-panel">

            <h3>💺 Library Seat Management</h3>

            <p className="section-description">
              Seats are assigned automatically when a book is issued with Seat Required set to Yes.
            </p>

            <div className="seat-summary">
              <span>Total Seats: {seats.length}</span>
              <span>Available: {availableSeats}</span>
              <span>Occupied: {occupiedSeats}</span>
            </div>

            <div className="seat-legend">
              <span>
                <i className="legend-box seat-free"></i>
                Available
              </span>

              <span>
                <i className="legend-box seat-taken"></i>
                Occupied
              </span>
            </div>

            <div className="seat-list">
              {seats.map((seat) => (
                <div
                  key={seat.id}
                  className={seat.occupied ? "seat seat-taken" : "seat seat-free"}
                >
                  <strong>{seat.id}</strong>
                  <small>{seat.occupied ? (seat.studentName || seat.studentId) : "Available"}</small>
                  {seat.occupied && seat.currentBooks && <small>Books: {seat.currentBooks}</small>}
                </div>
              ))}
            </div>

          </section>
        )}

        {studentProfile && (
          <div className="student-profile-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setStudentProfile(null); }}>
            <section className="student-profile-modal" role="dialog" aria-modal="true" aria-labelledby="student-profile-title">
              <div className="student-profile-modal-header">
                <div>
                  <span className="profile-eyebrow">STUDENT DETAILS</span>
                  <h2 id="student-profile-title">{studentProfile.student.name}</h2>
                  <p>{studentProfile.student.id}</p>
                </div>
                <button type="button" className="profile-close-button" onClick={() => setStudentProfile(null)} aria-label="Close student profile">×</button>
              </div>

              <div className="student-profile-summary">
                <div><span>Seat</span><strong>{studentProfile.seat ? `Seat ${studentProfile.seat.seatId}` : "Not allocated"}</strong></div>
                <div><span>Membership</span><strong>{studentProfile.student.membershipType || "Standard"}</strong></div>
                <div><span>Membership expiry</span><strong>{studentProfile.student.membershipEnd || "—"}</strong></div>
                <div><span>Total books borrowed</span><strong>{studentProfile.totalBorrowed ?? studentProfile.history.length}</strong></div>
                <div><span>Pending fine</span><strong>₹{studentProfile.pendingFine}</strong></div>
              </div>

              <h3>Currently Issued Books</h3>
              <div className="table-wrap profile-table-wrap">
                <table><thead><tr><th>Book</th><th>Issue Date</th><th>Due Date</th></tr></thead><tbody>
                  {(studentProfile.currentBooks || studentProfile.history.filter((item) => item.status === "Issued")).map((item) => <tr key={item.issueId}><td>{item.bookName}</td><td>{item.issueDate}</td><td>{item.dueDate}</td></tr>)}
                  {(studentProfile.currentBooks || studentProfile.history.filter((item) => item.status === "Issued")).length === 0 && <tr><td colSpan="3">No books currently issued.</td></tr>}
                </tbody></table>
              </div>

              <h3>Complete Borrowing History</h3>
              <div className="table-wrap profile-table-wrap">
                <table><thead><tr><th>Book</th><th>Issue Date</th><th>Due Date</th><th>Return Date</th><th>Status</th></tr></thead><tbody>
                  {studentProfile.history.map((item) => <tr key={item.issueId}><td>{item.bookName}</td><td>{item.issueDate}</td><td>{item.dueDate}</td><td>{item.returnDate || "—"}</td><td>{item.status}</td></tr>)}
                  {studentProfile.history.length === 0 && <tr><td colSpan="5">No borrowing history.</td></tr>}
                </tbody></table>
              </div>
            </section>
          </div>
        )}

        {/* ================= FOOTER ================= */}

        <footer className="footer">
          Smart Library Management System
        </footer>

      </main>
    </div>
  );
}

export default App;