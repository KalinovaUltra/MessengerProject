# TG Chat (MessengerProject)

Веб-мессенджер, вдохновленный интерфейсом Telegram. Проект реализует архитектуру клиент-сервер: React-приложение взаимодействует с REST API, которое, в свою очередь, работает с базой данных PostgreSQL.

Приложение адаптировано под все три платформы: **веб (браузер)**, **десктоп**  и **мобильные устройства** .

## ✨ Основной функционал

- **Список каналов**: Отображение доступных чатов с аватарами, названиями и последними сообщениями.
- **Обмен сообщениями**: Просмотр истории сообщений и отправка новых сообщений в реальном времени.
- **Адаптивный интерфейс**: На десктопе — две колонки (список чатов + окно чата), на мобильных устройствах — поочередный показ экранов.
- **Профиль пользователя**: Просмотр и редактирование данных текущего пользователя.
- **Авторизация**: Возможность выйти из профиля и поменять текущего пользователя.
- **PWA (Progressive Web App)**: Возможность установки приложения на рабочий стол ПК или экран смартфона с работой в отдельном окне без интерфейса браузера.

## 🛠 Стек технологий

**Frontend:**
- React (с использованием TypeScript)
- Vite (сборщик)
- React Router (навигация)
- React Query / Zustand (управление состоянием и запросами к API)
- CSS Grid & Flexbox (адаптивная верстка)
- `vite-plugin-pwa` (поддержка PWA, манифест, Service Worker)

**Backend:**
- Node.js + Express
- TypeScript
- PostgreSQL (реляционная база данных)
- Библиотека `pg` для подключения к БД

**Мобильная и десктопная платформы:**
- PWA (установка на десктоп и мобилки)
- Ionic Capacitor (для потенциальной сборки нативного Android-приложения)

## Требования

- Node.js и npm
- PostgreSQL с доступными командами `psql` и `createdb`

## Создать базу данных

```sh
createdb -U postgres tgchat
```

Задайте пароль PostgreSQL (`123` в `server/.env`) в переменной `PGPASSWORD`,
затем примените схему и начальные данные из корня проекта:

```sh
npm run db:init
```

Для существующей базы примените миграции в порядке их номеров. Например:

```powershell
$env:PGPASSWORD = "123"
psql -U postgres -d tgchat -f server/migrations/001_add_user_password.sql
psql -U postgres -d tgchat -f server/migrations/002_chat_members_and_types.sql
psql -U postgres -d tgchat -f server/migrations/003_seed_chats_are_groups.sql
psql -U postgres -d tgchat -f server/migrations/004_message_file_url.sql
```

Миграция добавит типы чатов и владельцев, создаст состав участников и
подпишет всех существующих пользователей на уже существующие чаты.
Файлы сообщений сохраняются в `server/uploads`; допустимый размер вложения —
до 10 МБ.

Например, в PowerShell:

```powershell
$env:PGPASSWORD = "123"
npm run db:init
```

## Установить зависимости и запустить

```sh
npm install
npm install --prefix server
npm run dev
```

Команда запускает API на `http://localhost:3001` и Vite на
`http://localhost:5173`. Vite проксирует запросы `/api` на API-сервер.
Параметры подключения к PostgreSQL задаются в `server/.env`.
Для проверки в мобильном браузере откройте `http://<IP-компьютера>:5173`.
Vite проксирует API и `/uploads`, а ссылки на файлы формируются с адресом,
доступным телефону. При прямом подключении к API задайте
`VITE_API_BASE_URL=http://<IP-компьютера>:3001/api`.

## Нагрузочный тест сообщений

Запустите backend и PostgreSQL, затем выполните из корня проекта:

```sh
npm run load-test -- [количество-сообщений] [id-пользователя]
```

По умолчанию отправляется 1000 сообщений от пользователя с ID `1`. Запросы
отправляются пачками по 50 в канал `Load Test Channel`; результаты содержат
длительность, RPS и число ошибок.

## Собрать и проверить PWA

```sh
npm run build
```

Сборка создаёт manifest и service worker в `dist/`. Для проверки production
сборки запустите backend (`npm run dev --prefix server`) и в другом терминале:

```sh
npm run preview
```

Откройте адрес Vite Preview в браузере. Chrome поддерживает установку на
localhost или HTTPS; на iOS выберите «На экран Домой» в меню Safari.

## Android-приложение

Соберите web assets и синхронизируйте Capacitor:

```sh
npm run mobile:build
npx cap open android
```

В Android Studio дождитесь синхронизации Gradle и выберите **Build > Build
Bundle(s) / APK(s) > Build APK(s)**. Для запуска выберите Android-эмулятор в
списке устройств и нажмите **Run**. Также можно запустить и установить через
командную строку:

```sh
npx cap run android
```

Для телефона включите USB debugging, подключите устройство и подтвердите
разрешение на отладку. Убедитесь, что backend запущен и доступен телефону.
Эмулятор Android по умолчанию обращается к backend компьютера через
`10.0.2.2:3001`. Для физического телефона задайте доступный ему адрес backend
при сборке, например:

```powershell
$env:VITE_API_BASE_URL = "http://192.168.1.10:3001/api"
npm run mobile:build
```

Замените IP на адрес компьютера в локальной сети. Cleartext HTTP включён в
Android manifest только для тестирования; для production используйте HTTPS API
и отключите `android:usesCleartextTraffic`.

При подключении телефона по USB можно вместо IP включить port forwarding и
собрать приложение с localhost:

```powershell
adb reverse tcp:3001 tcp:3001
$env:VITE_API_BASE_URL = "http://localhost:3001/api"
npm run mobile:build
```
