import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { flushOutbox, pendingCount } from './offline';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export type PWAState = {
  canInstall: boolean;
  installed: boolean;
  isIos: boolean;
  isStandalone: boolean;
  online: boolean;
  updateReady: boolean;
  pending: number;
  promptInstall: () => Promise<void>;
  applyUpdate: () => void;
  syncNow: () => Promise<void>;
};

let deferred: BeforeInstallPromptEvent | null = null;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let swRegistered = false;

function detectIos(): boolean {
  const ua = window.navigator.userAgent;
  return /iphone|ipad|ipod/i.test(ua) && !/crios|fxios/i.test(ua);
}

function detectStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
    || (window.navigator as { standalone?: boolean }).standalone === true;
}

export function usePWA(): PWAState {
  const [canInstall, setCanInstall] = useState<boolean>(!!deferred);
  const [installed, setInstalled] = useState<boolean>(false);
  const [online, setOnline] = useState<boolean>(navigator.onLine);
  const [updateReady, setUpdateReady] = useState<boolean>(false);
  const [pending, setPending] = useState<number>(0);
  const [isStandalone, setIsStandalone] = useState<boolean>(detectStandalone());

  useEffect(() => {
    if (!swRegistered) {
      swRegistered = true;
      updateSWFn = registerSW({
        onNeedRefresh() {
          window.dispatchEvent(new CustomEvent('pwa:update-ready'));
        },
        onRegisteredSW() {
          // no-op
        },
      });
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      deferred = e as BeforeInstallPromptEvent;
      setCanInstall(true);
    };
    const onInstalled = () => {
      deferred = null;
      setCanInstall(false);
      setInstalled(true);
    };
    const onOnline = async () => {
      setOnline(true);
      await flushOutbox();
      setPending(await pendingCount());
    };
    const onOffline = () => setOnline(false);
    const onUpdate = () => setUpdateReady(true);
    const onDisplay = () => setIsStandalone(detectStandalone());

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('pwa:update-ready', onUpdate);
    const mq = window.matchMedia('(display-mode: standalone)');
    mq.addEventListener?.('change', onDisplay);

    pendingCount().then(setPending);
    if (navigator.onLine) {
      flushOutbox().then(async () => setPending(await pendingCount()));
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('pwa:update-ready', onUpdate);
      mq.removeEventListener?.('change', onDisplay);
    };
  }, []);

  const promptInstall = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    if (choice.outcome === 'accepted') setInstalled(true);
    deferred = null;
    setCanInstall(false);
  };

  const applyUpdate = () => {
    if (updateSWFn) updateSWFn(true);
  };

  const syncNow = async () => {
    await flushOutbox();
    setPending(await pendingCount());
  };

  return {
    canInstall,
    installed,
    isIos: detectIos(),
    isStandalone,
    online,
    updateReady,
    pending,
    promptInstall,
    applyUpdate,
    syncNow,
  };
}
