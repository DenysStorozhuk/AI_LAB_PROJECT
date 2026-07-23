import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Dark "Voice Pulse" theme — Capture screen only.
        bg: "#14161f",
        card: "#1e212c",
        card2: "#262a38",
        // Light "Calm Day OS" theme — Inbox / Reality Check / Today.
        paper: "#faf6f0",
        paperCard: "#ffffff",
        paperCard2: "#f1ece3",
        ink: "#1c1b1f",
        // POLE brand accent — one color, used across both themes.
        accent: "#ff3b30",
        accentDark: "#d92c22",
        // Decorative glow color for the Voice Pulse orb (dark screen only).
        coral: "#ff6a5c",
        border: "#31364420",
      },
    },
  },
  plugins: [],
};
export default config;
