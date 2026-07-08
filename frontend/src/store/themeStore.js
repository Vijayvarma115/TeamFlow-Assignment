import { useCallback, useEffect, useState } from 'react';

const overrideKey = (projectId) => `teamflow:theme-override:${projectId}`;
const cachedDefaultKey = (projectId) => `teamflow:project-default-theme:${projectId}`;

// Implements the theme reconciliation rule from Product Spec §5.3 / Known Limitations:
// a project's defaultTheme is only ever a STARTING POINT for a browser that has never
// visited before. Once a personal override is set on this browser, it wins forever,
// regardless of what the project default later changes to. There is deliberately no way
// to "reset to project default" from the UI — that's the documented limitation, not a bug.
export function useTheme(projectId, projectDefaultTheme) {
  const [theme, setTheme] = useState(() => resolve(projectId, projectDefaultTheme));

  useEffect(() => {
    if (projectId && projectDefaultTheme) {
      // Cache the default so the next visit's inline FOUC-prevention script (index.html)
      // has something to read even before this hook runs.
      localStorage.setItem(cachedDefaultKey(projectId), projectDefaultTheme);
    }
    setTheme(resolve(projectId, projectDefaultTheme));
  }, [projectId, projectDefaultTheme]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'DARK');
  }, [theme]);

  const setPersonalOverride = useCallback(
    (next) => {
      if (projectId) localStorage.setItem(overrideKey(projectId), next);
      setTheme(next);
    },
    [projectId]
  );

  const hasPersonalOverride = projectId ? Boolean(localStorage.getItem(overrideKey(projectId))) : false;

  return { theme, setPersonalOverride, hasPersonalOverride };
}

function resolve(projectId, projectDefaultTheme) {
  if (projectId) {
    const override = localStorage.getItem(overrideKey(projectId));
    if (override) return override;
  }
  return projectDefaultTheme || 'LIGHT';
}
