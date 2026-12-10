import api from "./api";

export const uploadExamSchedule = async (file) => {
  const formData = new FormData();
  formData.append("examSchedule", file);

  const { data } = await api.post(
    "/exam-schedule/upload",
    formData
  );

  return data;
};

export const saveExamEntries = async (entries, title = "") => {
  const { data } = await api.put("/exam-schedule/entries", {
    entries,
    title
  });

  return data;
};

export const getMyExamSchedule = async () => {
  const { data } = await api.get("/exam-schedule");
  return data;
};

export const deleteExamSchedule = async () => {
  const { data } = await api.delete("/exam-schedule");
  return data;
};
