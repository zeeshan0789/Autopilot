let remembered = "";

export const getConsoleKey = () => remembered;
export const setConsoleKey = (key) => {
  remembered = key;
};
export const clearConsoleKey = () => {
  remembered = "";
};