import { createContext, useContext } from "react";
import type { User, UserRole } from "../types";
export interface AuthResult {
  success: boolean;
  error?: string;
}
export interface AuthContextType {
  currentUser: User | null;
  role: UserRole;
  isAuthenticated: boolean;
  mode: "online" | "demo";
  ready: boolean;
  login: (email: string, password: string) => Promise<AuthResult>;
  logout: () => Promise<void>;
  updateProfile: (updates: Partial<User>) => Promise<void>;
  switchDemoRole: (role: UserRole, departmentCode?: string) => void;
  enterDemo: () => void;
  reconnect: () => Promise<void>;
}
export const AuthContext = createContext<AuthContextType | undefined>(
  undefined,
);
export const useAuth = () => {
  const value = useContext(AuthContext);
  if (!value) throw new Error("AuthProvider required");
  return value;
};
