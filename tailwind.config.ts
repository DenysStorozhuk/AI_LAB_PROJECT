import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: "#14161f",
        card: "#1e212c",
        card2: "#262a38",
        accent: "#ff3b30",
        accentDark: "#d92c22",
        border: "#31364420",
      },
    },
  },
  plugins: [],
};
export default config;
