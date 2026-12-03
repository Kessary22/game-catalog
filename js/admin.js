// Админ-панель: CRUD-операции над коллекцией games. Доступ только для ADMIN_EMAIL.
import {
  auth, db, storage, ADMIN_EMAIL, GENRES, esc, authErrorText,
  onAuthStateChanged, signInWithEmailAndPassword, signOut,
  collection, doc, getDocs, addDoc, updateDoc, deleteDoc, query, orderBy, serverTimestamp,
  ref, uploadBytes, getDownloadURL
} from "./firebase.js";

const $ = (id) => document.getElementById(id);
let games = [];

/* ---------- Проверка прав доступа ---------- */
onAuthStateChanged(auth, (user) => {
  const isAdmin = !!user && user.email === ADMIN_EMAIL;
  $("panel").hidden = !isAdmin;
  $("denied").hidden = isAdmin;
  $("userBox").hidden = !user;
  $("adminEmail").textContent = user ? user.email : "";
  if (user && !isAdmin) $("deniedText").textContent = "У аккаунта " + user.email + " нет прав администратора. Войдите под другим аккаунтом.";
  else if (!user) $("deniedText").textContent = "Доступ только для администратора. Войдите в аккаунт.";
  if (isAdmin) loadGames();
});

$("adminLogin").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await signInWithEmailAndPassword(auth, $("aEmail").value.trim(), $("aPassword").value);
    $("aError").textContent = "";
  } catch (err) {
    $("aError").textContent = authErrorText(err);
  }
});
$("logoutBtn").addEventListener("click", () => signOut(auth));

/* ---------- READ: список игр ---------- */
async function loadGames() {
  const snap = await getDocs(query(collection(db, "games"), orderBy("title")));
  games = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  $("gamesTable").innerHTML = games.map((g) => `
    <tr>
      <td>${esc(g.title)}</td><td>${esc(g.genre)}</td><td>${esc(g.year || "—")}</td>
      <td>
        <button class="btn btn-ghost btn-small" data-edit="${esc(g.id)}">Изменить</button>
        <button class="btn btn-danger btn-small" data-del="${esc(g.id)}">Удалить</button>
      </td>
    </tr>`).join("") || `<tr><td colspan="4">Каталог пуст.</td></tr>`;
}

/* ---------- CREATE / UPDATE: форма ---------- */
$("gameForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("formMsg");
  msg.textContent = "";
  $("saveBtn").disabled = true;
  try {
    let imageUrl = $("fImageUrl").value.trim();
    const file = $("fFile").files[0];
    if (file) { // загрузка обложки в Firebase Storage
      const fileRef = ref(storage, `covers/${Date.now()}_${file.name}`);
      await uploadBytes(fileRef, file);
      imageUrl = await getDownloadURL(fileRef);
    }
    const steam = $("fSteam").value.trim();
    if (steam && !/^https?:\/\//i.test(steam)) {   // только http(s)-ссылки
      msg.textContent = "Ссылка на Steam должна начинаться с https://";
      return;
    }
    const data = {
      title: $("fTitle").value.trim(),
      genre: $("fGenre").value,
      year: Number($("fYear").value) || null,
      developer: $("fDev").value.trim(),
      description: $("fDesc").value.trim(),
      fullDescription: $("fFull").value.trim(),
      steamUrl: $("fSteam").value.trim(),
      imageUrl
    };
    const id = $("gameId").value;
    if (id) await updateDoc(doc(db, "games", id), data);                       // UPDATE
    else await addDoc(collection(db, "games"), { ...data, createdAt: serverTimestamp() }); // CREATE
    resetForm();
    await loadGames();
  } catch (err) {
    console.error(err);
    msg.textContent = "Ошибка сохранения: " + (err.code || err.message);
  } finally {
    $("saveBtn").disabled = false;
  }
});

function resetForm() {
  $("gameForm").reset();
  $("gameId").value = "";
  $("formTitle").textContent = "Добавить игру";
  $("cancelBtn").hidden = true;
}
$("cancelBtn").addEventListener("click", resetForm);

/* ---------- Кнопки «Изменить» и «Удалить» (DELETE) ---------- */
$("gamesTable").addEventListener("click", async (e) => {
  const editId = e.target.dataset.edit, delId = e.target.dataset.del;
  if (editId) {
    const g = games.find((x) => x.id === editId);
    $("gameId").value = g.id;
    $("fTitle").value = g.title || "";
    $("fGenre").value = g.genre || GENRES[0];
    $("fYear").value = g.year || "";
    $("fDev").value = g.developer || "";
    $("fDesc").value = g.description || "";
    $("fFull").value = g.fullDescription || "";
    $("fSteam").value = g.steamUrl || "";
    $("fImageUrl").value = g.imageUrl || "";
    $("formTitle").textContent = "Редактирование: " + g.title;
    $("cancelBtn").hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  if (delId) {
    const g = games.find((x) => x.id === delId);
    if (confirm(`Удалить игру «${g.title}»?`)) {
      await deleteDoc(doc(db, "games", delId));
      await loadGames();
    }
  }
});

/* ---------- Примеры игр для быстрого наполнения каталога ---------- */
const SAMPLE = [
  { title: "The Witcher 3: Wild Hunt", genre: "RPG", year: 2015, developer: "CD Projekt RED", description: "Ролевая игра в открытом мире: охотник на чудовищ Геральт ищет приёмную дочь." },
  { title: "Hades", genre: "Экшен", year: 2020, developer: "Supergiant Games", description: "Roguelike-экшен: сын Аида пытается сбежать из подземного царства." },
  { title: "Celeste", genre: "Платформер", year: 2018, developer: "Maddy Makes Games", description: "Сложный платформер о восхождении на гору и борьбе с тревогой." },
  { title: "Stardew Valley", genre: "Симулятор", year: 2016, developer: "ConcernedApe", description: "Фермерский симулятор: выращивайте урожай, дружите с жителями долины." },
  { title: "Portal 2", genre: "Головоломка", year: 2011, developer: "Valve", description: "Головоломка с порталами и кооперативным режимом." },
  { title: "Hollow Knight", genre: "Приключения", year: 2017, developer: "Team Cherry", description: "Метроидвания в подземном королевстве насекомых." },
  { title: "Civilization VI", genre: "Стратегия", year: 2016, developer: "Firaxis Games", description: "Пошаговая стратегия: постройте империю, которая выдержит испытание временем." },
  { title: "DOOM Eternal", genre: "Шутер", year: 2020, developer: "id Software", description: "Быстрый шутер от первого лица о войне с армиями ада." }
];
$("seedBtn").addEventListener("click", async () => {
  if (!confirm("Добавить 8 примеров игр в каталог?")) return;
  for (const g of SAMPLE) await addDoc(collection(db, "games"), { ...g, imageUrl: "", createdAt: serverTimestamp() });
  await loadGames();
});

GENRES.forEach((g) => $("fGenre").insertAdjacentHTML("beforeend", `<option>${esc(g)}</option>`));
