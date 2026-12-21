import { useState, useEffect, useLayoutEffect, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { biographyApi } from '../../api/biographyApi';
import Loader from '../Loader/Loader';
import PersonAvatar from '../PersonAvatar/PersonAvatar';
import styles from './AncestorTree.module.css';
import type { AncestorTreeNodeDto, PersonSex } from '../../types/biography';

interface AncestorTreeProps {
  rootPersonId: number;
  mode: 'biography' | 'full-tree';
  onSelectProband?: (personId: number) => void;
}

const formatPolishAge = (age: number | null, approximate: boolean): string | null => {
  if (age === null) return null;
  const prefix = approximate ? 'ok. ' : '';
  if (age === 1) return `${prefix}1 rok`;
  const rem10 = age % 10;
  const rem100 = age % 100;
  if (rem10 >= 2 && rem10 <= 4 && (rem100 < 12 || rem100 > 14)) {
    return `${prefix}${String(age)} lata`;
  }
  return `${prefix}${String(age)} lat`;
};

const formatCompactYears = (node: AncestorTreeNodeDto): string => {
  if (node.privateRecord) {
    return 'Dane prywatne';
  }
  const b = node.birthYear !== null ? String(node.birthYear) : '?';
  const d = node.deathYear !== null ? String(node.deathYear) : '?';
  if (node.lifeState === 'DECEASED') {
    return `${b}–${d}`;
  }
  if (node.birthYear !== null) {
    return `ur. ${b}`;
  }
  return '';
};

const getBorderClass = (sex: PersonSex | null): string => {
  if (sex === 'MALE') return styles.borderMale;
  if (sex === 'FEMALE') return styles.borderFemale;
  return styles.borderNeutral;
};

const GENERATION_TITLES = [
  'Proband',
  'Rodzice',
  'Dziadkowie',
  'Pradziadkowie',
  'Prapradziadkowie',
  '3x pradziadkowie',
];

const MAX_GENERATIONS = 5;
const MIN_COL_WIDTH = 180;
const COL_GAP = 32;
const RESERVE = 36;

const getOptimalGenerations = (
  mode: 'biography' | 'full-tree',
  containerWidth: number
): number => {
  if (mode === 'biography') return 3;
  if (typeof window === 'undefined' || window.matchMedia('(max-width: 860px)').matches) {
    return 3;
  }
  const screenHeight = window.screen.height * window.devicePixelRatio;
  const resolutionLimit = screenHeight >= 900 ? 5 : 4;
  const fit = Math.floor((containerWidth - RESERVE + COL_GAP) / (MIN_COL_WIDTH + COL_GAP));
  return Math.min(MAX_GENERATIONS, resolutionLimit, Math.max(3, fit));
};

export default function AncestorTree({
  rootPersonId,
  mode,
  onSelectProband,
}: AncestorTreeProps) {
  const [generations, setGenerations] = useState<number>(3);
  const [containerEl, setContainerEl] = useState<HTMLDivElement | null>(null);
  const [isGenerationCountReady, setIsGenerationCountReady] = useState(false);
  const [treeRoot, setTreeRoot] = useState<AncestorTreeNodeDto | null>(null);
  const [selectedModalNode, setSelectedModalNode] = useState<AncestorTreeNodeDto | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (!containerEl) return;
    const update = () => {
      const width = containerEl.clientWidth;
      if (width <= 0) return;
      setGenerations(getOptimalGenerations(mode, width));
      setIsGenerationCountReady(true);
    };
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(containerEl);
    return () => {
      observer.disconnect();
    };
  }, [mode, containerEl]);

  useEffect(() => {
    if (!containerEl || !isGenerationCountReady) return;
    const loadTree = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const data = await biographyApi.getAncestorTree(rootPersonId, generations);
        setTreeRoot(data);
      } catch {
        setError('Nie udało się załadować drzewa przodków.');
      } finally {
        setIsLoading(false);
      }
    };
    void loadTree();
  }, [rootPersonId, generations, containerEl, isGenerationCountReady]);

  const renderCardButton = (
    node: AncestorTreeNodeDto | null,
    expectedSex: PersonSex,
    isProband: boolean
  ) => {
    if (!node) {
      return (
        <div className={styles.nodeCardEmpty}>
          {expectedSex === 'MALE' ? 'Nieznany ojciec' : 'Nieznana matka'}
        </div>
      );
    }

    const fullName = `${node.givenName ?? ''} ${node.surname ?? ''}`.trim() || 'Bez imienia';
    const years = formatCompactYears(node);
    const borderClass = getBorderClass(node.sex);
    const probandClass = isProband ? styles.nodeCardProband : '';

    return (
      <button
        type="button"
        data-testid={`tree-node-${String(node.id)}`}
        onClick={() => {
          setSelectedModalNode(node);
        }}
        className={`${styles.nodeCard} ${borderClass} ${probandClass}`}
      >
        <PersonAvatar
          sex={node.sex}
          size="sm"
          avatarMediaId={node.avatarMediaId}
          avatarMediaType={node.avatarMediaType}
          avatarCropX={node.avatarCropX}
          avatarCropY={node.avatarCropY}
          avatarCropZoom={node.avatarCropZoom}
        />
        <div className={styles.nodeTextGroup}>
          <div className={styles.nodeName}>{fullName}</div>
          {years && <div className={styles.nodeLifespan}>{years}</div>}
        </div>
      </button>
    );
  };

  const renderBranch = (
    node: AncestorTreeNodeDto | null,
    currentGen: number,
    expectedSex: PersonSex
  ) => {
    const hasFurther = node !== null && currentGen < generations;
    const showExpand =
      mode === 'full-tree' &&
      node !== null &&
      currentGen === generations &&
      node.hasMoreAncestors === true &&
      onSelectProband !== undefined;

    return (
      <div className={styles.branch}>
        <div className={styles.cardCell}>
          {renderCardButton(node, expectedSex, currentGen === 1)}
          {showExpand && node && (
            <button
              type="button"
              title="Pokaż dalszych przodków tej osoby"
              aria-label="Pokaż dalszych przodków tej osoby"
              data-testid={`tree-expand-ancestors-${String(node.id)}`}
              onClick={() => onSelectProband?.(node.id)}
              className={`${styles.expandCircleBtn} ${styles.expandCircleDesktop}`}
            >
              {'>'}
            </button>
          )}
        </div>
        {hasFurther && (
          <>
            <div className={styles.stubRight} aria-hidden="true" />
            <div className={styles.parentsCol}>
              <div className={`${styles.parentWrap} ${styles.parentWrapFather}`}>
                {renderBranch(node.father, currentGen + 1, 'MALE')}
              </div>
              <div className={`${styles.parentWrap} ${styles.parentWrapMother}`}>
                {renderBranch(node.mother, currentGen + 1, 'FEMALE')}
              </div>
            </div>
          </>
        )}
      </div>
    );
  };

  const renderMobileOuterCard = (node: AncestorTreeNodeDto | null, expectedSex: PersonSex) => {
    const canExpand =
      mode === 'full-tree' &&
      node !== null &&
      onSelectProband !== undefined &&
      (node.hasMoreAncestors === true || node.father !== null || node.mother !== null);

    return (
      <div className={styles.mobileCardWithArrow}>
        {renderCardButton(node, expectedSex, false)}
        {canExpand && (
          <button
            type="button"
            title="Pokaż dalszych przodków tej osoby"
            aria-label="Pokaż dalszych przodków tej osoby"
            onClick={() => onSelectProband(node.id)}
            className={styles.expandCircleBtn}
          >
            {'>'}
          </button>
        )}
      </div>
    );
  };

  const renderMobileStaggeredTree = (root: AncestorTreeNodeDto) => {
    const father = root.father;
    const mother = root.mother;
    const patGrandfather = father?.father ?? null;
    const patGrandmother = father?.mother ?? null;
    const matGrandfather = mother?.father ?? null;
    const matGrandmother = mother?.mother ?? null;

    return (
      <div className={styles.mobileStaggeredWrap}>
        <div className={styles.mobileStaggeredGrid}>
          <div className={styles.connUpRight} style={{ gridRow: '2 / 4', gridColumn: '2 / 3' }} aria-hidden="true" />
          <div className={styles.connDownRight} style={{ gridRow: '5 / 7', gridColumn: '2 / 3' }} aria-hidden="true" />
          <div className={styles.connUpRight} style={{ gridRow: '1 / 2', gridColumn: '4 / 5' }} aria-hidden="true" />
          <div className={styles.connDownRight} style={{ gridRow: '3 / 4', gridColumn: '4 / 5' }} aria-hidden="true" />
          <div className={styles.connUpRight} style={{ gridRow: '5 / 6', gridColumn: '4 / 5' }} aria-hidden="true" />
          <div className={styles.connDownRight} style={{ gridRow: '7 / 8', gridColumn: '4 / 5' }} aria-hidden="true" />
          <div style={{ gridRow: '4', gridColumn: '1 / 4' }}>
            {renderCardButton(root, root.sex ?? 'UNKNOWN', true)}
          </div>
          <div style={{ gridRow: '2', gridColumn: '3 / 6' }}>
            {renderCardButton(father, 'MALE', false)}
          </div>
          <div style={{ gridRow: '6', gridColumn: '3 / 6' }}>
            {renderCardButton(mother, 'FEMALE', false)}
          </div>
          <div style={{ gridRow: '1', gridColumn: '5 / 9' }}>
            {renderMobileOuterCard(patGrandfather, 'MALE')}
          </div>
          <div style={{ gridRow: '3', gridColumn: '5 / 9' }}>
            {renderMobileOuterCard(patGrandmother, 'FEMALE')}
          </div>
          <div style={{ gridRow: '5', gridColumn: '5 / 9' }}>
            {renderMobileOuterCard(matGrandfather, 'MALE')}
          </div>
          <div style={{ gridRow: '7', gridColumn: '5 / 9' }}>
            {renderMobileOuterCard(matGrandmother, 'FEMALE')}
          </div>
        </div>
      </div>
    );
  };

  if (isLoading) {
    return (
      <div
        ref={setContainerEl}
        className={styles.treeContainer}
        style={{ '--n': generations } as CSSProperties}
      >
        <Loader size={32} />
      </div>
    );
  }

  if (error || !treeRoot) {
    return <div className={styles.nodeCardEmpty}>{error ?? 'Brak danych drzewa.'}</div>;
  }

  const modalAge = selectedModalNode
    ? formatPolishAge(selectedModalNode.age, selectedModalNode.ageApproximate)
    : null;

  const probandChildren = treeRoot.children ?? [];

  return (
    <div
      ref={setContainerEl}
      className={styles.treeContainer}
      style={{ '--n': generations } as CSSProperties}
      data-testid="ancestor-tree-root"
    >
      <div className={styles.desktopTree}>
        <div className={styles.treeInner}>
          <div className={styles.generationHeaders}>
            {GENERATION_TITLES.slice(0, generations).map(title => (
              <div key={title} className={styles.generationHeader}>
                {title}
              </div>
            ))}
          </div>
          {renderBranch(treeRoot, 1, treeRoot.sex ?? 'UNKNOWN')}
        </div>
      </div>

      {renderMobileStaggeredTree(treeRoot)}

      {/* STEP DOWN TO CHILDREN / DESCENDANTS (Only in /tree tab) */}
      {mode === 'full-tree' && onSelectProband && probandChildren.length > 0 && (
        <div className={styles.descendantsSection}>
          <span className={styles.descendantsLabel}>
            ↓ Zejdź pokolenie niżej (dzieci aktualnego probanta):
          </span>
          <div className={styles.descendantsButtons}>
            {probandChildren.map(child => {
              if (child.id === null) return null;
              const childId = child.id;
              const childName = `${child.givenName ?? ''} ${child.surname ?? ''}`.trim();
              const yearInfo =
                !child.privateRecord && child.birthYear !== null
                  ? ` (ur. ${String(child.birthYear)})`
                  : '';

              return (
                <button
                  key={childId}
                  type="button"
                  data-testid={`tree-step-down-child-${String(childId)}`}
                  onClick={() => {
                    onSelectProband(childId);
                  }}
                  className={styles.descendantPillBtn}
                >
                  <span>↓</span>
                  <span>
                    {childName}
                    {yearInfo}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* PERSON DETAILS MODAL */}
      {selectedModalNode && (
        <div
          className={styles.modalOverlay}
          data-testid="tree-person-modal"
          onClick={() => {
            setSelectedModalNode(null);
          }}
        >
          <div
            className={styles.modalCard}
            onClick={e => {
              e.stopPropagation();
            }}
          >
            <div className={styles.modalHeader}>
              <div className={styles.modalHeaderLeft}>
                <PersonAvatar
                  sex={selectedModalNode.sex}
                  size="lg"
                  avatarMediaId={selectedModalNode.avatarMediaId}
                  avatarMediaType={selectedModalNode.avatarMediaType}
                  avatarCropX={selectedModalNode.avatarCropX}
                  avatarCropY={selectedModalNode.avatarCropY}
                  avatarCropZoom={selectedModalNode.avatarCropZoom}
                />
                <div>
                  <div className={styles.modalPersonName}>
                    {selectedModalNode.givenName ?? ''} {selectedModalNode.surname ?? ''}
                  </div>
                  <div className={styles.modalPersonSub}>
                    {formatCompactYears(selectedModalNode)}
                    {modalAge ? ` • ${modalAge}` : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Zamknij"
                onClick={() => {
                  setSelectedModalNode(null);
                }}
                className={styles.modalCloseBtn}
              >
                ✕
              </button>
            </div>

            {!selectedModalNode.privateRecord && (
              <div className={styles.modalBody}>
                {(selectedModalNode.birthDateText ?? selectedModalNode.birthPlace) && (
                  <div className={styles.modalRow}>
                    <span className={styles.modalLabel}>Urodzenie</span>
                    <span className={styles.modalValue}>
                      {selectedModalNode.birthDateText ?? ''}
                      {selectedModalNode.birthPlace
                        ? `${selectedModalNode.birthDateText ? ', ' : ''}${selectedModalNode.birthPlace}`
                        : ''}
                    </span>
                  </div>
                )}
                {(selectedModalNode.weddingDateText ?? selectedModalNode.weddingPlace) && (
                  <div className={styles.modalRow}>
                    <span className={styles.modalLabel}>Ślub</span>
                    <span className={styles.modalValue}>
                      {selectedModalNode.weddingDateText ?? ''}
                      {selectedModalNode.weddingPlace
                        ? `${selectedModalNode.weddingDateText ? ', ' : ''}${selectedModalNode.weddingPlace}`
                        : ''}
                    </span>
                  </div>
                )}
                {selectedModalNode.lifeState === 'DECEASED' &&
                  (selectedModalNode.deathDateText ?? selectedModalNode.deathPlace) && (
                    <div className={styles.modalRow}>
                      <span className={styles.modalLabel}>Śmierć</span>
                      <span className={styles.modalValue}>
                        {selectedModalNode.deathDateText ?? ''}
                        {selectedModalNode.deathPlace
                          ? `${selectedModalNode.deathDateText ? ', ' : ''}${selectedModalNode.deathPlace}`
                          : ''}
                      </span>
                    </div>
                  )}
                {selectedModalNode.causeOfDeath && (
                  <div className={styles.modalRow}>
                    <span className={styles.modalLabel}>Przyczyna śmierci</span>
                    <span className={styles.modalValue}>{selectedModalNode.causeOfDeath}</span>
                  </div>
                )}
                {selectedModalNode.burialPlace && (
                  <div className={styles.modalRow}>
                    <span className={styles.modalLabel}>Miejsce pochówku</span>
                    <span className={styles.modalValue}>{selectedModalNode.burialPlace}</span>
                  </div>
                )}
              </div>
            )}

            <div className={styles.modalActions}>
              {!selectedModalNode.privateRecord && (
                <Link
                  to={`/people/${String(selectedModalNode.id)}`}
                  data-testid="modal-biography-link"
                  onClick={() => {
                    setSelectedModalNode(null);
                  }}
                  className={styles.modalBtnPrimary}
                >
                  📖 Przejdź do biografii
                </Link>
              )}

              {mode === 'full-tree' &&
                onSelectProband &&
                selectedModalNode.id !== treeRoot.id && (
                  <button
                    type="button"
                    data-testid="modal-set-proband-button"
                    onClick={() => {
                      const nextId = selectedModalNode.id;
                      setSelectedModalNode(null);
                      onSelectProband(nextId);
                    }}
                    className={styles.modalBtnSecondary}
                  >
                    🎯 Ustaw jako probanta
                  </button>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
