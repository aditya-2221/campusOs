import api from "./api";

// Get logged-in student's profile
export const getMyProfile = async () => {
    const { data } = await api.get("/profile/me");
    return data;
};

// Update profile details
export const updateMyProfile = async (profileData) => {
    const { data } = await api.patch("/profile/me", profileData);
    return data;
};

// Get a public student profile
export const getPublicProfile = async (publicProfileId) => {
    const { data } = await api.get(`/profile/${publicProfileId}`);
    return data;
};

// Update profile visibility
export const updateProfileVisibility = async (isProfilePublic) => {
    const { data } = await api.patch("/profile/visibility", {
        isProfilePublic
    });
    return data;
};

// Discover students
export const discoverStudents = async (params = {}) => {
    const { data } = await api.get("/profile/discover", {
        params
    });
    return data;
};
export const uploadProfilePicture = async (file) => {
    const formData = new FormData();
    formData.append("image", file);

    const { data } = await api.post("/profile/picture", formData);

    return data;
};