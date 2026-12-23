# Quiz Arena frontend

A responsive React, Vite and Tailwind quiz lounge for the Quiz Arena API. It includes quiz discovery, sample practice quizzes, account screens, quiz editing, room creation and joining, live play, chat, and game history.

## Run locally

Use Node.js 20.19+ or 22.12+.

```sh
npm install
cp .env.example .env
npm run dev
```

Open http://localhost:5173. The default API origin is http://localhost:3000. Set `VITE_API_URL` to change it. The backend must allow the frontend origin for REST and Socket.IO connections.

The lounge shows clearly labeled sample quizzes when the API is unreachable or has no public quizzes. Sample practice runs locally and is not saved to game history. Hosting, accounts, and multiplayer require the backend and its database.

## Production build

```sh
npm run build
npm run preview
```

Configure your web host to serve `index.html` for client-side routes such as `/join/:code` and `/room/:code`. Set the backend's public app URL to the frontend URL so invite links open correctly.
