// Главный скрипт сайта: каталог, поиск, фильтры, оценки, авторизация, личный кабинет.
import {
  auth, db, ADMIN_EMAIL, GENRES, esc, authErrorText,
  onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, updateProfile,
  collection, doc, getDocs, setDoc, query, orderBy, serverTimestamp
} from "./firebase.js";

/* ---------- Состояние приложения ---------- */
let games = [];        // все игры из коллекции games
let ratings = [];      // все оценки из коллекции ratings
let currentUser = null;
let authMode = "login"; // "login" | "register"

/* ---------- Ссылки на элементы DOM ---------- */
const $ = (id) => document.getElementById(id);
const grid = $("gamesGrid"), statusEl = $("status");
const searchInput = $("searchInput"), genreFilter = $("genreFilter"), sortSelect = $("sortSelect");

/* ---------- Загрузка данных (async/await) ---------- */
async function loadData() {
  statusEl.textContent = "Загрузка каталога…";
  try {
    const gSnap = await getDocs(query(collection(db, "games"), orderBy("title")));
    games = gSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const rSnap = await getDocs(collection(db, "ratings"));
    ratings = rSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    render();
  } catch (err) {
    console.error(err);
    statusEl.textContent = "Не удалось загрузить каталог. Проверьте настройки Firebase и правила Firestore.";
  }
}

/* Средняя оценка игры и количество голосов */
function ratingOf(gameId) {
  const list = ratings.filter((r) => r.gameId === gameId);
  if (!list.length) return { avg: 0, count: 0 };
  const sum = list.reduce((s, r) => s + Number(r.value), 0);
  return { avg: sum / list.length, count: list.length };
}

function coverHtml(game) {
  const letter = esc((game.title || "?").trim().charAt(0).toUpperCase());
  return game.imageUrl
    ? `<div class="cover"><img src="${esc(game.imageUrl)}" alt="Обложка игры ${esc(game.title)}" loading="lazy"></div>`
    : `<div class="cover" aria-hidden="true">${letter}</div>`;
}

/* ---------- Отрисовка каталога ---------- */
function render() {
  const text = searchInput.value.trim().toLowerCase();
  const genre = genreFilter.value;

  let list = games.filter((g) =>
    (!text || (g.title || "").toLowerCase().includes(text)) &&
    (!genre || g.genre === genre)
  );

  const sort = sortSelect.value;
  list.sort((a, b) => {
    if (sort === "rating") return ratingOf(b.id).avg - ratingOf(a.id).avg;
    if (sort === "year") return (b.year || 0) - (a.year || 0);
    return (a.title || "").localeCompare(b.title || "", "ru");
  });

  statusEl.textContent = list.length ? `Найдено игр: ${list.length}` : "Ничего не найдено. Измените запрос или фильтр.";

  grid.innerHTML = list.map((g) => {
    const r = ratingOf(g.id);
    return `
      <article class="card">
        <a class="cover-link" href="game.html?id=${encodeURIComponent(g.id)}" aria-label="Открыть страницу игры ${esc(g.title)}">${coverHtml(g)}</a>
        <div class="card-body">
          <h3><a href="game.html?id=${encodeURIComponent(g.id)}">${esc(g.title)}</a></h3>
          <div class="meta">
            <span class="badge">${esc(g.genre)}</span>
            <span class="rating">★ ${r.count ? r.avg.toFixed(1) : "—"} <small>(${r.count})</small></span>
          </div>
          <a class="btn btn-ghost btn-small" href="game.html?id=${encodeURIComponent(g.id)}">Подробнее</a>
        </div>
      </article>`;
  }).join("");
}

/* ---------- Окно «Подробнее» и оценка игры ---------- */
function openGame(id) {
  const g = games.find((x) => x.id === id);
  if (!g) return;
  const r = ratingOf(id);
  const mine = currentUser ? ratings.find((x) => x.id === `${currentUser.uid}_${id}`) : null;

  $("gameDetails").innerHTML = `
    <div class="details">
      ${coverHtml(g)}
      <div>
        <h3>${esc(g.title)}</h3>
        <span class="badge">${esc(g.genre)}</span>
        <dl>
          <dt>Год</dt><dd>${esc(g.year || "—")}</dd>
          <dt>Разработчик</dt><dd>${esc(g.developer || "—")}</dd>
          <dt>Рейтинг</dt><dd class="rating">★ ${r.count ? r.avg.toFixed(1) : "—"} <small>(голосов: ${r.count})</small></dd>
        </dl>
        <p>${esc(g.description || "Описание пока не добавлено.")}</p>
        <strong>${currentUser ? "Ваша оценка" : "Войдите, чтобы поставить оценку"}</strong>
        <div class="stars" id="stars">
          ${[1, 2, 3, 4, 5].map((n) => `<button class="star ${mine && mine.value >= n ? "on" : ""}" data-value="${n}" aria-label="Оценка ${n}">★</button>`).join("")}
        </div>
        <p class="form-error" id="rateMsg"></p>
      </div>
    </div>`;
  $("gameDialog").dataset.gameId = id;
  $("gameDialog").showModal();
}

async function rateGame(gameId, value) {
  const msg = $("rateMsg");
  if (!currentUser) { msg.textContent = "Сначала войдите в аккаунт."; return; }
  try {
    // id документа = uid_gameId, поэтому у пользователя только одна оценка на игру
    const id = `${currentUser.uid}_${gameId}`;
    await setDoc(doc(db, "ratings", id), {
      gameId, userId: currentUser.uid, value, updatedAt: serverTimestamp()
    });
    const existing = ratings.find((r) => r.id === id);
    if (existing) existing.value = value; else ratings.push({ id, gameId, userId: currentUser.uid, value });
    render();
    openGame(gameId);
  } catch (err) {
    console.error(err);
    msg.textContent = "Не удалось сохранить оценку.";
  }
}

/* ---------- Личный кабинет ---------- */
function openProfile() {
  if (!currentUser) return;
  const my = ratings.filter((r) => r.userId === currentUser.uid);
  const items = my.map((r) => {
    const g = games.find((x) => x.id === r.gameId);
    return g ? `<li><span>${esc(g.title)}</span><span class="rating">${"★".repeat(r.value)}</span></li>` : "";
  }).join("");

  $("profileContent").innerHTML = `
    <p>E-mail: <strong>${esc(currentUser.email)}</strong></p>
    <form class="profile-form" id="profileForm">
      <label>Имя<input type="text" id="profileName" maxlength="30" value="${esc(currentUser.displayName || "")}"></label>
      <button class="btn" type="submit">Сохранить</button>
    </form>
    <p class="form-error" id="profileMsg"></p>
    <h3>Мои оценки (${my.length})</h3>
    <ul class="my-ratings">${items || "<li>Вы пока ничего не оценили.</li>"}</ul>`;
  $("profileDialog").showModal();
}

async function saveProfile(e) {
  e.preventDefault();
  const name = $("profileName").value.trim();
  try {
    await updateProfile(currentUser, { displayName: name });
    await setDoc(doc(db, "users", currentUser.uid), { email: currentUser.email, displayName: name }, { merge: true });
    $("profileMsg").textContent = "";
    $("profileDialog").close();
    updateAuthUi();
  } catch (err) {
    console.error(err);
    $("profileMsg").textContent = "Не удалось сохранить имя.";
  }
}

/* ---------- Авторизация ---------- */
function setAuthMode(mode) {
  authMode = mode;
  const reg = mode === "register";
  $("authTitle").textContent = reg ? "Регистрация" : "Вход";
  $("authSubmit").textContent = reg ? "Создать аккаунт" : "Войти";
  $("authSwitchText").textContent = reg ? "Уже есть аккаунт?" : "Нет аккаунта?";
  $("authSwitchBtn").textContent = reg ? "Войти" : "Зарегистрироваться";
  $("nameLabel").hidden = !reg;
  $("authPassword").autocomplete = reg ? "new-password" : "current-password";
  $("authError").textContent = "";
}

function openAuth(mode) {
  setAuthMode(mode);
  $("authForm").reset();
  $("authDialog").showModal();
}

async function submitAuth(e) {
  e.preventDefault(); // отменяем стандартную отправку формы
  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;
  $("authError").textContent = "";
  try {
    if (authMode === "register") {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      const name = $("authName").value.trim();
      if (name) await updateProfile(cred.user, { displayName: name });
      // профиль пользователя сохраняем в коллекцию users
      await setDoc(doc(db, "users", cred.user.uid), { email, displayName: name || "" });
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
    $("authDialog").close();
  } catch (err) {
    $("authError").textContent = authErrorText(err);
  }
}

/* Показываем/скрываем элементы в зависимости от состояния входа */
function updateAuthUi() {
  $("authBox").hidden = !!currentUser;
  $("userBox").hidden = !currentUser;
  $("adminLink").hidden = !(currentUser && currentUser.email === ADMIN_EMAIL);
  $("profileBtn").textContent = currentUser ? (currentUser.displayName || "Личный кабинет") : "Личный кабинет";
}

/* ---------- Обработчики событий ---------- */
$("loginBtn").addEventListener("click", () => openAuth("login"));
$("registerBtn").addEventListener("click", () => openAuth("register"));
$("authSwitchBtn").addEventListener("click", () => setAuthMode(authMode === "login" ? "register" : "login"));
$("authForm").addEventListener("submit", submitAuth);
$("logoutBtn").addEventListener("click", () => signOut(auth));
$("profileBtn").addEventListener("click", openProfile);
$("profileContent").addEventListener("submit", (e) => { if (e.target.id === "profileForm") saveProfile(e); });

searchInput.addEventListener("input", render);
genreFilter.addEventListener("change", render);
sortSelect.addEventListener("change", render);

// Делегирование событий: один обработчик на всю сетку карточек
grid.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-id]");
  if (btn) openGame(btn.dataset.id);
});
$("gameDetails").addEventListener("click", (e) => {
  const star = e.target.closest(".star");
  if (star) rateGame($("gameDialog").dataset.gameId, Number(star.dataset.value));
});

// Клик по затемнённому фону закрывает окно
document.querySelectorAll("dialog").forEach((d) =>
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); })
);

// Меню-бургер на мобильных устройствах
$("burger").addEventListener("click", () => {
  const open = $("nav").classList.toggle("open");
  $("burger").setAttribute("aria-expanded", String(open));
});
$("nav").addEventListener("click", () => { $("nav").classList.remove("open"); });

/* ---------- Запуск ---------- */
GENRES.forEach((g) => genreFilter.insertAdjacentHTML("beforeend", `<option value="${esc(g)}">${esc(g)}</option>`));

onAuthStateChanged(auth, (user) => {
  currentUser = user;
  updateAuthUi();
});
loadData();
