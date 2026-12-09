
import axios from "axios";

const baseURL =
    import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1";

const api = axios.create({
    baseURL,
    withCredentials: true,
    headers: {
        "Content-Type": "application/json",
    },
});

// Keep access token in memory, not localStorage.
let accessToken = null;
let refreshPromise = null;
let onAuthFailure = null;

export const setAccessToken = (token) => {
    accessToken = token;
};

// Lets the app (e.g. the Redux store) react when the session is truly dead.
export const setAuthFailureHandler = (handler) => {
    onAuthFailure = handler;
};

// One refresh at a time. Parallel callers (page-load restore, several 401s at
// once) share the same request, so refresh-token rotation can't race itself.
export const refreshAccessToken = () => {
    refreshPromise ??= axios
        .post(`${baseURL}/auth/refresh`, null, { withCredentials: true })
        .then((res) => {
            accessToken = res.data.accessToken;
            return accessToken;
        })
        .finally(() => {
            refreshPromise = null;
        });

    return refreshPromise;
};

api.interceptors.request.use((config) => {
    if (accessToken) {
        config.headers.Authorization = `Bearer ${accessToken}`;
    }

    // Let the browser/Axios generate the multipart boundary.
    if (
        typeof FormData !== "undefined" &&
        config.data instanceof FormData
    ) {
        config.headers.delete("Content-Type");
    }

    return config;
});

// Wrong-password and similar 401s from these must not trigger a refresh.
const AUTH_URLS = ["/auth/login", "/auth/register", "/auth/refresh"];

api.interceptors.response.use(
    (response) => response,
    async (error) => {
        const original = error.config;
        const isAuthUrl = AUTH_URLS.some((url) =>
            original?.url?.includes(url)
        );

        if (
            error.response?.status === 401 &&
            original &&
            !original._retry &&
            !isAuthUrl
        ) {
            original._retry = true;

            try {
                const token = await refreshAccessToken();
                original.headers.Authorization = `Bearer ${token}`;

                return api(original);
            } catch (refreshError) {
                accessToken = null;
                onAuthFailure?.();

                return Promise.reject(refreshError);
            }
        }

        return Promise.reject(error);
    }
);

export default api;
