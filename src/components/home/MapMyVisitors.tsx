'use client';

import { useEffect, useRef, useState } from 'react';

export type MapMyVisitorsWidgetType = 'globe' | 'map';

interface MapMyVisitorsProps {
  visitorId: string;
  widgetType?: MapMyVisitorsWidgetType;
  extraParams?: string;
}

type GlobeJQueryCollection = {
  triggerHandler: (eventName: string) => unknown;
  off: (eventName: string) => GlobeJQueryCollection;
  undelegate: (selector: string) => GlobeJQueryCollection;
  velocity?: (action: string, clearQueue?: boolean) => GlobeJQueryCollection;
};

type GlobeJQuery = (target: Window | string) => GlobeJQueryCollection;

type MapJQueryMapObject = {
  remove?: () => void;
};

type MapJQueryCollection = {
  vectorMap?: (action: 'get', key: 'mapObject') => MapJQueryMapObject | undefined;
  off: (eventName: string) => MapJQueryCollection;
};

type MapJQuery = (target: Window | string) => MapJQueryCollection;

declare global {
  interface Window {
    globe_jq?: GlobeJQuery;
    vmap_jq?: MapJQuery;
  }
}

export default function MapMyVisitors({
  visitorId,
  widgetType = 'globe',
  extraParams,
}: MapMyVisitorsProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hasError, setHasError] = useState(false);

  const trimmedId = visitorId.trim();
  const resolvedType: MapMyVisitorsWidgetType = widgetType === 'map' ? 'map' : 'globe';
  const cleanedExtra = extraParams?.trim().replace(/^[?&]+/, '') || '';

  const scriptId = resolvedType === 'map' ? 'mapmyvisitors' : 'mmvst_globe';
  const params = new URLSearchParams(cleanedExtra);
  params.set('d', trimmedId);
  if (resolvedType === 'map') {
    if (!params.has('cl')) params.set('cl', 'ffffff');
    if (!params.has('w')) params.set('w', 'a');
  }
  // Keep `d` first to mirror MapMyVisitors embed snippets cleanly
  const orderedParams = new URLSearchParams();
  orderedParams.set('d', trimmedId);
  params.forEach((value, key) => {
    if (key !== 'd') {
      orderedParams.set(key, value);
    }
  });
  const scriptSrc = `https://mapmyvisitors.com/${resolvedType === 'map' ? 'map.js' : 'globe.js'}?${orderedParams.toString()}`;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !trimmedId) return;

    let cancelled = false;
    let observer: MutationObserver | null = null;
    let mountTimerId: ReturnType<typeof setTimeout> | null = null;
    let loadCheckTimerId: ReturnType<typeof setTimeout> | null = null;
    const pendingCheckTimers = new Set<ReturnType<typeof setTimeout>>();

    setHasError(false);

    const triggerGlobeLoadIfNeeded = () => {
      if (cancelled || resolvedType !== 'globe') return;
      const jq = window.globe_jq;
      const mapFront = container.querySelector<HTMLElement>('.mmvst_map_f');
      if (!jq || !mapFront) return;

      // globe.js binds $(window).load(...) for initial setup; trigger it manually if window already loaded
      if (document.readyState === 'complete' && !mapFront.style.transform) {
        jq(window).triggerHandler('load');
        jq(window).off('load');
      }

      if (mapFront.style.transform) {
        observer?.disconnect();
        observer = null;
      }
    };

    const scheduleLoadCheck = () => {
      const id = setTimeout(() => {
        pendingCheckTimers.delete(id);
        triggerGlobeLoadIfNeeded();
      }, 0);
      pendingCheckTimers.add(id);
    };

    const mountWidget = () => {
      if (cancelled) return;

      container.replaceChildren();

      if (resolvedType === 'globe') {
        observer = new MutationObserver(() => {
          scheduleLoadCheck();
        });
        observer.observe(container, { childList: true, subtree: true });
      }

      const script = document.createElement('script');
      script.type = 'text/javascript';
      script.id = scriptId;
      script.src = scriptSrc;
      script.async = true;

      script.onload = () => {
        if (cancelled) return;
        if (resolvedType === 'globe') {
          loadCheckTimerId = setTimeout(triggerGlobeLoadIfNeeded, 0);
        }
      };

      script.onerror = () => {
        if (cancelled) return;
        setHasError(true);
      };

      container.appendChild(script);
    };

    // Defer one macrotask so React Strict Mode double-mount cancels the first pass before fetching external scripts
    mountTimerId = setTimeout(mountWidget, 0);

    return () => {
      cancelled = true;
      if (mountTimerId !== null) clearTimeout(mountTimerId);
      if (loadCheckTimerId !== null) clearTimeout(loadCheckTimerId);
      pendingCheckTimers.forEach((id) => clearTimeout(id));
      pendingCheckTimers.clear();
      observer?.disconnect();

      if (resolvedType === 'globe' && window.globe_jq) {
        const jq = window.globe_jq;
        try {
          jq('.mmvst_globe, .mmvst_map_f, .mmvst_map_b, .mmvst_dots').velocity?.('stop', true);
          jq('body').undelegate('.tooltiper');
          jq(window).off('load').off('scroll');
        } catch {
          // Ignore third-party cleanup errors
        }
      }

      if (resolvedType === 'map' && window.vmap_jq) {
        const vjq = window.vmap_jq;
        try {
          const mapObj = vjq('.mapmyvisitors-map').vectorMap?.('get', 'mapObject');
          mapObj?.remove?.();
          vjq(window).off('resize').off('scroll');
        } catch {
          // Ignore third-party cleanup errors
        }
        document.querySelectorAll('.jvectormap-tip').forEach((el) => el.remove());
      }

      container.replaceChildren();
    };
  }, [resolvedType, scriptId, scriptSrc, trimmedId]);

  if (!trimmedId || hasError) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      aria-label="Visitor Map"
      className={
        resolvedType === 'map'
          ? 'relative z-0 isolate mx-auto w-64 max-w-full'
          : 'relative z-0 isolate mx-auto w-[200px] min-h-[217px]'
      }
    />
  );
}
