// Страница игры: полное описание, оценка и комментарии.
import {
  auth, db, ADMIN_EMAIL, esc, authErrorText,
  onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, updateProfile,
  collection, doc, getDoc, getDocs, where, addDoc, setDoc, deleteDoc, query, serverTimestamp
} from "./firebase.js";

const $ = (id) => document.getElementById(id);
const gameId = new URLSearchParams(location.search).get("id");
let game = null, ratings = [], comments = [], currentUser = null, authMode = "login";

/* ---------- Загрузка данных ---------- */
async function load() {
  if (!gameId) { $("status").textContent = "Игра не выбрана."; return; }
  try {
    const snap = await getDoc(doc(db, "games", gameId));
    if (!snap.exists()) { $("status").textContent = "Игра не найдена."; return; }
    game = { id: snap.id, ...snap.data() };
    // запросы по одному полю: сложные индексы не нужны, сортируем на клиенте
    const r = await getDocs(query(collection(db, "ratings"), where("gameId", "==", gameId)));
    ratings = r.docs.map((d) => ({ id: d.id, ...d.data() }));
    const c = await getDocs(query(collection(db, "comments"), where("gameId", "==", gameId)));
    comments = c.docs.map((d) => ({ id: d.id, ...d.data() }));
    document.title = game.title + " — GameVault";
    $("status").hidden = true;
    $("game").hidden = false;
    render();
  } catch (err) {
    console.error(err);
    $("status").textContent = "Не удалось загрузить игру. Проверьте правила Firestore.";
  }
}

const toDate = (v) => (v && v.toDate ? v.toDate() : v ? new Date(v) : new Date());
const fmt = (d) => d.toLocaleString("ru-RU", { dateStyle: "medium", timeStyle: "short" });

function ratingInfo() {
  const n = ratings.length;
  return { n, avg: n ? ratings.reduce((s, r) => s + Number(r.value), 0) / n : 0 };
}

/* ---------- Отрисовка страницы ---------- */
function render() {
  const g = game, r = ratingInfo();
  const mine = currentUser ? ratings.find((x) => x.userId === currentUser.uid) : null;
  const cover = g.imageUrl
    ? `<div class="cover"><img src="${esc(g.imageUrl)}" alt="Обложка игры ${esc(g.title)}"></div>`
    : `<div class="cover" aria-hidden="true">${esc((g.title || "?").charAt(0).toUpperCase())}</div>`;
  const paragraphs = (g.fullDescription || "").split(/\n\s*\n/).filter(Boolean)
    .map((p) => `<p>${esc(p)}</p>`).join("");

  const sorted = [...comments].sort((a, b) => toDate(b.createdAt) - toDate(a.createdAt));
  const isAdmin = currentUser && currentUser.email === ADMIN_EMAIL;

  $("game").innerHTML = `
    <div class="game-top">
      ${cover}
      <div>
        <h1>${esc(g.title)}</h1>
        <span class="badge">${esc(g.genre)}</span>
        <dl>
          <dt>Год выхода</dt><dd>${esc(g.year || "—")}</dd>
          <dt>Разработчик</dt><dd>${esc(g.developer || "—")}</dd>
          <dt>Рейтинг</dt><dd class="rating">★ ${r.n ? r.avg.toFixed(1) : "—"} <small>(голосов: ${r.n})</small></dd>
        </dl>
        <p class="lead">${esc(g.description || "")}</p>
        ${/^https?:\/\//i.test(g.steamUrl || "") ? `<p><a class="btn" href="${esc(g.steamUrl)}" target="_blank" rel="noopener noreferrer">Открыть в Steam ↗</a></p>` : ""}
        <div class="rate-box">
          <strong>${currentUser ? "Ваша оценка" : "Войдите, чтобы поставить оценку"}</strong>
          <div class="stars" id="stars">
            ${[1, 2, 3, 4, 5].map((n) => `<button class="star ${mine && mine.value >= n ? "on" : ""}" data-value="${n}" aria-label="Оценка ${n}">★</button>`).join("")}
          </div>
          <p class="form-error" id="rateMsg"></p>
        </div>
      </div>
    </div>

    <section class="full-text">
      <h2>Об игре</h2>
      ${paragraphs || "<p>Полное описание пока не добавлено.</p>"}
    </section>

    <section class="comments">
      <h2>Комментарии (${comments.length})</h2>
      ${currentUser ? `
        <form class="comment-form" id="commentForm">
          <textarea id="commentText" rows="3" maxlength="500" placeholder="Напишите, что вы думаете об игре…" required></textarea>
          <p class="form-error" id="commentMsg"></p>
          <button class="btn" type="submit">Отправить</button>
        </form>` : `<p class="status">Чтобы оставить комментарий, <button class="link" id="loginLink">войдите</button> в аккаунт.</p>`}
      <div id="commentList">
        ${sorted.map((c) => `
          <div class="comment">
            <div class="comment-head">
              <strong>${esc(c.userName || "Игрок")}</strong>
              <span>${fmt(toDate(c.createdAt))}</span>
            </div>
            <p>${esc(c.text)}</p>
            ${currentUser && (c.userId === currentUser.uid || isAdmin) ? `<button class="btn btn-danger btn-small" data-del="${esc(c.id)}">Удалить</button>` : ""}
          </div>`).join("") || "<p class='status'>Комментариев пока нет. Будьте первым!</p>"}
      </div>
    </section>`;
}

/* ---------- Оценка ---------- */
async function rate(value) {
  if (!currentUser) { $("rateMsg").textContent = "Сначала войдите в аккаунт."; return; }
  try {
    const id = `${currentUser.uid}_${gameId}`;
    await setDoc(doc(db, "ratings", id), { gameId, userId: currentUser.uid, value, updatedAt: serverTimestamp() });
    const ex = ratings.find((x) => x.id === id);
    if (ex) ex.value = value; else ratings.push({ id, gameId, userId: currentUser.uid, value });
    render();
  } catch (err) { console.error(err); $("rateMsg").textContent = "Не удалось сохранить оценку."; }
}

/* ---------- Комментарии ---------- */
async function addComment(e) {
  e.preventDefault();
  const text = $("commentText").value.trim();
  if (!text) { $("commentMsg").textContent = "Введите текст комментария."; return; }
  try {
    const data = {
      gameId, text, userId: currentUser.uid,
      userName: currentUser.displayName || currentUser.email.split("@")[0],
      createdAt: serverTimestamp()
    };
    const ref = await addDoc(collection(db, "comments"), data);
    comments.push({ ...data, id: ref.id, createdAt: new Date() });
    render();
  } catch (err) { console.error(err); $("commentMsg").textContent = "Не удалось отправить комментарий."; }
}

async function removeComment(id) {
  if (!confirm("Удалить комментарий?")) return;
  try {
    await deleteDoc(doc(db, "comments", id));
    comments = comments.filter((c) => c.id !== id);
    render();
  } catch (err) { console.error(err); alert("Не удалось удалить комментарий."); }
}

/* ---------- Обработчики (делегирование событий) ---------- */
$("game").addEventListener("click", (e) => {
  const star = e.target.closest(".star");
  if (star) rate(Number(star.dataset.value));
  const del = e.target.closest("[data-del]");
  if (del) removeComment(del.dataset.del);
  if (e.target.id === "loginLink") openAuth("login");
});
$("game").addEventListener("submit", (e) => { if (e.target.id === "commentForm") addComment(e); });

/* ---------- Авторизация ---------- */
function setAuthMode(mode) {
  authMode = mode;
  const reg = mode === "register";
  $("authTitle").textContent = reg ? "Регистрация" : "Вход";
  $("authSubmit").textContent = reg ? "Создать аккаунт" : "Войти";
  $("authSwitchText").textContent = reg ? "Уже есть аккаунт?" : "Нет аккаунта?";
  $("authSwitchBtn").textContent = reg ? "Войти" : "Зарегистрироваться";
  $("nameLabel").hidden = !reg;
  $("authError").textContent = "";
}
function openAuth(mode) { setAuthMode(mode); $("authForm").reset(); $("authDialog").showModal(); }

$("loginBtn").addEventListener("click", () => openAuth("login"));
$("registerBtn").addEventListener("click", () => openAuth("register"));
$("authSwitchBtn").addEventListener("click", () => setAuthMode(authMode === "login" ? "register" : "login"));
$("logoutBtn").addEventListener("click", () => signOut(auth));
$("authDialog").addEventListener("click", (e) => { if (e.target === $("authDialog")) $("authDialog").close(); });
$("authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("authEmail").value.trim(), password = $("authPassword").value;
  try {
    if (authMode === "register") {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      const name = $("authName").value.trim();
      if (name) await updateProfile(cred.user, { displayName: name });
      await setDoc(doc(db, "users", cred.user.uid), { email, displayName: name || "" });
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
    $("authDialog").close();
  } catch (err) { $("authError").textContent = authErrorText(err); }
});

onAuthStateChanged(auth, (user) => {
  currentUser = user;
  $("authBox").hidden = !!user;
  $("userBox").hidden = !user;
  $("userName").textContent = user ? (user.displayName || user.email) : "";
  if (game) render();
});

load();
