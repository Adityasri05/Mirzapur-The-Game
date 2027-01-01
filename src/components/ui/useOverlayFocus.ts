import {useLayoutEffect} from 'react';
import {useGameStore} from '../../store/useGameStore';
import {inputManager} from '../../systems/input';

// The last open overlay owns input, including when opened over Pause.
export function useOverlayFocus() {
  const layer = useGameStore(s => s.settingsOpen ? 'Settings' : s.mapOpen ? 'Map' :
    s.journalOpen ? 'Journal' : s.phase);
  useLayoutEffect(() => {
    const dialog = Array.from(document.querySelectorAll<HTMLElement>('main [role="dialog"]')).pop();
    if (!dialog) return;
    const previous = document.activeElement;
    const background: HTMLElement[] = [];
    for (let node: HTMLElement | null = dialog; node && node !== document.body; node=node.parentElement) {
      for (const sibling of Array.from(node.parentElement?.children ?? [])) {
        if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert) {
          background.push(sibling);
          sibling.inert = true;
        }
      }
    }
    const controls = () => Array.from(dialog.querySelectorAll<HTMLElement>(
      'button:enabled,input:enabled,select:enabled,textarea:enabled,a[href],[tabindex="0"]'
    )).filter(el => el.getClientRects().length);
    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const list=controls();
      const next=e.shiftKey ? list.at(-1) : list[0];
      if (!list.length || document.activeElement === (e.shiftKey ? list[0] : list.at(-1)) ||
          !list.includes(document.activeElement as HTMLElement)) {
        e.preventDefault();
        (next ?? dialog).focus();
      }
    };
    inputManager.clearAll();
    dialog.tabIndex=-1;
    dialog.setAttribute('aria-modal','true');
    if (!dialog.contains(document.activeElement)) (controls()[0] ?? dialog).focus();
    document.addEventListener('keydown',trap,true);
    return () => {
      document.removeEventListener('keydown',trap,true);
      background.forEach(el => el.inert=false);
      inputManager.clearAll();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({preventScroll:true});
    };
  },[layer]);
}
