// Единая точка подключения Firebase SDK (модульный API v10, подключение через CDN).
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, signOut, updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, where, addDoc, setDoc, updateDoc,
  deleteDoc, query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getStorage, ref, uploadBytes, getDownloadURL
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";
import { firebaseConfig, ADMIN_EMAIL } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export { ADMIN_EMAIL };

export {
  onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, updateProfile,
  collection, doc, getDoc, getDocs, where, addDoc, setDoc, updateDoc, deleteDoc, query, orderBy, serverTimestamp,
  ref, uploadBytes, getDownloadURL
};

// Перевод кодов ошибок Firebase Auth в понятные сообщения.
export function authErrorText(err) {
  const map = {
    "auth/invalid-email": "Некорректный e-mail.",
    "auth/missing-password": "Введите пароль.",
    "auth/weak-password": "Пароль слишком простой (минимум 6 символов).",
    "auth/email-already-in-use": "Этот e-mail уже зарегистрирован.",
    "auth/invalid-credential": "Неверный e-mail или пароль.",
    "auth/user-not-found": "Пользователь не найден.",
    "auth/wrong-password": "Неверный пароль.",
    "auth/too-many-requests": "Слишком много попыток. Попробуйте позже."
  };
  return map[err.code] || "Ошибка: " + (err.message || err.code);
}

// Защита от внедрения HTML: всё, что пришло из базы, выводим через эту функцию.
export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

export const GENRES = ["RPG", "Экшен", "Приключения", "Стратегия", "Симулятор", "Платформер", "Шутер", "Головоломка", "Инди"];
