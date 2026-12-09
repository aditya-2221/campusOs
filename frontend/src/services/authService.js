import api, { setAccessToken, refreshAccessToken as sharedRefresh } from "./api";

// REGISTER
export const registerUser = async (userData) => {
    const { data } = await api.post("/auth/register", userData);

    setAccessToken(data.accessToken);

    return data;
};

// LOGIN
export const loginUser = async (credentials) => {
    const { data } = await api.post("/auth/login", credentials);

    setAccessToken(data.accessToken);

    return data;
};

// GET CURRENT USER
export const getCurrentUser = async () => {
    const { data } = await api.get("/auth/me");

    return data.user;
};

// REFRESH ACCESS TOKEN
// Uses the shared in-flight refresh from api.js so concurrent callers
// (page load + 401 retries) never fire parallel refresh requests.
export const refreshAccessToken = () => sharedRefresh();

// LOGOUT
export const logoutUser = async () => {
    try {
        await api.post("/auth/logout");
    } finally {
        setAccessToken(null);
    }
};