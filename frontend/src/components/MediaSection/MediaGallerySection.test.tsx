import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import MediaGallerySection from './MediaGallerySection';
import { biographyApi } from '../../api/biographyApi';
import { mediaApi } from '../../api/mediaApi';

vi.mock('../../api/biographyApi', () => ({
  biographyApi: {
    getBiography: vi.fn(),
  },
}));

vi.mock('../../api/mediaApi', () => ({
  mediaApi: {
    getMediaByPerson: vi.fn(),
    getMediaByGrave: vi.fn(),
    getMediaByEvent: vi.fn(),
    getGalleryPage: vi.fn(),
    previewFilename: vi.fn(),
    uploadMedia: vi.fn(),
    uploadBatchMedia: vi.fn(),
    updateMedia: vi.fn(),
    updateMediaFaceTags: vi.fn(),
    detectMediaFaces: vi.fn(),
    bulkUpdateMedia: vi.fn(),
    linkExistingMedia: vi.fn(),
    unlinkMediaFromContext: vi.fn(),
    deleteMedia: vi.fn(),
    getThumbnailUrl: (id: number) => `http://mock/media/${String(id)}/thumbnail`,
    getFileUrl: (id: number) => `http://mock/media/${String(id)}/file`,
    getAllCollections: vi.fn().mockResolvedValue([]),
    getMediaById: vi.fn(),
    getVersionFileUrl: (id: number, vId: number) =>
      `http://mock/media/${String(id)}/versions/${String(vId)}/file`,
  },
}));

describe('MediaGallerySection Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const mockItems = [
      {
        id: 50,
        mediaType: 'IMAGE' as const,
        primaryContext: 'PERSON' as const,
        relativePath: 'undated/collections/jan_kowalski/jan_kowalski_portrait_01.jpg',
        fileName: 'jan_kowalski_portrait_01.jpg',
        mimeType: 'image/jpeg',
        fileSize: 1024,
        title: 'Portret ślubny',
        description: null,
        metadataDateText: '15.07.2018, godz. 14:23:08',
        metadataDateSource: 'EXIF: DateTimeOriginal (Data wykonania zdjęcia)',
        createdAt: '2026-10-31T10:00:00',
        personIds: [1],
        graveIds: [],
      },
      {
        id: 51,
        mediaType: 'VIDEO' as const,
        primaryContext: 'PERSON' as const,
        relativePath: 'undated/collections/jan_kowalski/nagranie_01.mp4',
        fileName: 'nagranie_01.mp4',
        mimeType: 'video/mp4',
        fileSize: 4096,
        title: 'Wywiad rodzinny',
        description: null,
        createdAt: '2026-10-31T11:00:00',
        personIds: [1],
        graveIds: [],
      },
    ];
    vi.mocked(mediaApi).getMediaByPerson.mockResolvedValue(mockItems);
    vi.mocked(mediaApi).getMediaByGrave.mockResolvedValue(mockItems);
    vi.mocked(mediaApi).getMediaByEvent.mockResolvedValue(mockItems);
  });

  it('should filter by image/video, open fullscreen lightbox, show metadata source tag, and allow linking existing gallery media', async () => {
    vi.mocked(mediaApi).getGalleryPage.mockResolvedValue({
      content: [
        {
          id: 99,
          mediaType: 'IMAGE',
          primaryContext: 'EVENT',
          relativePath: 'dated/1990s/1995/wakacje_01.jpg',
          fileName: 'wakacje_01.jpg',
          mimeType: 'image/jpeg',
          fileSize: 2048,
          title: 'Wujek na wakacjach',
          description: null,
          createdAt: '2026-10-31T12:00:00',
          personIds: [],
          graveIds: [],
        },
      ],
      page: 0,
      size: 60,
      totalElements: 1,
      totalPages: 1,
      totalImagesCount: 1,
      totalVideosCount: 0,
      collections: [],
    });

    render(
      <MemoryRouter>
        <MediaGallerySection
          context="PERSON"
          personId={1}
          primaryMediaId={50}
          isAdmin={true}
          sectionTitle="Zdjęcia i portrety tej osoby"
        />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('media-tile-50')).toBeInTheDocument();
    });
    expect(screen.getByTestId('media-tile-51')).toBeInTheDocument();

    // Filter to Videos Only -> hides image 50, keeps video 51
    fireEvent.click(screen.getByTestId('media-filter-video'));
    expect(screen.queryByTestId('media-tile-50')).not.toBeInTheDocument();
    expect(screen.getByTestId('media-tile-51')).toBeInTheDocument();

    // Reset filter to All
    fireEvent.click(screen.getByTestId('media-filter-all'));
    expect(screen.getByTestId('media-tile-50')).toBeInTheDocument();

    // Click tile 50 -> opens Fullscreen Lightbox and shows metadata source tag in details drawer
    fireEvent.click(screen.getByTestId('media-tile-50'));
    expect(screen.getByTestId('media-lightbox-modal')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('toggle-media-details-drawer'));
    expect(
      screen.getByText(/Nazwa pliku: jan_kowalski_portrait_01\.jpg/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/EXIF: DateTimeOriginal \(Data wykonania zdjęcia\)/i)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Zamknij szczegóły zdjęcia' }));
    expect(screen.getByTestId('toggle-media-details-drawer')).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(screen.getByTestId('toggle-media-details-drawer'));

    // Close lightbox and open "Wybierz istniejące z galerii" modal
    fireEvent.click(screen.getByTestId('media-lightbox-modal'));
    fireEvent.click(screen.getByTestId('open-link-existing-media-button'));

    await waitFor(() => {
      expect(screen.getByTestId('existing-gallery-candidate-99')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('existing-gallery-candidate-99'));
    fireEvent.click(screen.getByTestId('confirm-link-existing-media-button'));

    await waitFor(() => {
      expect(mediaApi.linkExistingMedia).toHaveBeenCalledWith(
        expect.objectContaining({ mediaIds: [99], personId: 1 })
      );
    });
  });

  it('should display primary photo badge for graves only when admin', async () => {
    // 1. Non-admin on GRAVE context
    const { unmount } = render(
      <MediaGallerySection
        context="GRAVE"
        graveId={10}
        primaryMediaId={50}
        isAdmin={false}
        sectionTitle="Zdjęcia nagrobka"
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('media-tile-50')).toBeInTheDocument();
    });
    expect(screen.queryByText(/⭐ Zdjęcie główne/i)).not.toBeInTheDocument();

    unmount();

    // 2. Admin on GRAVE context
    render(
      <MediaGallerySection
        context="GRAVE"
        graveId={10}
        primaryMediaId={50}
        isAdmin={true}
        sectionTitle="Zdjęcia nagrobka"
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('media-tile-50')).toBeInTheDocument();
    });
    expect(screen.getByText(/⭐ Zdjęcie główne/i)).toBeInTheDocument();
  });

  it('should render description as resizable textarea in edit modal', async () => {
    render(
      <MediaGallerySection
        context="PERSON"
        personId={1}
        isAdmin={true}
        sectionTitle="Zdjęcia i nagrania"
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('media-tile-50')).toBeInTheDocument();
    });

    // Open lightbox
    fireEvent.click(screen.getByTestId('media-tile-50'));

    // Open details drawer and edit mode
    fireEvent.click(screen.getByTestId('toggle-media-details-drawer'));
    fireEvent.click(screen.getByTestId('start-edit-media-item-button'));

    await waitFor(() => {
      const descField = screen.getByLabelText(/Opis tekstowy \(zwykły tekst\)/i);
      expect(descField.tagName.toLowerCase()).toBe('textarea');
    });
  });

  it('clears a depicted person and saves a text-only person with sex from the face editor', async () => {
    const taggedItem = {
      id: 50,
      mediaType: 'IMAGE' as const,
      primaryContext: 'PERSON' as const,
      relativePath: 'undated/collections/jan_kowalski/jan_kowalski_portrait_01.jpg',
      fileName: 'jan_kowalski_portrait_01.jpg',
      mimeType: 'image/jpeg',
      fileSize: 1024,
      title: 'Portret ślubny',
      description: null,
      createdAt: '2026-10-31T10:00:00',
      personIds: [2],
      graveIds: [],
      depictedPersons: [{
        linkId: 76,
        personId: 2,
        displayName: 'Jan Kowalski',
        sex: 'MALE' as const,
        linkType: 'DEPICTED' as const,
        faceX: 0.1,
        faceY: 0.1,
        faceWidth: 0.2,
        faceHeight: 0.2,
      }],
    };
    let updatedItem = taggedItem;
    vi.mocked(mediaApi).getMediaByPerson.mockImplementation(async () => [updatedItem]);
    vi.mocked(mediaApi).updateMediaFaceTags.mockImplementation(async (_mediaId, tags) => {
      updatedItem = {
        ...taggedItem,
        personIds: tags.flatMap(tag => tag.personId === null ? [] : [tag.personId]),
        depictedPersons: tags.map((tag, index) => ({
          linkId: index + 100,
          personId: tag.personId,
          personText: tag.personText,
          displayName: tag.personText ?? (tag.personId === null ? 'Niezidentyfikowana twarz' : 'Jan Kowalski'),
          sex: tag.personSex ?? null,
          linkType: 'DEPICTED' as const,
          faceX: tag.faceX,
          faceY: tag.faceY,
          faceWidth: tag.faceWidth,
          faceHeight: tag.faceHeight,
        })),
      };
      return updatedItem;
    });

    render(
      <MemoryRouter>
        <MediaGallerySection
          context="PERSON"
          personId={1}
          isAdmin={true}
          sectionTitle="Zdjęcia i nagrania"
        />
      </MemoryRouter>
    );

    await screen.findByTestId('media-tile-50');
    fireEvent.click(screen.getByTestId('media-tile-50'));
    fireEvent.click(screen.getByTestId('toggle-media-details-drawer'));
    fireEvent.click(screen.getByRole('button', { name: /Zaznacz osoby na zdjęciu/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Wyczyść osobę' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zapisz' }));

    await waitFor(() => {
      expect(mediaApi.updateMediaFaceTags).toHaveBeenCalledTimes(1);
    });
    const clearedPerson = vi.mocked(mediaApi).updateMediaFaceTags.mock.calls[0]?.[1][0];
    expect(clearedPerson).toMatchObject({
      personId: null,
      personText: null,
      faceX: 0.1,
      faceY: 0.1,
      faceWidth: 0.2,
      faceHeight: 0.2,
    });
    await waitFor(() => {
      expect(screen.queryByText('Jan Kowalski')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Zaznacz osoby na zdjęciu/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Osoba spoza bazy' }));
    fireEvent.change(screen.getByRole('textbox', {
      name: 'Imię i nazwisko lub opis osoby spoza bazy dla twarzy 1',
    }), {
      target: { value: 'Fotograf z Lublina' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Płeć osoby spoza bazy dla twarzy 1' }), {
      target: { value: 'INTERSEX' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Przypisz' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zapisz' }));

    await waitFor(() => {
      expect(mediaApi.updateMediaFaceTags).toHaveBeenCalledTimes(2);
    });
    expect(vi.mocked(mediaApi).updateMediaFaceTags.mock.calls[1]?.[1][0]).toMatchObject({
      personId: null,
      personText: 'Fotograf z Lublina',
      personSex: 'INTERSEX',
      faceX: 0.1,
      faceY: 0.1,
      faceWidth: 0.2,
      faceHeight: 0.2,
    });
  });

  it('keeps the face editor frame fixed and renders labels outside the zoomed image canvas', async () => {
    const taggedItem = {
      id: 50,
      mediaType: 'IMAGE' as const,
      primaryContext: 'PERSON' as const,
      relativePath: 'undated/collections/jan_kowalski/jan_kowalski_portrait_01.jpg',
      fileName: 'jan_kowalski_portrait_01.jpg',
      mimeType: 'image/jpeg',
      fileSize: 1024,
      title: 'Portret ślubny',
      description: null,
      createdAt: '2026-10-31T10:00:00',
      personIds: [2],
      graveIds: [],
      depictedPersons: [{
        linkId: 76,
        personId: 2,
        displayName: 'Jan Kowalski',
        sex: 'MALE' as const,
        linkType: 'DEPICTED' as const,
        faceX: 0.1,
        faceY: 0.1,
        faceWidth: 0.2,
        faceHeight: 0.2,
      }],
    };
    vi.mocked(mediaApi).getMediaByPerson.mockResolvedValue([taggedItem]);

    render(
      <MemoryRouter>
        <MediaGallerySection
          context="PERSON"
          personId={1}
          isAdmin={true}
          sectionTitle="Zdjęcia i nagrania"
        />
      </MemoryRouter>
    );

    await screen.findByTestId('media-tile-50');
    fireEvent.click(screen.getByTestId('media-tile-50'));
    fireEvent.click(screen.getByTestId('toggle-media-details-drawer'));
    fireEvent.click(screen.getByRole('button', { name: /Zaznacz osoby na zdjęciu/i }));

    const image = screen.getAllByAltText('Portret ślubny').at(-1)!;
    Object.defineProperty(image, 'naturalWidth', { configurable: true, value: 1600 });
    Object.defineProperty(image, 'naturalHeight', { configurable: true, value: 1200 });
    fireEvent.load(image);

    const viewport = screen.getByTestId('face-tag-viewport');
    const frameHeight = viewport.style.height;
    const canvas = screen.getByTestId('face-tag-canvas');
    const label = screen.getByTestId('face-tag-canvas-label');
    expect(canvas.style.transform).toBe('');
    expect(canvas.contains(label)).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Powiększ zdjęcie' }));
    await waitFor(() => {
      expect(screen.getByText('125%')).toBeInTheDocument();
    });
    expect(viewport.style.height).toBe(frameHeight);
  });

  it('shows recently tagged people when opening media details for editing', async () => {
    const personWithoutRegion = {
      id: 50,
      mediaType: 'IMAGE' as const,
      primaryContext: 'PERSON' as const,
      relativePath: 'undated/collections/jan_kowalski/jan_kowalski_portrait_01.jpg',
      fileName: 'jan_kowalski_portrait_01.jpg',
      mimeType: 'image/jpeg',
      fileSize: 1024,
      title: 'Portret ślubny',
      description: null,
      createdAt: '2026-10-31T10:00:00',
      personIds: [1],
      graveIds: [],
      depictedPersons: [{
        linkId: 76,
        personId: 2,
        displayName: 'Alicja Nowak',
        sex: null,
        linkType: 'DEPICTED' as const,
        faceX: null,
        faceY: null,
        faceWidth: null,
        faceHeight: null,
      }],
    };
    const updatedItem = {
      id: 50,
      mediaType: 'IMAGE' as const,
      primaryContext: 'PERSON' as const,
      relativePath: 'undated/collections/jan_kowalski/jan_kowalski_portrait_01.jpg',
      fileName: 'jan_kowalski_portrait_01.jpg',
      mimeType: 'image/jpeg',
      fileSize: 1024,
      title: 'Portret ślubny',
      description: null,
      createdAt: '2026-10-31T10:00:00',
      personIds: [1],
      graveIds: [],
      depictedPersons: [{
        linkId: 77,
        personId: 1,
        displayName: 'Jan Kowalski',
        sex: null,
        linkType: 'DEPICTED' as const,
        faceX: 0.1,
        faceY: 0.1,
        faceWidth: 0.2,
        faceHeight: 0.2,
      }],
    };

    vi.mocked(mediaApi).getMediaByPerson.mockResolvedValue([personWithoutRegion]);
    vi.mocked(mediaApi).detectMediaFaces.mockResolvedValue([
      { x: 0.1, y: 0.1, width: 0.2, height: 0.2 },
    ]);
    vi.mocked(mediaApi).updateMediaFaceTags.mockImplementation(() => {
      vi.mocked(mediaApi).getMediaByPerson.mockResolvedValue([updatedItem]);
      return Promise.resolve(updatedItem);
    });

    render(
      <MemoryRouter>
        <MediaGallerySection
          context="PERSON"
          personId={1}
          isAdmin={true}
          sectionTitle="Zdjęcia i nagrania"
        />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('media-tile-50')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('media-tile-50'));
    fireEvent.click(screen.getByTestId('toggle-media-details-drawer'));
    fireEvent.click(screen.getByRole('button', { name: /Zaznacz osoby na zdjęciu/i }));
    fireEvent.click(screen.getByRole('button', { name: /Wykryj twarze/i }));

    await waitFor(() => {
      expect(screen.getAllByText('Twarz 1').length).toBeGreaterThan(0);
      expect(screen.getByText('Brak prostokąta')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Dodaj prostokąt' }));

    const faceImage = screen.getAllByAltText('Portret ślubny').at(-1);
    const faceStage = faceImage?.parentElement;
    const faceRect = faceStage?.querySelector<HTMLElement>('[data-face-tag-key]');
    expect(faceStage).not.toBeNull();
    expect(faceRect).not.toBeNull();
    Object.defineProperty(faceStage!, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({
        x: 100,
        y: 100,
        left: 100,
        top: 100,
        right: 600,
        bottom: 500,
        width: 500,
        height: 400,
        toJSON: () => ({}),
      }),
    });
    Object.defineProperty(faceRect!, 'setPointerCapture', {
      configurable: true,
      value: vi.fn(),
    });
    Object.defineProperty(faceStage!, 'setPointerCapture', {
      configurable: true,
      value: vi.fn(),
    });
    const dispatchPointer = (
      element: HTMLElement,
      type: 'pointerdown' | 'pointermove' | 'pointerup',
      pointerId: number,
      clientX: number,
      clientY: number
    ) => {
      const event = new MouseEvent(type, { bubbles: true, clientX, clientY });
      Object.defineProperties(event, {
        pointerId: { value: pointerId },
        pointerType: { value: 'mouse' },
      });
      fireEvent(element, event);
    };
    dispatchPointer(faceStage!, 'pointerdown', 1, 150, 150);
    dispatchPointer(faceStage!, 'pointermove', 1, 200, 180);
    dispatchPointer(faceStage!, 'pointerup', 1, 200, 180);

    dispatchPointer(faceRect!, 'pointerdown', 1, 150, 150);
    dispatchPointer(faceStage!, 'pointermove', 1, 200, 180);
    dispatchPointer(faceStage!, 'pointermove', 1, 210, 180);
    dispatchPointer(faceStage!, 'pointerup', 1, 210, 180);

    const resizeHandle = screen.getByRole('button', { name: 'Zmień rozmiar zaznaczenia twarzy 2' });
    Object.defineProperty(resizeHandle, 'setPointerCapture', {
      configurable: true,
      value: vi.fn(),
    });
    dispatchPointer(resizeHandle, 'pointerdown', 2, 210, 180);
    dispatchPointer(faceStage!, 'pointermove', 2, 270, 220);
    dispatchPointer(faceStage!, 'pointermove', 2, 280, 230);
    dispatchPointer(faceStage!, 'pointerup', 2, 280, 230);

    expect(mediaApi.updateMediaFaceTags).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Zapisz' }));

    await waitFor(() => {
      expect(mediaApi.updateMediaFaceTags).toHaveBeenCalled();
    });
    const savedFaces = vi.mocked(mediaApi).updateMediaFaceTags.mock.calls.at(-1)?.[1];
    const savedFace = savedFaces?.find(face => face.personId === null);
    expect(savedFace?.faceX).toBeCloseTo(0.17);
    expect(savedFace?.faceY).toBeCloseTo(0.099);
    expect(savedFace?.faceWidth).toBeCloseTo(0.44);
    expect(savedFace?.faceHeight).toBeCloseTo(0.441);
    const savedPersonWithoutOriginalRegion = savedFaces?.find(face => face.personId === 2);
    expect(savedPersonWithoutOriginalRegion?.faceX).toBeCloseTo(0.1);
    expect(savedPersonWithoutOriginalRegion?.faceY).toBeCloseTo(0.125);
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Osoby widoczne na zdjęciu' })).not.toBeInTheDocument();
    });

    vi.mocked(biographyApi).getBiography.mockResolvedValue({
      id: 1,
      givenName: 'Jan',
      surname: 'Kowalski',
      sex: 'MALE',
      lifeState: 'DECEASED',
      archived: false,
      birthYear: 1900,
      birthDateText: '1 stycznia 1900',
      birthPlace: 'Kraków',
      deathYear: 1980,
      deathDateText: '2 lutego 1980',
      deathPlace: 'Warszawa',
      causeOfDeath: null,
      burialPlace: 'Kraków',
      age: 80,
      ageApproximate: false,
      names: [],
      originFamilies: [],
      spouseFamilies: [],
      rawGedcomData: null,
    });
    const viewerStage = screen.getByTestId('media-viewer-stage');
    const viewerImage = screen.getAllByAltText('Portret ślubny').at(-1)!;
    Object.defineProperty(viewerStage, 'clientWidth', { configurable: true, value: 800 });
    Object.defineProperty(viewerStage, 'clientHeight', { configurable: true, value: 600 });
    Object.defineProperty(viewerImage, 'clientWidth', { configurable: true, value: 500 });
    Object.defineProperty(viewerImage, 'clientHeight', { configurable: true, value: 400 });
    fireEvent.load(viewerImage);
    fireEvent.click(await screen.findByRole('button', { name: 'Pokaż dane osoby: Jan Kowalski' }));
    await screen.findByText('1 stycznia 1900, Kraków');
    expect(biographyApi.getBiography).toHaveBeenCalledWith(1);
    expect(screen.getByRole('link', { name: /Przejdź do biografii/ })).toHaveAttribute('href', '/people/1');
    expect(screen.getByRole('link', { name: /Przejdź do drzewa/ })).toHaveAttribute('href', '/tree?personId=1');
    fireEvent.click(screen.getByRole('button', { name: 'Zamknij' }));

    fireEvent.click(screen.getByTestId('start-edit-media-item-button'));

    await waitFor(() => {
      expect(screen.getByText('👁️ Na zdjęciu: Jan Kowalski')).toBeInTheDocument();
    });
  });
});