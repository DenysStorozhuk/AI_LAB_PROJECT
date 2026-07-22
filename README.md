# AI Day Planner

AI-планер дня у стилі Todoist. Вивалюєш усе, що в голові (текстом або голосом) —
Claude розбирає це на структуровані задачі (пріоритет, час, дедлайн) і формує
план на сьогодні з урахуванням денної «місткості» у 8 годин.

Потік: **Capture → Inbox → Today**.

## Запуск локально

```bash
npm install
cp .env.example .env.local   # встав туди свій ANTHROPIC_API_KEY
npm run dev
```

Відкрий http://localhost:3000 (на телефоні краще через тунель, напр. `npx ngrok http 3000`,
щоб перевірити мікрофон і мобільний UX — Web Speech API вимагає https або localhost).

## Деплой на Vercel

1. Заведи порожній репозиторій на GitHub і запуш цей проєкт:
   ```bash
   git init
   git add .
   git commit -m "AI day planner MVP"
   git branch -M main
   git remote add origin <URL_ТВОГО_РЕПО>
   git push -u origin main
   ```
2. На [vercel.com](https://vercel.com) → New Project → імпортуй цей репозиторій (увійди через GitHub).
3. У Project Settings → Environment Variables додай:
   - `ANTHROPIC_API_KEY` = твій ключ з [console.anthropic.com](https://console.anthropic.com) (Settings → API Keys).
4. Deploy. Vercel сам збирає Next.js (`npm run build`) і видає публічний URL.
5. Кожен наступний `git push` в `main` автоматично оновлює прод.

## Як влаштована AI-частина

- `app/api/parse/route.ts` — серверний route, який шле сирий текст у Claude
  (`claude-haiku-4-5-20251001`) і просить повернути JSON-масив задач з полями
  `title`, `priority`, `estimatedMinutes`, `deadline`. Ключ живе лише в
  env-змінній на сервері, ніколи не потрапляє в браузер чи git.
- `lib/planner.ts` — детермінований алгоритм формування «Today»: спершу
  прострочені/задачі на сьогодні, потім за пріоритетом, потім за часом
  створення, поки не заповниться денна місткість (8 год за замовчуванням).

## Відомі обмеження MVP

- Дані зберігаються в `localStorage` браузера (без бекенду/акаунтів) — це
  свідомий вибір для MVP, дані живуть на конкретному пристрої.
- Диктування голосом працює через Web Speech API — підтримується в Chrome/Edge,
  не підтримується в Safari/Firefox (кнопка мікрофона просто не зʼявляється).
