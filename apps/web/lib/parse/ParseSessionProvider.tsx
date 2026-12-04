'use client';

import { createContext, useContext, type ReactNode } from 'react';

export interface ParseSession {
  sessionToken: string;
  userId: string;
}

const ParseSessionContext = createContext<ParseSession | null>(null);

export function ParseSessionProvider({
  session,
  children,
}: {
  session: ParseSession;
  children: ReactNode;
}) {
  return <ParseSessionContext.Provider value={session}>{children}</ParseSessionContext.Provider>;
}

export function useParseSession(): ParseSession {
  const session = useContext(ParseSessionContext);
  if (!session) throw new Error('useParseSession needs a ParseSessionProvider');
  return session;
}
