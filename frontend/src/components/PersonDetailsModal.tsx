import { Link } from 'react-router-dom';
import PersonAvatar from './PersonAvatar/PersonAvatar';
import styles from './AncestorTree/AncestorTree.module.css';
import type { LifeState, PersonSex } from '../types/biography';

export interface PersonDetailsModalPerson {
  id: number;
  givenName: string | null;
  surname: string | null;
  sex: PersonSex | null;
  lifeState: LifeState | null;
  privateRecord: boolean;
  birthYear: number | null;
  birthDateText: string | null;
  birthPlace: string | null;
  deathYear: number | null;
  deathDateText: string | null;
  deathPlace: string | null;
  causeOfDeath: string | null;
  burialPlace: string | null;
  weddingDateText?: string | null;
  weddingPlace?: string | null;
  age: number | null;
  ageApproximate: boolean;
  avatarMediaId?: number | null;
  avatarMediaType?: 'IMAGE' | 'VIDEO' | null;
  avatarCropX?: number | null;
  avatarCropY?: number | null;
  avatarCropZoom?: number | null;
}

interface PersonDetailsModalProps {
  person: PersonDetailsModalPerson | null;
  onClose: () => void;
  isLoading?: boolean;
  error?: string | null;
  onSetProband?: () => void;
  showTreeLink?: boolean;
  testId?: string;
  zIndex?: number;
}

const formatAge = (age: number | null, approximate: boolean): string | null => {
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

const formatCompactYears = (person: PersonDetailsModalPerson): string => {
  if (person.privateRecord) return 'Dane prywatne';
  const birthYear = person.birthYear !== null ? String(person.birthYear) : '?';
  const deathYear = person.deathYear !== null ? String(person.deathYear) : '?';
  if (person.lifeState === 'DECEASED') return `${birthYear}–${deathYear}`;
  if (person.birthYear !== null) return `ur. ${birthYear}`;
  return '';
};

export default function PersonDetailsModal({
  person,
  onClose,
  isLoading = false,
  error = null,
  onSetProband,
  showTreeLink = false,
  testId,
  zIndex = 1100,
}: PersonDetailsModalProps) {
  const age = person ? formatAge(person.age, person.ageApproximate) : null;
  return (
    <div className={styles.modalOverlay} style={{ zIndex }} data-testid={testId}>
      <div
        className={styles.modalCard}
        onClick={event => {
          event.stopPropagation();
        }}
      >
        <div className={styles.modalHeader}>
          <div className={styles.modalHeaderLeft}>
            {person && (
              <PersonAvatar
                sex={person.sex}
                size="lg"
                avatarMediaId={person.avatarMediaId}
                avatarMediaType={person.avatarMediaType}
                avatarCropX={person.avatarCropX}
                avatarCropY={person.avatarCropY}
                avatarCropZoom={person.avatarCropZoom}
              />
            )}
            <div>
              <div className={styles.modalPersonName}>
                {person ? `${person.givenName ?? ''} ${person.surname ?? ''}`.trim() : 'Dane osoby'}
              </div>
              <div className={styles.modalPersonSub}>
                {person ? formatCompactYears(person) : ''}
                {age ? ` • ${age}` : ''}
              </div>
            </div>
          </div>
          <button type="button" aria-label="Zamknij" onClick={onClose} className={styles.modalCloseBtn}>
            ✕
          </button>
        </div>

        {isLoading && <div className={styles.modalBody} role="status">Wczytywanie danych osoby…</div>}
        {error && <div className={styles.modalBody} role="alert">{error}</div>}

        {person && !person.privateRecord && (
          <div className={styles.modalBody}>
            {(person.birthDateText ?? person.birthPlace) && (
              <div className={styles.modalRow}>
                <span className={styles.modalLabel}>Urodzenie</span>
                <span className={styles.modalValue}>
                  {person.birthDateText ?? ''}
                  {person.birthPlace
                    ? `${person.birthDateText ? ', ' : ''}${person.birthPlace}`
                    : ''}
                </span>
              </div>
            )}
            {(person.weddingDateText ?? person.weddingPlace) && (
              <div className={styles.modalRow}>
                <span className={styles.modalLabel}>Ślub</span>
                <span className={styles.modalValue}>
                  {person.weddingDateText ?? ''}
                  {person.weddingPlace
                    ? `${person.weddingDateText ? ', ' : ''}${person.weddingPlace}`
                    : ''}
                </span>
              </div>
            )}
            {person.lifeState === 'DECEASED' && (person.deathDateText ?? person.deathPlace) && (
              <div className={styles.modalRow}>
                <span className={styles.modalLabel}>Śmierć</span>
                <span className={styles.modalValue}>
                  {person.deathDateText ?? ''}
                  {person.deathPlace
                    ? `${person.deathDateText ? ', ' : ''}${person.deathPlace}`
                    : ''}
                </span>
              </div>
            )}
            {person.causeOfDeath && (
              <div className={styles.modalRow}>
                <span className={styles.modalLabel}>Przyczyna śmierci</span>
                <span className={styles.modalValue}>{person.causeOfDeath}</span>
              </div>
            )}
            {person.burialPlace && (
              <div className={styles.modalRow}>
                <span className={styles.modalLabel}>Miejsce pochówku</span>
                <span className={styles.modalValue}>{person.burialPlace}</span>
              </div>
            )}
          </div>
        )}

        <div className={styles.modalActions}>
          {person && !person.privateRecord && (
            <Link
              to={`/people/${String(person.id)}`}
              data-testid="modal-biography-link"
              onClick={onClose}
              className={styles.modalBtnPrimary}
            >
              📖 Przejdź do biografii
            </Link>
          )}
          {showTreeLink && person && !person.privateRecord && (
            <Link
              to={`/tree?personId=${String(person.id)}`}
              onClick={onClose}
              className={styles.modalBtnSecondary}
            >
              🌳 Przejdź do drzewa
            </Link>
          )}
          {onSetProband && person && (
            <button
              type="button"
              data-testid="modal-set-proband-button"
              onClick={onSetProband}
              className={styles.modalBtnSecondary}
            >
              🎯 Ustaw jako probanta
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
