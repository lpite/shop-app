/** @type {import('tailwindcss').Config} */
export default {
	content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
	theme: {
		extend: {
			colors: {
				primary: {
					DEFAULT: "#65558F",
					hover: "#716398",
					active: "#7C6FA0",
					disabled: "#E6E1E9",
					text: "#FFFFFF",
					disabledText: "#939197",
				},
				secondary: {
					DEFAULT: "#E8DEF8",
					hover: "#DBD2EB",
					active: "#CFC7DF",
					disabled: "#E6E1E9",
					text: "#3F3A4D",
					disabledText: "#939197",
				},
			},
		},
	},
	plugins: [],
};
