import { MotionConfig } from "framer-motion";
import { lazy } from "react";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { Layout } from "./components/Layout";
import { ToastProvider } from "./components/Toast";
import { AuthProvider } from "./components/Auth";
import Home from "./pages/Home";
const Plan = lazy(() => import("./pages/Plan"));
const ItineraryPage = lazy(() => import("./pages/Itinerary"));
const Shared = lazy(() => import("./pages/Shared"));
const Explore = lazy(() => import("./pages/Explore"));
const Ideas = lazy(() => import("./pages/Ideas"));
const Saved = lazy(() => import("./pages/Saved"));
const Profile = lazy(() => import("./pages/Profile"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Login = lazy(() => import("./pages/Login"));
const AuthCallback = lazy(() => import("./pages/AuthCallback"));

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/plan", element: <Plan /> },
      { path: "/date/:id", element: <ItineraryPage /> },
      { path: "/shared", element: <Shared /> },
      { path: "/explore", element: <Explore /> },
      { path: "/ideas", element: <Ideas /> },
      { path: "/saved", element: <Saved /> },
      { path: "/profile", element: <Profile /> },
      { path: "/login", element: <Login /> },
      { path: "/auth/callback", element: <AuthCallback /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </AuthProvider>
    </MotionConfig>
  );
}
