import React, { createContext, useContext, useEffect, useState } from 'react';
import * as authService from '@/services/authService';
import { LiveNotifier } from '@/services/liveNotifier';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    authService.getMe().then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setUser(result.user);
        LiveNotifier.connect();
      } else {
        setUser(null);
      }
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function login(email, password) {
    const result = await authService.login(email, password);
    if (result.ok) {
      setUser(result.user);
      LiveNotifier.connect();
    }
    return result;
  }

  async function createAccount(email, password) {
    const result = await authService.createAccount(email, password);
    if (result.ok) {
      setUser(result.user);
      LiveNotifier.connect();
    }
    return result;
  }

  async function logout() {
    await authService.logout();
    LiveNotifier.disconnect();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, ready, login, createAccount, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
