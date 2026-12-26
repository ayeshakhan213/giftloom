import { createContext, useContext } from 'react';
export const AuthContext = createContext(null);
export const portalPath = role => `/${role}`;
export const preferredRole = user => ['admin', 'vendor', 'customer'].find(role => user.roles.includes(role));
export function useAuth() { return useContext(AuthContext); }
