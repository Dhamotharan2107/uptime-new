import {
  createBrowserRouter,
  Navigate,
} from "react-router";
import Login from "./screens/Login";
import Register from "./screens/Register";
import Dashboard from "./screens/Dashboard";
import Vault from "./screens/Vault";
import Authenticator from "./screens/Authenticator";
import Storage from "./screens/Storage";
import Websites from "./screens/Websites";
import Settings from "./screens/Settings";
import Profile from "./screens/Profile";
import LockScreen from "./screens/LockScreen";
import Landing from "./screens/Landing";

const isAuthenticated = () => {
  return localStorage.getItem('isLoggedIn') === 'true';
};

const ProtectedRoute = ({ children }: { children: JSX.Element }) => {
  return isAuthenticated() ? children : <Navigate to="/login" replace />;
};

const Home = () => {
  return isAuthenticated() ? <Navigate to="/dashboard" replace /> : <Landing />;
};

export const router = createBrowserRouter([
  {
    path: "/",
    Component: Home,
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
    path: "/lock",
    Component: LockScreen,
  },
  {
    path: "/dashboard",
    element: <ProtectedRoute><Dashboard /></ProtectedRoute>,
  },
  {
    path: "/vault",
    element: <ProtectedRoute><Vault /></ProtectedRoute>,
  },
  {
    path: "/authenticator",
    element: <ProtectedRoute><Authenticator /></ProtectedRoute>,
  },
  {
    path: "/storage",
    element: <ProtectedRoute><Storage /></ProtectedRoute>,
  },
  {
    path: "/websites",
    element: <ProtectedRoute><Websites /></ProtectedRoute>,
  },
  {
    path: "/settings",
    element: <ProtectedRoute><Settings /></ProtectedRoute>,
  },
  {
    path: "/profile",
    element: <ProtectedRoute><Profile /></ProtectedRoute>,
  },
  // Features removed: keep old bookmarks landing somewhere useful.
  { path: "/notes", element: <Navigate to="/dashboard" replace /> },
  { path: "/daily", element: <Navigate to="/dashboard" replace /> },
  { path: "/activity", element: <Navigate to="/dashboard" replace /> },
  { path: "*", element: <Navigate to="/" replace /> },
]);
