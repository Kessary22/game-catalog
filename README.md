# GameVault — каталог игр с рейтингами

Учебное веб-приложение: HTML5, CSS3, JavaScript (ES-модули), Firebase (Authentication, Cloud Firestore, Storage).

## Запуск за 6 шагов

1. Создайте проект в [Firebase Console](https://console.firebase.google.com/).
2. **Authentication → Sign-in method** → включите «Email/Password».
3. **Firestore Database → Create database** (режим production) → вкладка **Rules** → вставьте содержимое `firestore.rules` → Publish.
4. **Project settings → Your apps → Web (</>)** → скопируйте `firebaseConfig` в `js/firebase-config.js`.
5. В `js/firebase-config.js` и в `firestore.rules` (и `storage.rules`) замените `admin@example.com` на свой e-mail. Зарегистрируйтесь на сайте с этим e-mail — вы станете администратором.
6. Запустите локально через Live Server (VS Code) — открывать файл двойным кликом нельзя, ES-модули работают только по http(s).
   Откройте `admin.html`, нажмите «Добавить примеры игр».

Загрузка обложек файлом требует включённого Firebase Storage (в новых проектах — тариф Blaze).
Без него вставляйте ссылку на картинку в поле «Ссылка на обложку».

## Деплой

**Netlify:** Add new site → Import from Git → выберите репозиторий → Build command пустой, Publish directory `.`.
**Vercel:** Add New Project → импорт репозитория → Framework preset «Other».
После деплоя добавьте домен сайта в **Authentication → Settings → Authorized domains**.

## Структура

```
├── index.html          главная и каталог
├── admin.html          админ-панель
├── css/style.css
├── js/
│   ├── firebase-config.js   ключи проекта и e-mail админа
│   ├── firebase.js          подключение SDK
│   ├── script.js            логика сайта
│   └── admin.js             логика админ-панели
├── firestore.rules
└── storage.rules
```
