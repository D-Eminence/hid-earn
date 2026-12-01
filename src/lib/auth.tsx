import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { client, supabase } from './api';
import type { Profile } from './types';
import { useQueryClient } from '@tanstack/react-query';
const Context = createContext<{
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  error: string;
  reload: () => void;
}>({ session: null, profile: null, loading: true, error: '', reload: () => {} });
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null),
    [profile, setProfile] = useState<Profile | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [revision, setRevision] = useState(0);
  const cache = useQueryClient();
  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    let alive = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (alive) {
        if (error) setError(error.message);
        setSession(data.session);
        if (!data.session) setLoading(false);
      }
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, s) => {
      if (alive) {
        setSession(s);
        if (!s) {
          setProfile(null);
          setLoading(false);
          cache.clear();
        }
      }
    });
    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, [cache]);
  useEffect(() => {
    if (!session) return;
    let alive = true;
    setLoading(true);
    setError('');
    client()
      .from('profiles')
      .select('*')
      .eq('auth_user_id', session.user.id)
      .single()
      .then(({ data, error }) => {
        if (alive) {
          setProfile(data);
          setError(
            error
              ? 'Your account is not active or has not been provisioned. Contact your Health ID administrator.'
              : '',
          );
          setLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [session?.user.id, revision]);
  return (
    <Context.Provider
      value={{ session, profile, loading, error, reload: () => setRevision((x) => x + 1) }}
    >
      {children}
    </Context.Provider>
  );
}
export const useAuth = () => useContext(Context);
