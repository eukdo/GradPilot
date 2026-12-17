import { initialProfile, type Data } from "./types";
export const emptyData: Data = {
  profile: initialProfile,
  courses: [],
  active: "main",
  plans: [{ id: "main", name: "기본 졸업 계획", semesters: [] }],
  target: 3.8,
};
