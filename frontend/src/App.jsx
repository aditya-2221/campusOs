
import { Routes, Route } from "react-router-dom";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import ProtectedRoute from "./components/ProtectedRoutes.jsx";
import ExtensionGuard from "./components/ExtensionGuard";

import Profile from "./pages/Profile";
import Settings from "./pages/Settings";
import StudentDiscovery from "./pages/StudentDiscovery";
import PublicProfile from "./pages/PublicProfile";

function App() {
    return (
        <ExtensionGuard>
            <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route
                    path="/profile/:publicProfileId"
                    element={<PublicProfile />}
                />

                <Route element={<ProtectedRoute />}>
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/:tab" element={<Dashboard />} />
                    <Route path="/profile" element={<Profile />} />
                    <Route path="/settings" element={<Settings />} />
                    <Route path="/discover" element={<StudentDiscovery />} />
                </Route>

                <Route path="*" element={<Login />} />
            </Routes>
        </ExtensionGuard>
    );
}

export default App;
