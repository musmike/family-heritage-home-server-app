import { useEffect, useState } from 'react';
import { biographyApi } from '../../api/biographyApi';
import type { LifeState, PersonListItemDto } from '../../types/biography';
import PersonAvatar from '../PersonAvatar/PersonAvatar';
import styles from './PersonPickerModal.module.css';

interface PersonPickerModalProps {
  title: string;
  buttonLabel: string;
  selectedLabel?: string | null;
  lifeStateFilter?: LifeState;
  onSelect: (person: PersonListItemDto) => void;
  disabled?: boolean;
  buttonClassName?: string;
}

const PAGE_SIZE = 20;

const formatDate = (date: string | null, year: number | null): string =>
  date?.trim() || (year !== null ? String(year) : 'Brak daty');

const formatPlace = (place: string | null): string => place?.trim() || 'Nieznane miejsce';

const formatSex = (sex: PersonListItemDto['sex']): string => {
  if (sex === 'MALE') return 'Mężczyzna';
  if (sex === 'FEMALE') return 'Kobieta';
  if (sex === 'INTERSEX') return 'Interpłciowa';
  return 'Płeć nieznana';
};

export default function PersonPickerModal({
  title,
  buttonLabel,
  selectedLabel,
  lifeStateFilter,
  onSelect,
  disabled = false,
  buttonClassName,
}: PersonPickerModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [people, setPeople] = useState<PersonListItemDto[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setIsLoading(true);
    setError(null);
    void biographyApi
      .listPeople({
        search: query,
        lifeState: lifeStateFilter,
        includeArchived: true,
        sortBy: 'BIRTH_DATE_DESC',
        page,
        size: PAGE_SIZE,
      })
      .then(result => {
        if (!active) return;
        setPeople(result.content);
        setTotalPages(result.totalPages);
        setTotalElements(result.totalElements);
      })
      .catch(() => {
        if (active) setError('Nie udało się pobrać listy osób.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, lifeStateFilter, page, query]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const handleSelect = (person: PersonListItemDto) => {
    onSelect(person);
    setIsOpen(false);
    setQuery('');
    setPage(0);
  };

  return (
    <>
      <button
        type="button"
        className={`${styles.openButton} ${buttonClassName ?? ''}`}
        disabled={disabled}
        onClick={() => setIsOpen(true)}
      >
        {selectedLabel ? `👤 ${selectedLabel}` : `👤 ${buttonLabel}`}
      </button>
      {isOpen && (
        <div
          className={styles.backdrop}
        >
          <section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="person-picker-title">
            <header className={styles.header}>
              <div>
                <h2 id="person-picker-title">{title}</h2>
                <p>Wybierz osobę, porównując daty, miejsca i pozostałe informacje.</p>
              </div>
              <button type="button" className={styles.closeButton} aria-label="Zamknij" onClick={() => setIsOpen(false)}>×</button>
            </header>
            <div className={styles.searchRow}>
              <input
                autoFocus
                type="search"
                value={query}
                aria-label="Szukaj osób"
                placeholder="Filtruj po imieniu, nazwisku lub miejscu..."
                onChange={event => {
                  setQuery(event.target.value);
                  setPage(0);
                }}
              />
              <span>{isLoading ? 'Wczytywanie…' : `Znaleziono ${totalElements} osób`}</span>
            </div>
            <div className={styles.results} aria-live="polite">
              {error && <div className={styles.emptyState} role="alert">{error}</div>}
              {!error && !isLoading && people.length === 0 && <div className={styles.emptyState}>Nie znaleziono osób.</div>}
              {people.map(person => {
                const fullName = `${person.givenName ?? ''} ${person.surname ?? ''}`.trim() || `Osoba #${String(person.id)}`;
                const deceased = person.lifeState === 'DECEASED';
                const ageLabel = person.age === null
                  ? null
                  : `Wiek: ${person.ageApproximate ? 'ok. ' : ''}${String(person.age)}`;
                return (
                  <button type="button" key={person.id} className={styles.personRow} onClick={() => handleSelect(person)}>
                    <PersonAvatar
                      sex={person.sex}
                      size="md"
                      avatarMediaId={person.avatarMediaId}
                      avatarMediaType={person.avatarMediaType}
                      avatarCropX={person.avatarCropX}
                      avatarCropY={person.avatarCropY}
                      avatarCropZoom={person.avatarCropZoom}
                    />
                    <span className={styles.personInfo}>
                      <strong>{fullName}</strong>
                      <span>{formatSex(person.sex)} · {person.archived ? 'Zarchiwizowana' : person.lifeState === 'LIVING' ? 'Żyjąca' : deceased ? 'Zmarła' : 'Stan nieznany'}</span>
                      <span>Urodzenie: {formatDate(person.birthDateText, person.birthYear)} · {formatPlace(person.birthPlace)}</span>
                      {deceased && <span>Śmierć: {formatDate(person.deathDateText, person.deathYear)} · {formatPlace(person.deathPlace)}</span>}
                      {ageLabel && <span>{ageLabel}</span>}
                    </span>
                    <span className={styles.chooseMark}>Wybierz</span>
                  </button>
                );
              })}
            </div>
            <footer className={styles.footer}>
              <span>Strona {Math.min(page + 1, Math.max(totalPages, 1))} z {Math.max(totalPages, 1)}</span>
              <div>
                <button type="button" disabled={page === 0 || isLoading} onClick={() => setPage(current => current - 1)}>← Poprzednia</button>
                <button type="button" disabled={page + 1 >= totalPages || isLoading} onClick={() => setPage(current => current + 1)}>Następna →</button>
              </div>
            </footer>
          </section>
        </div>
      )}
    </>
  );
}
