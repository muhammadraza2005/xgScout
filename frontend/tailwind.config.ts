import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        paper: {
          DEFAULT: "#ECEAEE",
          sheet: "#F5F4F7",
          well: "#E1DEE6",
        },
        ink: {
          DEFAULT: "#232126",
          soft: "#4C4852",
          muted: "#6D6874",
        },
        teal: {
          DEFAULT: "#2F9C7D",
          dark: "#237860",
          soft: "#DAEAE5",
        },
        gold: {
          DEFAULT: "#D9AE45",
          dark: "#B48C2A",
          soft: "#F2E8CC",
        },
        coral: {
          DEFAULT: "#E8655A",
          dark: "#C54C42",
          soft: "#F5DFDD",
        },
        line: {
          DEFAULT: "rgba(35, 33, 38, 0.12)",
          strong: "rgba(35, 33, 38, 0.24)",
        },
      },
      fontFamily: {
        display: ["Bungee", "Impact", "sans-serif"],
        sans: ["Urbanist", "system-ui", "-apple-system", "sans-serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        sheet: "0 1px 2px rgba(35, 33, 38, 0.05)",
        cardGold: "3px 4px 0px rgba(35, 33, 38, 0.12)",
      },
      transitionTimingFunction: {
        out: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
};

export default config;
