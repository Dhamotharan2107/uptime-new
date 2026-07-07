import { createBrowserRouter, Navigate } from "react-router";
import Login from "./screens/Login";
import Register from "./screens/Register";
import Dashboard from "./screens/Dashboard";
import Monitors from "./screens/Monitors";
import Vault from "./screens/Vault";
import Authenticator from "./screens/Authenticator";
import Activity from "./screens/Activity";
import Settings from "./screens/Settings";
import Profile from "./screens/Profile";
import Notes from "./screens/Notes";
import Daily from "./screens/Daily";
import Status from "./screens/Status";
import LockScreen from "./screens/LockScreen";
import Servers from "./screens/Servers";

const isAuthenticated = () => {
  return localStorage.getItem('isLoggedIn') === 'true';
};

const ProtectedRoute = ({ children }: { children: JSX.Element }) => {
  return isAuthenticated() ? children : <Navigate to="/login" replace />;
};

const RootRedirect = () => {
  return isAuthenticated() ? <Navigate to="/dashboard" replace /> : <Navigate to="/login" replace />;
};

export const router = createBrowserRouter([
  {
    path: "/",
    element: <RootRedirect />,
  },
  {
    path: "/login",
    Component: Login,
  },
  {
    path: "/register",
    Component: Register,
  },
  {
    path: "/status/:username",
    Component: Status,
  },
  {
    path: "/lock",
    Component: LockScreen,
  },
  {
    path: "/dashboard",
    element: <ProtectedRoute><Dashboard /></ProtectedRoute>,
  },
  {
    path: "/monitors",
    element: <ProtectedRoute><Monitors /></ProtectedRoute>,
  },
  {
    path: "/servers",
    element: <ProtectedRoute><Servers /></ProtectedRoute>,
  },
  {
    path: "/vault",
    element: <ProtectedRoute><Vault /></ProtectedRoute>,
  },
  {
    path: "/notes",
    element: <ProtectedRoute><Notes /></ProtectedRoute>,
  },
  {
    path: "/daily",
    element: <ProtectedRoute><Daily /></ProtectedRoute>,
  },
  {
    path: "/authenticator",
    element: <ProtectedRoute><Authenticator /></ProtectedRoute>,
  },
  {
    path: "/activity",
    element: <ProtectedRoute><Activity /></ProtectedRoute>,
  },
  {
    path: "/settings",
    element: <ProtectedRoute><Settings /></ProtectedRoute>,
  },
  {
    path: "/profile",
    element: <ProtectedRoute><Profile /></ProtectedRoute>,
  },
]);
