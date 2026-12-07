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
import PrivacyPolicy from "./pages/PrivacyPolicy";

function App() {
    return (
        <Routes>
            {/* Public: must work without login and without the extension
                (e.g. for the Chrome Web Store listing), so it sits outside ExtensionGuard. */}
            <Route path="/privacy-policy" element={<PrivacyPolicy />} />

            <Route
                path="*"
                element={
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
                }
            />
        </Routes>
    );
}

export default App;
