import {
    loginUser,
    registerUser,
    logoutUser,
    getCurrentUser,
    refreshAccessToken
} from "../../services/authService";

import {
    setCredentials,
    setLoading,
    setError,
    setInitialized,
    clearAuth
} from "./authSlice";


// Restore session
export const restoreSession = () => async (dispatch, getState) => {
    if (getState().auth.initialized) return;

    dispatch(setLoading(true));

    try {
        await refreshAccessToken();

        const user = await getCurrentUser();

        dispatch(setCredentials(user));
    } catch {
        dispatch(clearAuth());
    } finally {
        dispatch(setInitialized());
    }
};


// Login
export const login = (credentials) => async (dispatch) => {
    dispatch(setLoading(true));

    try {
        const data = await loginUser(credentials);

        dispatch(setCredentials(data.user));

        return data;
    } catch (error) {
        dispatch(setError(
            error.response?.data?.message || "Login failed"
        ));

        throw error;
    }
};

// Register
export const register = (userData) => async (dispatch) => {
    dispatch(setLoading(true));

    try {
        const data = await registerUser(userData);

        dispatch(setCredentials(data.user));

        return data;
    } catch (error) {
        dispatch(setError(
            error.response?.data?.message || "Registration failed"
        ));

        throw error;
    }
};

// Logout
export const logout = () => async (dispatch) => {
    try {
        await logoutUser();
    } finally {
        dispatch(clearAuth());
    }
};