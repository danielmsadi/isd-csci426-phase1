import { createContext, useContext, useEffect, useState } from "react";
import { api } from "./api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = still checking

  useEffect(() => {
    api.get("/auth/me").then((r) => setUser(r.user)).catch(() => setUser(null));
    const expired = () => setUser(null);
    const mustChange = () => setUser((u) => (u ? { ...u, mustChangePassword: true } : u));
    window.addEventListener("auth:expired", expired);
    window.addEventListener("auth:password", mustChange);
    return () => {
      window.removeEventListener("auth:expired", expired);
      window.removeEventListener("auth:password", mustChange);
    };
  }, []);

  const login = async (email, password) => {
    const { user } = await api.post("/auth/login", { email, password });
    setUser(user);
    return user;
  };

  const logout = async () => {
    await api.post("/auth/logout").catch(() => {});
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, setUser, login, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
