import { createCssVariablesTheme } from "shiki";

// The colours are the --shiki-* variables in globals.css, so code follows the theme.
export const cssVariablesTheme = createCssVariablesTheme({
  name: "css-variables",
  variablePrefix: "--shiki-",
  fontStyle: true,
});
