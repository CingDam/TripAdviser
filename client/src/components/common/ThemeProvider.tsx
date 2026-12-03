'use client';
import { createContext, useContext, useEffect, useState } from 'react';

type Theme = 'light' | 'dark';

// 사용자가 직접 고른 테마만 저장한다 — 값이 없으면 기기(시스템) 설정을 따른다
const STORAGE_KEY = 'theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

// 첫 화면이 그려지기 전에 테마 클래스를 붙이는 스크립트 — layout <head>에 넣는다.
// React effect에서만 붙이면 다크 사용자는 매번 흰 화면이 잠깐 번쩍인다. 규칙은 아래 resolveTheme과 같다
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem('${STORAGE_KEY}');if(t!=='light'&&t!=='dark'){t=matchMedia('${DARK_QUERY}').matches?'dark':'light'}if(t==='dark')document.documentElement.classList.add('dark')}catch(e){}`;

const systemTheme = (): Theme => (window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light');

// 저장소는 사생활 보호 모드 등에서 막힐 수 있다 — 실패하면 '직접 고른 값 없음'으로 본다
const readStored = (): Theme | null => {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
};

const writeStored = (t: Theme | null) => {
  try {
    if (t) localStorage.setItem(STORAGE_KEY, t);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // 저장 못 해도 이번 화면에는 적용된다
  }
};

// 클래스 기반 다크모드(tailwind.md) — html에 dark 클래스를 붙이고 뗀다
const setDarkClass = (t: Theme) => document.documentElement.classList.toggle('dark', t === 'dark');

const ThemeContext = createContext<{ theme: Theme; toggle: () => void }>({
  theme: 'light',
  toggle: () => {},
});

export const useTheme = () => useContext(ThemeContext);

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const [theme, setTheme] = useState<Theme>('light');

  // 마운트 때 한 번 — 바깥 값은 setState(안정적)와 모듈 함수만 쓴다
  useEffect(() => {
    const initial = readStored() ?? systemTheme();
    setTheme(initial);
    setDarkClass(initial);
    // 직접 고른 값이 없으면 기기 설정이 바뀔 때(예: 저녁에 자동 다크) 따라간다
    const mq = window.matchMedia(DARK_QUERY);
    const onChange = () => {
      if (readStored()) return;
      const t = systemTheme();
      setTheme(t);
      setDarkClass(t);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const toggle = () => {
    const next: Theme = theme === 'light' ? 'dark' : 'light';
    // 기기 설정과 같아지는 쪽으로 바꾸면 저장값을 지워 다시 기기 설정을 따르게 한다 — '시스템' 버튼 없이도 돌아갈 수 있게
    writeStored(next === systemTheme() ? null : next);
    setTheme(next);
    setDarkClass(next);
  };

  return (
    <ThemeContext.Provider value={{ theme, toggle }}>
      {children}
    </ThemeContext.Provider>
  );
};
