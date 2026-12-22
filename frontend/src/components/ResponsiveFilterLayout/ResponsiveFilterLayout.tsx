import type { ReactNode } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import styles from './ResponsiveFilterLayout.module.css';

interface ResponsiveFilterLayoutProps {
  filters: ReactNode;
  isReady: boolean;
  sort?: ReactNode;
  mobileSort?: ReactNode;
  pagination?: ReactNode;
  children: ReactNode;
}

export default function ResponsiveFilterLayout({
  filters,
  isReady,
  sort,
  mobileSort,
  pagination,
  children,
}: ResponsiveFilterLayoutProps) {
  const filterId = useId();
  const [openSheet, setOpenSheet] = useState<'filters' | 'sort' | null>(null);
  const [actionsPinned, setActionsPinned] = useState(false);
  const mobileActionsRef = useRef<HTMLDivElement>(null);
  const actionsWereVisibleRef = useRef(false);

  useEffect(() => {
    if (!isReady) {
      actionsWereVisibleRef.current = false;
      setActionsPinned(false);
      return;
    }

    const actionsElement = mobileActionsRef.current;
    if (!actionsElement || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          actionsWereVisibleRef.current = true;
          setActionsPinned(false);
        } else if (actionsWereVisibleRef.current) {
          setActionsPinned(true);
        }
      },
      { rootMargin: '-60px 0px 0px 0px', threshold: 0 }
    );

    observer.observe(actionsElement);
    return () => observer.disconnect();
  }, [isReady]);

  const renderMobileActionButtons = () => (
    <>
      <button type="button" onClick={() => setOpenSheet('filters')}>
        ⚙ Filtruj
      </button>
      {sort && <button type="button" onClick={() => setOpenSheet('sort')}>↕ Sortuj</button>}
    </>
  );

  return (
    <div className={styles.layout}>
      {openSheet !== null && (
        <button
          className={styles.backdrop}
          type="button"
          aria-label="Zamknij panel"
          onClick={() => setOpenSheet(null)}
        />
      )}
      <aside
        className={styles.sidebar}
        id={filterId}
        data-open={openSheet === 'filters'}
      >
        <div className={styles.sheetHeader}>
          <strong>Filtry</strong>
          <button type="button" onClick={() => setOpenSheet(null)} aria-label="Zamknij filtry">
            ✕
          </button>
        </div>
        {filters}
      </aside>
      <main className={styles.results}>
        <div className={styles.desktopControls} data-sort-open={openSheet === 'sort'}>
          <div className={styles.sheetHeader}>
            <strong>Sortowanie</strong>
            <button type="button" onClick={() => setOpenSheet(null)} aria-label="Zamknij sortowanie">
              ✕
            </button>
          </div>
          {sort && <div className={styles.desktopSort}>{sort}</div>}
          {mobileSort && <div className={styles.mobileSort}>{mobileSort}</div>}
          {pagination && <div className={styles.topPagination}>{pagination}</div>}
        </div>
        {isReady && (
          <div ref={mobileActionsRef} className={styles.mobileActions}>
            {renderMobileActionButtons()}
          </div>
        )}
        {isReady && actionsPinned && (
          <div className={styles.mobilePinnedActions}>{renderMobileActionButtons()}</div>
        )}
        {children}
      </main>
    </div>
  );
}
