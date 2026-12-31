// 영구 저장이 차단된 브라우저에서도 같은 탭을 새로고침하면 다시 연결할 수 있다.
const read = (key: string) => {
  for (const store of ["sessionStorage", "localStorage"] as const) {
    try {
      const value = window[store].getItem(key);
      if (value !== null) return value;
    } catch { /* 다른 저장소를 확인한다. */ }
  }
  return null;
};

const write = (key: string, value: string | null) => {
  try { sessionStorage.removeItem(key); } catch { /* 저장소가 차단된 경우 */ }
  for (const store of ["localStorage", "sessionStorage"] as const) {
    try {
      if (value === null) window[store].removeItem(key);
      else window[store].setItem(key, value);
      if (read(key) === value) return true;
    } catch { /* 다른 저장소를 시도한다. */ }
  }
  return false;
};

export function canSaveProgress() {
  const key = "checkRoomStorage";
  const ok = write(key, "1");
  write(key, null);
  return ok;
}

const creationKey = (free: boolean) => free ? "creatingTrial" : "creatingDay";
export function loadCreation(free: boolean) {
  const key = read(creationKey(free));
  return key && /^[a-f0-9]{64}$/.test(key) ? key : null;
}

export function beginCreation(free: boolean) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const key = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  return write(creationKey(free), key) ? key : null;
}

export function clearCreation(free: boolean, key: string) {
  if (loadCreation(free) === key) write(creationKey(free), null);
}

export const loadAdmin = (code: string) => read(`admin:${code}`);
export const saveAdmin = (code: string, token: string) => write(`admin:${code}`, token);
export const saveFreeRoom = (code: string) => write("recentFreeRoom", code);
export const loadFreeRoom = () => {
  const code = read("recentFreeRoom");
  return code && /^[A-Z2-9]{4}$/.test(code) && loadAdmin(code) ? code : null;
};
export const loadPlayer = (code: string) => read(`player:${code}`);
export const savePlayer = (code: string, token: string | null) => write(`player:${code}`, token);
