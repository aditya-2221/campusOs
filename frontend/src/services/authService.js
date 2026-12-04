import api, { setAccessToken } from "./api";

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
export const refreshAccessToken = async () => {
    const { data } = await api.post("/auth/refresh");

    setAccessToken(data.accessToken);

    return data.accessToken;
};

// LOGOUT
export const logoutUser = async () => {
    try {
        await api.post("/auth/logout");
    } finally {
        setAccessToken(null);
    }
};