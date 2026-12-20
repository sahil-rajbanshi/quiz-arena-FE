import { Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { RequireAuth } from './components/layout/RequireAuth';
import { RoomPage } from './features/room/RoomPage';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { MyQuizzesPage } from './pages/MyQuizzesPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ProfilePage } from './pages/ProfilePage';
import { QuizDetailPage } from './pages/QuizDetailPage';
import { QuizEditorPage } from './pages/QuizEditorPage';
import { QuizzesPage } from './pages/QuizzesPage';
import { RegisterPage } from './pages/RegisterPage';
import { StatusPage } from './pages/StatusPage';
import { UserProfilePage } from './pages/UserProfilePage';

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="quizzes" element={<QuizzesPage />} />
        <Route
          path="quizzes/new"
          element={
            <RequireAuth>
              <QuizEditorPage />
            </RequireAuth>
          }
        />
        <Route
          path="quizzes/mine"
          element={
            <RequireAuth>
              <MyQuizzesPage />
            </RequireAuth>
          }
        />
        <Route path="quizzes/:id" element={<QuizDetailPage />} />
        <Route
          path="quizzes/:id/edit"
          element={
            <RequireAuth>
              <QuizEditorPage />
            </RequireAuth>
          }
        />

        {/* Invite links (/join/:code?t=token) and direct room URLs share one page. */}
        <Route path="join/:code" element={<RoomPage />} />
        <Route path="rooms/:code" element={<RoomPage />} />

        <Route
          path="history"
          element={
            <RequireAuth>
              <HistoryPage />
            </RequireAuth>
          }
        />
        <Route
          path="profile"
          element={
            <RequireAuth>
              <ProfilePage />
            </RequireAuth>
          }
        />
        <Route path="users/:id" element={<UserProfilePage />} />
        <Route path="status" element={<StatusPage />} />

        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
