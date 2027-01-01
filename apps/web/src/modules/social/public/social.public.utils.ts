const PENDING_KEY = "questory:friend-request";

export const rememberRequest = (code: string): void => {
  try {
    window.sessionStorage.setItem(PENDING_KEY, code);
  } catch {
    return;
  }
};

export const takeRememberedRequest = (code: string): boolean => {
  try {
    const remembered = window.sessionStorage.getItem(PENDING_KEY);
    if (remembered !== code) return false;
    window.sessionStorage.removeItem(PENDING_KEY);
    return true;
  } catch {
    return false;
  }
};
