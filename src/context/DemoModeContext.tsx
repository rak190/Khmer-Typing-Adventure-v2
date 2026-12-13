import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';

const DEMO_STORAGE_KEY = 'kta_v2_demo_mode';

type DemoModeValue = {
  demoMode: boolean;
  setDemoMode: (next: boolean) => void;
  toggleDemoMode: () => void;
};

const DemoModeContext = createContext<DemoModeValue | null>(null);

function loadInitial(): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(DEMO_STORAGE_KEY) === 'true';
    }
  } catch {
    // ignore
  }
  return false;
}

export function DemoModeProvider({ children }: { children: ReactNode }) {
  const [demoMode, setDemoModeState] = useState<boolean>(loadInitial);

  const setDemoMode = useCallback((next: boolean) => {
    setDemoModeState(next);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(DEMO_STORAGE_KEY, String(next));
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleDemoMode = useCallback(() => {
    setDemoMode(!demoMode);
  }, [demoMode, setDemoMode]);

  return (
    <DemoModeContext.Provider value={{ demoMode, setDemoMode, toggleDemoMode }}>
      {children}
    </DemoModeContext.Provider>
  );
}

export function useDemoMode(): DemoModeValue {
  const ctx = useContext(DemoModeContext);
  return (
    ctx ?? {
      demoMode: false,
      setDemoMode: () => {},
      toggleDemoMode: () => {},
    }
  );
}
