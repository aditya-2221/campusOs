
import { useEffect } from "react";
import { Routes, Route } from "react-router-dom";
import { useDispatch } from "react-redux";

import { restoreSession } from "./features/auth/authActions";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import ProtectedRoute from "./components/ProtectedRoutes.jsx";
import Profile from "./pages/Profile";
import Settings from "./pages/Settings";
import StudentDiscovery from "./pages/StudentDiscovery";
import PublicProfile from "./pages/PublicProfile";
function App() {
    const dispatch = useDispatch();

    useEffect(() => {
        dispatch(restoreSession());
    }, [dispatch]);

    return (
        <Routes>
            {/* Public routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/profile/:publicProfileId" element={<PublicProfile />} />

            {/* Protected dashboard and tabs */}
            <Route element={<ProtectedRoute />}>
                <Route path="/" element={<Dashboard />} />
                <Route path="/:tab" element={<Dashboard />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/discover" element={<StudentDiscovery />} />
                {/* <Route path="/profile/:publicProfileId" element={<UserProfile />} /> */}
            </Route>

            <Route path="*" element={<Login />} />
        </Routes>
    );
}

export default App;
