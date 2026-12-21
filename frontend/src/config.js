// Backend manzili faqat shu yerda yoziladi
export const API_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV
    ? "http://localhost:5000"
    : "https://backend-seven-ashen-m7wqkw1hia.vercel.app");
