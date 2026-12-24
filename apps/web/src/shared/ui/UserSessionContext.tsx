'use client';

import { createContext, useContext, type ReactNode } from 'react';

export type UserSessionValue = {
  userEmail: string | null;
  userName: string | null;
};

const UserSessionContext = createContext<UserSessionValue>({
  userEmail: null,
  userName: null,
});

export function UserSessionProvider({
  userEmail,
  userName,
  children,
}: {
  userEmail: string | null;
  userName: string | null;
  children: ReactNode;
}) {
  return (
    <UserSessionContext.Provider value={{ userEmail, userName }}>
      {children}
    </UserSessionContext.Provider>
  );
}

export function useUserSession(): UserSessionValue {
  return useContext(UserSessionContext);
}
