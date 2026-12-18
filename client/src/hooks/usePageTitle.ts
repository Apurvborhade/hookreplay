import { useEffect } from 'react';

/** Names the browser tab, so open pages can be told apart. */
export function usePageTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} · HookReplay`;
  }, [title]);
}
