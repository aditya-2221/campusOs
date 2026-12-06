
import api from "./api";

export const uploadTimetable = async (file) => {
  const formData = new FormData();
  formData.append("timetable", file);

  const { data } = await api.post(
    "/timetable/upload",
    formData
  );

  return data;
};

export const saveTimetableEntries = async (entries) => {
  const { data } = await api.put("/timetable/entries", {
    entries
  });

  return data;
};

export const getMyTimetable = async () => {
  const { data } = await api.get("/timetable");
  return data;
};

export const getTodayClasses = async () => {
  const { data } = await api.get("/timetable/today");
  return data;
};

export const deleteTimetable = async () => {
  const { data } = await api.delete("/timetable");
  return data;
};
