# Как запустить WatchWPDDY

## 1. Нужно установить
- Node.js 20+
- Docker Desktop / Docker Engine с Compose

## 2. Запустить PostgreSQL
В папке проекта:

```bash
docker compose up -d postgres
```

## 3. Настроить env
Скопируйте `server/.env.example` в `server/.env` и при необходимости поменяйте `JWT_SECRET`.

Linux/macOS:
```bash
cp server/.env.example server/.env
```

Windows PowerShell:
```powershell
Copy-Item server/.env.example server/.env
```

## 4. Установить зависимости
Из корня проекта:

```bash
npm install
```

## 5. Создать Prisma Client и таблицы
```bash
npm run db:generate
npm run db:migrate
```

Для демо-данных:
```bash
npm run db:seed
```

Тестовые аккаунты после seed:
- `alex` / `Demo12345!`
- `maria` / `Demo12345!`

## 6. Запустить
```bash
npm run dev
```

Открыть:
`http://localhost:5173`

Backend:
`http://localhost:3001`

## Проверка двух пользователей
1. Откройте `http://localhost:5173` в обычном браузере.
2. Зарегистрируйте пользователя A.
3. Создайте комнату и добавьте YouTube или прямую MP4/WebM/OGG ссылку.
4. Скопируйте ссылку комнаты.
5. Откройте её в другом браузере/приватном окне как пользователь B.
6. Введите пароль комнаты, если он установлен.
7. Проверьте chat, очередь и play/pause/seek.

## Production local
Собрать frontend:
```bash
npm run build
```

Запустить backend, который раздаёт `client/dist`:
```bash
npm start
```

## Важно про источники видео
YouTube синхронизируется через официальный IFrame Player API.
Прямые MP4/WebM/OGG синхронизируются через HTML5 video.
VK/VK Video/Twitch определяются и открываются как внешние embeds, но точное управление зависит от разрешений конкретного источника. Сервис не скачивает видео, не проксирует его без необходимости и не обходит DRM/ограничения embedding.
