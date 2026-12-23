import {
  useCallback,
  useState,
  useEffect,
  useLayoutEffect,
  useId,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import axios from 'axios';
import { createPortal } from 'react-dom';
import { mediaApi } from '../../api/mediaApi';
import { biographyApi } from '../../api/biographyApi';
import PersonDetailsModal from '../PersonDetailsModal';
import PersonPickerModal from '../PersonPickerModal/PersonPickerModal';
import InteractiveAvatarCropper from '../PersonAvatar/InteractiveAvatarCropper';
import styles from './MediaGallerySection.module.css';
import { useZoomPan } from './useZoomPan';
import type {
  MediaCollectionDto,
  MediaItemDto,
  MediaPrimaryContext,
  MediaType,
  SaveMediaPersonLinkRequestDto,
} from '../../types/media';
import type { PersonBiographyDto, PersonSex } from '../../types/biography';

interface MediaItemLightboxModalProps {
  items: MediaItemDto[];
  activeIndex: number | null;
  context?: MediaPrimaryContext;
  graveId?: number;
  personId?: number;
  eventId?: number;
  collectionId?: number | null;
  primaryMediaId?: number | null;
  isAdmin: boolean;
  onClose: () => void;
  onNavigateIndex: (nextIndex: number) => void;
  onMediaUpdated: () => Promise<void> | void;
}

const QUALIFIER_OPTIONS = [
  { value: 'EXACT', label: 'Dokładnie' },
  { value: 'ABOUT', label: 'Około (ok.)' },
  { value: 'ESTIMATED', label: 'Szacunkowo' },
  { value: 'BEFORE', label: 'Przed' },
  { value: 'AFTER', label: 'Po' },
];

export const getMediaPersonLabels = (mediaType: MediaType) => {
  if (mediaType === 'VIDEO') {
    return {
      sectionTitle: 'Osoby na nagraniu wideo, osoby powiązane oraz autorzy (z bazy lub tekstowo):',
      depictedOption: '🎬 Osoba widoczna na filmie',
      relatedOption: '🔗 Osoba powiązana z filmem',
      authorOption: '🎥 Autor nagrania wideo (kto nagrał)',
      depictedBadge: '🎬 Na filmie',
      relatedBadge: '🔗 Powiązana',
      authorBadge: '🎥 Autor',
      depictedSummary: '🎬 Osoby na filmie:',
      authorSummary: '🎥 Autor filmu:',
    };
  }
  if (mediaType === 'AUDIO') {
    return {
      sectionTitle: 'Osoby na nagraniu audio (głos), osoby powiązane oraz autorzy (z bazy lub tekstowo):',
      depictedOption: '🎙️ Osoba słyszalna na nagraniu',
      relatedOption: '🔗 Osoba powiązana z nagraniem',
      authorOption: '🎧 Autor nagrania audio',
      depictedBadge: '🎙️ Na nagraniu',
      relatedBadge: '🔗 Powiązana',
      authorBadge: '🎧 Autor',
      depictedSummary: '🎙️ Osoby na nagraniu audio:',
      authorSummary: '🎧 Autor nagrania:',
    };
  }
  return {
    sectionTitle: 'Osoby na zdjęciu, osoby powiązane oraz autorzy (z bazy lub tekstowo):',
    depictedOption: '👁️ Osoba widoczna na zdjęciu',
    relatedOption: '🔗 Osoba powiązana ze zdjęciem',
    authorOption: '📷 Autor zdjęcia (kto wykonał)',
    depictedBadge: '👁️ Na zdjęciu',
    relatedBadge: '🔗 Powiązana',
    authorBadge: '📷 Autor',
    depictedSummary: '👁️ Osoby na zdjęciu:',
    authorSummary: '📷 Autor:',
  };
};

const getVersionTypeOptions = (mediaType: MediaType): { value: string; label: string }[] => {
  if (mediaType === 'VIDEO') {
    return [
      { value: 'RESTORED', label: 'Wersja odnowiona / zrekonstruowana' },
      { value: 'ENHANCED', label: 'Wersja w wyższej jakości (upscale / 60 kl./s)' },
      { value: 'COLORIZED', label: 'Wersja w kolorze' },
      { value: 'ORIGINAL', label: 'Oryginał' },
      { value: 'OTHER', label: 'Inna wersja (np. poprawiony dźwięk / napisy)' },
    ];
  }
  if (mediaType === 'AUDIO') {
    return [
      { value: 'RESTORED', label: 'Wersja odszumiona / oczyszczona (remaster)' },
      { value: 'ENHANCED', label: 'Wersja wzmocniona / wyostrzona' },
      { value: 'ORIGINAL', label: 'Oryginał' },
      { value: 'OTHER', label: 'Inna wersja (np. fragment nagrania)' },
    ];
  }
  return [
    { value: 'RESTORED', label: 'Wersja odnowiona (po retuszu)' },
    { value: 'COLORIZED', label: 'Wersja w kolorze' },
    { value: 'ENHANCED', label: 'Wersja wyostrzona / poprawiona' },
    { value: 'REVERSE', label: '🔄 Strona odwrotna (Rewers zdjęcia)' },
    { value: 'ORIGINAL', label: 'Oryginał' },
    { value: 'OTHER', label: 'Inna wersja' },
  ];
};

interface FaceTagDraft {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hasRectangle: boolean;
  personId: number | null;
  personName: string | null;
  personText?: string | null;
  personSex?: PersonSex | null;
}

interface FaceTagManualPersonDraft {
  key: string;
  name: string;
  sex: PersonSex;
}

const getPolishWeekdayLabel = (y: string, m: string, d: string): string | null => {
  const yNum = Number(y);
  const mNum = Number(m);
  const dNum = Number(d);
  if (!yNum || !mNum || !dNum || mNum < 1 || mNum > 12 || dNum < 1 || dNum > 31) return null;
  const date = new Date(Date.UTC(yNum, mNum - 1, dNum, 12, 0, 0));
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('pl-PL', { weekday: 'long' }).format(date);
};

const toIsoDateInputValue = (y: string, m: string, d: string): string => {
  const yNum = Number(y);
  const mNum = Number(m);
  const dNum = Number(d);
  if (!yNum || !mNum || !dNum || mNum < 1 || mNum > 12 || dNum < 1 || dNum > 31) return '';
  return `${String(yNum).padStart(4, '0')}-${String(mNum).padStart(2, '0')}-${String(dNum).padStart(2, '0')}`;
};

const parseOptInt = (val: string): number | null => {
  const trimmed = val.trim();
  if (trimmed === '') return null;
  const num = Number(trimmed);
  return Number.isNaN(num) ? null : num;
};

const numToStr = (val: number | null | undefined): string =>
  val !== undefined && val !== null ? String(val) : '';

export default function MediaItemLightboxModal({
  items,
  activeIndex,
  context,
  graveId,
  personId,
  eventId,
  collectionId,
  primaryMediaId,
  isAdmin,
  onClose,
  onNavigateIndex,
  onMediaUpdated,
}: MediaItemLightboxModalProps) {
  const versionFileInputId = useId();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const zoomTargetRef = useRef<HTMLDivElement | null>(null);
  const viewerImageRef = useRef<HTMLImageElement | null>(null);
  const [viewportSize, setViewportSize] = useState({
    width: window.innerWidth,
    height: window.innerHeight,
  });
  const [viewerStageSize, setViewerStageSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const updateViewportSize = () => {
      setViewportSize({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', updateViewportSize);
    return () => window.removeEventListener('resize', updateViewportSize);
  }, []);

  const rawActiveItem =
    activeIndex !== null && activeIndex >= 0 && activeIndex < items.length
      ? items[activeIndex]
      : null;

  const [liveUpdatedItem, setLiveUpdatedItem] = useState<MediaItemDto | null>(null);
  const activeItem =
    liveUpdatedItem !== null && liveUpdatedItem.id === rawActiveItem?.id
      ? liveUpdatedItem
      : rawActiveItem;

  const [selectedVersionId, setSelectedVersionId] = useState<number | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [lightboxImageSize, setLightboxImageSize] = useState<{
    src: string;
    width: number;
    height: number;
  } | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [isPinching, setIsPinching] = useState<boolean>(false);
  const [swipeTouchStart, setSwipeTouchStart] = useState<{ x: number; y: number } | null>(null);

  const MIN_ZOOM = 1;
  const MAX_ZOOM = 6;
  const DOUBLE_TAP_ZOOM = 2.5;
  const viewRef = useRef({ zoom: 1, pan: { x: 0, y: 0 } });
  const pinchRef = useRef<{
    dist: number;
    zoom: number;
    pan: { x: number; y: number };
    midX: number;
    midY: number;
  } | null>(null);
  const tapStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastTapRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const lastTouchAtRef = useRef<number>(0);

  useEffect(() => {
    viewRef.current = { zoom, pan };
  }, [zoom, pan]);

  const clampPan = (nextPan: { x: number; y: number }, scale: number) => {
    const stage = stageRef.current;
    const content = zoomTargetRef.current;
    if (!stage || !content) return nextPan;
    const maxX = Math.max(0, (content.offsetWidth * scale - stage.clientWidth) / 2);
    const maxY = Math.max(0, (content.offsetHeight * scale - stage.clientHeight) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, nextPan.x)),
      y: Math.min(maxY, Math.max(-maxY, nextPan.y)),
    };
  };

  const setView = (nextZoom: number, nextPan: { x: number; y: number }) => {
    viewRef.current = { zoom: nextZoom, pan: nextPan };
    setZoom(nextZoom);
    setPan(nextPan);
  };

  const zoomAt = (targetZoom: number, clientX?: number, clientY?: number) => {
    const { zoom: currentZoom, pan: currentPan } = viewRef.current;
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, targetZoom));
    if (next <= MIN_ZOOM) {
      setView(MIN_ZOOM, { x: 0, y: 0 });
      return;
    }
    let anchorX = 0;
    let anchorY = 0;
    const stage = stageRef.current;
    if (stage && clientX !== undefined && clientY !== undefined) {
      const rect = stage.getBoundingClientRect();
      anchorX = clientX - (rect.left + rect.width / 2);
      anchorY = clientY - (rect.top + rect.height / 2);
    }
    const ratio = next / currentZoom;
    setView(next, clampPan({
      x: anchorX - ratio * (anchorX - currentPan.x),
      y: anchorY - ratio * (anchorY - currentPan.y),
    }, next));
  };

  // Carousel animation state (-1 prev, 0 idle, 1 next)
  const [swipeOffsetX, setSwipeOffsetX] = useState<number>(0);
  const [carouselAnimTarget, setCarouselAnimTarget] = useState<-1 | 0 | 1>(0);

  const [showDetailsDrawer, setShowDetailsDrawer] = useState<boolean>(false);
  const [showFaceTagOverlay, setShowFaceTagOverlay] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const [showVersionUpload, setShowVersionUpload] = useState<boolean>(false);
  const [versionFile, setVersionFile] = useState<File | null>(null);
  const [versionTypeInput, setVersionTypeInput] = useState<string>('RESTORED');
  const [versionLabelInput, setVersionLabelInput] = useState<string>('');
  const [versionSetAsMain, setVersionSetAsMain] = useState<boolean>(true);
  const [versionUploadProgress, setVersionUploadProgress] = useState<{
      loadedBytes: number;
      totalBytes: number;
      percent: number;
  } | null>(null);
  const [editingVersionId, setEditingVersionId] = useState<number | null>(null);
  const [editVersionTypeInput, setEditVersionTypeInput] = useState<string>('RESTORED');
  const [editVersionLabelInput, setEditVersionLabelInput] = useState<string>('');
  const [isEditingFaceTags, setIsEditingFaceTags] = useState<boolean>(false);
  const [faceTags, setFaceTags] = useState<FaceTagDraft[]>([]);
  const [faceTagManualPersonDraft, setFaceTagManualPersonDraft] = useState<FaceTagManualPersonDraft | null>(null);
  const [faceTagError, setFaceTagError] = useState<string | null>(null);
  const [faceTagNotice, setFaceTagNotice] = useState<string | null>(null);
  const [faceTagSaving, setFaceTagSaving] = useState<boolean>(false);
  const [isDrawingFaceTag, setIsDrawingFaceTag] = useState<boolean>(false);
  const [faceTagDrawTargetKey, setFaceTagDrawTargetKey] = useState<string | null>(null);
  const [faceTagImageDimensions, setFaceTagImageDimensions] = useState<{
    src: string;
    width: number;
    height: number;
  } | null>(null);
  const [draftFaceTag, setDraftFaceTag] = useState<
    Omit<FaceTagDraft, 'key' | 'personId' | 'personName' | 'hasRectangle' | 'personText' | 'personSex'> | null
  >(null);
  const faceTagStageRef = useRef<HTMLDivElement | null>(null);
  const faceTagViewportRef = useRef<HTMLDivElement | null>(null);
  const [isFaceTagPinching, setIsFaceTagPinching] = useState(false);
  const [isFaceTagPanning, setIsFaceTagPanning] = useState(false);
  const [selectedPersonId, setSelectedPersonId] = useState<number | null>(null);
  const [selectedPersonDetails, setSelectedPersonDetails] = useState<PersonBiographyDto | null>(null);
  const [isLoadingSelectedPerson, setIsLoadingSelectedPerson] = useState<boolean>(false);
  const [selectedPersonError, setSelectedPersonError] = useState<string | null>(null);
  const selectedPersonRequestRef = useRef(0);
  const faceTagDragStartRef = useRef<{ x: number; y: number } | null>(null);
  const faceTagPanStartRef = useRef<{ x: number; y: number; pan: { x: number; y: number } } | null>(null);
  const faceTagSuppressClickRef = useRef(false);
  const faceTagRectDragRef = useRef<{
    key: string;
    mode: 'move' | 'resize';
    startClientX: number;
    startClientY: number;
    stageWidth: number;
    stageHeight: number;
    rect: FaceTagDraft;
    moved: boolean;
  } | null>(null);
  const faceTagPinchRef = useRef<{
    distance: number;
    zoom: number;
    pan: { x: number; y: number };
    midX: number;
    midY: number;
  } | null>(null);

  const activeSelectedVersion =
    activeItem && selectedVersionId !== null
      ? activeItem.versions?.find(version => version.id === selectedVersionId) ?? null
      : null;
  const faceTagImageUrl = activeItem
    ? activeSelectedVersion
      ? mediaApi.getVersionFileUrl(activeItem.id, activeSelectedVersion.id)
      : mediaApi.getFileUrl(activeItem.id)
    : '';
  const faceTagImageDimensionsAreCurrent =
    faceTagImageDimensions?.src === faceTagImageUrl &&
    faceTagImageDimensions.width > 0 &&
    faceTagImageDimensions.height > 0;
  const maxFaceTagWidth = Math.min(viewportSize.width * 0.78, 900);
  const faceTagBaseWidth = faceTagImageDimensionsAreCurrent
    ? Math.min(
      maxFaceTagWidth,
      viewportSize.height * 0.53 * faceTagImageDimensions.width / faceTagImageDimensions.height
    )
    : maxFaceTagWidth;
  const faceTagBaseHeight = faceTagImageDimensionsAreCurrent
    ? faceTagBaseWidth * faceTagImageDimensions.height / faceTagImageDimensions.width
    : null;
  const faceTagZoomPan = useZoomPan({
    width: faceTagBaseWidth,
    height: faceTagBaseHeight ?? viewportSize.height * 0.53,
  }, MIN_ZOOM, MAX_ZOOM);
  const setFaceTagViewportRef = useCallback((element: HTMLDivElement | null) => {
    faceTagViewportRef.current = element;
    faceTagZoomPan.stageRef(element);
  }, [faceTagZoomPan.stageRef]);

  const [isEditingItem, setIsEditingItem] = useState<boolean>(false);
  const [editFileName, setEditFileName] = useState<string>('');
  const [editFolderName, setEditFolderName] = useState<string>('');
  const [editCollectionIds, setEditCollectionIds] = useState<number[]>([]);
  const [addCollectionSelectId, setAddCollectionSelectId] = useState<string>('');
  const [editIsPortrait, setEditIsPortrait] = useState<boolean>(false);
  const [editPortraitType, setEditPortraitType] = useState<'SINGLE' | 'GROUP'>('SINGLE');
  const [editIsUnknown, setEditIsUnknown] = useState<boolean>(false);

  const [editTitle, setEditTitle] = useState<string>('');
  const [editInscription, setEditInscription] = useState<string>('');
  const [editDescription, setEditDescription] = useState<string>('');
  const [editSourceText, setEditSourceText] = useState<string>('');
  const [editDateMode, setEditDateMode] = useState<'MANUAL' | 'METADATA' | 'EVENT' | 'UNDATED'>('MANUAL');
  const [editSelectedMetadataTag, setEditSelectedMetadataTag] = useState<string>('');
  const [editIsBetween, setEditIsBetween] = useState<boolean>(false);
  const [editDateQual, setEditDateQual] = useState<string>('EXACT');
  const [editYear, setEditYear] = useState<string>('');
  const [editMonth, setEditMonth] = useState<string>('');
  const [editDay, setEditDay] = useState<string>('');
  const [editTimeQual, setEditTimeQual] = useState<string>('EXACT');
  const [editHour, setEditHour] = useState<string>('');
  const [editMinute, setEditMinute] = useState<string>('');
  const [editSecond, setEditSecond] = useState<string>('');
  const [editRangeEndQual, setEditRangeEndQual] = useState<string>('EXACT');
  const [editRangeEndYear, setEditRangeEndYear] = useState<string>('');
  const [editRangeEndMonth, setEditRangeEndMonth] = useState<string>('');
  const [editRangeEndDay, setEditRangeEndDay] = useState<string>('');
  const [editRangeEndTimeQual, setEditRangeEndTimeQual] = useState<string>('EXACT');
  const [editRangeEndHour, setEditRangeEndHour] = useState<string>('');
  const [editRangeEndMinute, setEditRangeEndMinute] = useState<string>('');
  const [editRangeEndSecond, setEditRangeEndSecond] = useState<string>('');

  const [editPersonLinks, setEditPersonLinks] = useState<
    (SaveMediaPersonLinkRequestDto & { displayLabel: string })[]
  >([]);
  const [linkRoleType, setLinkRoleType] = useState<'DEPICTED' | 'RELATED' | 'AUTHOR'>('DEPICTED');
  const [linkTextInput, setLinkTextInput] = useState<string>('');
  const [linkTextSex, setLinkTextSex] = useState<PersonSex>('UNKNOWN');

  const [showCropper, setShowCropper] = useState<boolean>(false);
  const [showDeleteFileConfirm, setShowDeleteFileConfirm] = useState<boolean>(false);
  const [versionIdToDelete, setVersionIdToDelete] = useState<number | null>(null);
  const [showUnlinkConfirm, setShowUnlinkConfirm] = useState<boolean>(false);
  const [availableCollections, setAvailableCollections] = useState<MediaCollectionDto[]>([]);
  const [unlinkTargetCollectionId, setUnlinkTargetCollectionId] = useState<string>('');

  const triggerSlideNavigation = (direction: -1 | 1) => {
    if (items.length <= 1 || activeIndex === null || carouselAnimTarget !== 0) return;
    setCarouselAnimTarget(direction);
    setSwipeOffsetX(0);
    window.setTimeout(() => {
      setCarouselAnimTarget(0);
      onNavigateIndex((activeIndex + direction + items.length) % items.length);
    }, 260);
  };

  const syncSingleEditFields = (item: MediaItemDto) => {
    const pLabels = getMediaPersonLabels(item.mediaType);
    setEditFileName(item.fileName);
    setEditFolderName('');
    setEditCollectionIds(
      item.collectionIds && item.collectionIds.length > 0
        ? item.collectionIds
        : item.collectionId
          ? [item.collectionId]
          : []
    );
    setEditIsPortrait(Boolean(item.portrait));
    setEditPortraitType(item.groupPortrait ? 'GROUP' : 'SINGLE');
    setEditIsUnknown(Boolean(item.unknownMedia));
    setEditTitle(item.title ?? '');
    setEditInscription(item.inscriptionText ?? '');
    setEditDescription(item.description ?? '');
    setEditSourceText(item.sourceText ?? '');
    setEditDateMode('MANUAL');
    setEditSelectedMetadataTag(
      item.metadataDateSource ?? item.availableMetadataDates?.at(0)?.sourceTag ?? ''
    );
    setEditIsBetween(item.betweenRange === true);
    setEditDateQual(item.dateQualifier ?? 'EXACT');
    setEditYear(numToStr(item.year));
    setEditMonth(numToStr(item.month));
    setEditDay(numToStr(item.day));
    setEditTimeQual(item.timeQualifier ?? 'EXACT');
    setEditHour(numToStr(item.hour));
    setEditMinute(numToStr(item.minute));
    setEditSecond(numToStr(item.second));
    setEditRangeEndQual(item.rangeEndQualifier ?? 'EXACT');
    setEditRangeEndYear(numToStr(item.rangeEndYear));
    setEditRangeEndMonth(numToStr(item.rangeEndMonth));
    setEditRangeEndDay(numToStr(item.rangeEndDay));
    setEditRangeEndTimeQual(item.rangeEndTimeQualifier ?? 'EXACT');
    setEditRangeEndHour(numToStr(item.rangeEndHour));
    setEditRangeEndMinute(numToStr(item.rangeEndMinute));
    setEditRangeEndSecond(numToStr(item.rangeEndSecond));

    const combinedLinks: (SaveMediaPersonLinkRequestDto & { displayLabel: string })[] = [];
    for (const d of item.depictedPersons ?? []) {
      combinedLinks.push({
        personId: d.personId,
        personText: d.personText,
        personSex: d.sex,
        linkType: 'DEPICTED',
        faceX: d.faceX,
        faceY: d.faceY,
        faceWidth: d.faceWidth,
        faceHeight: d.faceHeight,
        displayLabel: `${pLabels.depictedBadge}: ${d.displayName}`,
      });
    }
    for (const r of item.relatedPersons ?? []) {
      combinedLinks.push({
        personId: r.personId,
        personText: r.personText,
        personSex: r.sex,
        linkType: 'RELATED',
        displayLabel: `${pLabels.relatedBadge}: ${r.displayName}`,
      });
    }
    for (const a of item.authors ?? []) {
      combinedLinks.push({
        personId: a.personId,
        personText: a.personText,
        personSex: a.sex,
        linkType: 'AUTHOR',
        displayLabel: `${pLabels.authorBadge}: ${a.displayName}`,
      });
    }
    setEditPersonLinks(combinedLinks);
  };

  useEffect(() => {
    if (!rawActiveItem) return;
    setLiveUpdatedItem(null);
    setSelectedVersionId(null);
    setShowFaceTagOverlay(true);
    setView(1, { x: 0, y: 0 });
    setIsEditingItem(false);
    setShowCropper(false);
    setShowVersionUpload(false);
    setEditingVersionId(null);
    setErrorMessage(null);
    setSwipeOffsetX(0);
    setCarouselAnimTarget(0);
    syncSingleEditFields(rawActiveItem);
  }, [rawActiveItem?.id]);

  useEffect(() => {
    if (activeIndex === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && items.length > 1) {
        triggerSlideNavigation(-1);
      } else if (e.key === 'ArrowRight' && items.length > 1) {
        triggerSlideNavigation(1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeIndex, items.length, onClose, onNavigateIndex, carouselAnimTarget]);

  const isImageActive = activeItem?.mediaType === 'IMAGE';
  const isViewerOpen = activeItem !== null && activeIndex !== null;

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage || !isViewerOpen || !isImageActive) return;

    const updateLayout = () => {
      const currentStage = stageRef.current;
      const image = viewerImageRef.current;
      if (currentStage) {
        const nextStageSize = {
          width: currentStage.clientWidth,
          height: currentStage.clientHeight,
        };
        setViewerStageSize(current =>
          current.width === nextStageSize.width && current.height === nextStageSize.height
            ? current
            : nextStageSize
        );
      }
      if (!image || !image.complete || image.naturalWidth <= 0) return;
      const nextImageSize = {
        src: image.currentSrc || image.src,
        width: image.clientWidth,
        height: image.clientHeight,
      };
      setLightboxImageSize(current =>
        current?.src === nextImageSize.src &&
        current.width === nextImageSize.width &&
        current.height === nextImageSize.height
          ? current
          : nextImageSize
      );
    };
    updateLayout();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateLayout);
      return () => window.removeEventListener('resize', updateLayout);
    }

    const observer = new ResizeObserver(updateLayout);
    observer.observe(stage);
    if (viewerImageRef.current) observer.observe(viewerImageRef.current);
    return () => observer.disconnect();
  }, [
    activeItem?.id,
    isImageActive,
    isViewerOpen,
    selectedVersionId,
    showDetailsDrawer,
    viewportSize.height,
    viewportSize.width,
  ]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const content = zoomTargetRef.current;
    if (!stage || !content) return;
    const maxX = Math.max(0, (content.offsetWidth * zoom - stage.clientWidth) / 2);
    const maxY = Math.max(0, (content.offsetHeight * zoom - stage.clientHeight) / 2);
    const nextPan = {
      x: Math.min(maxX, Math.max(-maxX, pan.x)),
      y: Math.min(maxY, Math.max(-maxY, pan.y)),
    };
    if (nextPan.x !== pan.x || nextPan.y !== pan.y) {
      viewRef.current = { zoom, pan: nextPan };
      setPan(nextPan);
    }
  }, [
    lightboxImageSize?.height,
    lightboxImageSize?.width,
    pan.x,
    pan.y,
    showDetailsDrawer,
    viewerStageSize.height,
    viewerStageSize.width,
    viewportSize.height,
    viewportSize.width,
    zoom,
  ]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !isViewerOpen || !isImageActive) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
      const speed = e.ctrlKey ? 0.01 : 0.0015;
      zoomAt(viewRef.current.zoom * Math.exp(-e.deltaY * unit * speed), e.clientX, e.clientY);
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [isViewerOpen, isImageActive]);

  if (!activeItem || activeIndex === null) return null;

  const personLabels = getMediaPersonLabels(activeItem.mediaType);

  const doesUnlinkRequireTargetCollection = (): boolean => {
    const remainingEvents = (activeItem.eventIds ?? []).filter(id => id !== eventId);
    const remainingGraves = activeItem.graveIds.filter(id => id !== graveId);
    const remainingPersons = activeItem.personIds.filter(id => id !== personId);
    const currentCols =
      activeItem.collectionIds && activeItem.collectionIds.length > 0
        ? activeItem.collectionIds
        : activeItem.collectionId
          ? [activeItem.collectionId]
          : [];
    const remainingCols = currentCols.filter(id => id !== collectionId);

    const losingEventFolder =
      eventId !== undefined &&
      remainingEvents.length === 0 &&
      activeItem.primaryContext === 'EVENT';
    const losingGraveFolder =
      graveId !== undefined &&
      remainingGraves.length === 0 &&
      activeItem.primaryContext === 'GRAVE';
    const losingAllRefs =
      remainingEvents.length === 0 &&
      remainingGraves.length === 0 &&
      remainingPersons.length === 0 &&
      remainingCols.length === 0;

    return (
      losingAllRefs ||
      ((losingEventFolder || losingGraveFolder) &&
        remainingCols.length === 0 &&
        remainingEvents.length === 0 &&
        remainingGraves.length === 0)
    );
  };

  const handleOpenUnlinkModal = async () => {
    setErrorMessage(null);
    setShowUnlinkConfirm(true);
    try {
      const cols = await mediaApi.getAllCollections();
      setAvailableCollections(cols);
    } catch {
      setAvailableCollections([]);
    }
  };

  const handleConfirmUnlink = async () => {
    const needsCollection = doesUnlinkRequireTargetCollection();
    if (needsCollection && unlinkTargetCollectionId === '') {
      setErrorMessage('Wybierz kolekcję docelową, do której ma trafić odpinany plik.');
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await mediaApi.unlinkMediaFromContext(activeItem.id, {
        graveId,
        personId,
        eventId,
        collectionId: collectionId ?? undefined,
        targetCollectionId:
          unlinkTargetCollectionId !== '' ? Number(unlinkTargetCollectionId) : undefined,
      });
      setShowUnlinkConfirm(false);
      onClose();
      await onMediaUpdated();
    } catch (err: unknown) {
      if (axios.isAxiosError<{ message?: string }>(err) && err.response?.data.message) {
        setErrorMessage(err.response.data.message);
      } else {
        setErrorMessage('Nie udało się odpiąć pliku z tego miejsca.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDeleteFile = async () => {
    setIsSubmitting(true);
    try {
      await mediaApi.deleteMedia(activeItem.id);
      setShowDeleteFileConfirm(false);
      onClose();
      await onMediaUpdated();
    } catch {
      setErrorMessage('Nie udało się usunąć pliku.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDeleteVersion = async () => {
    if (versionIdToDelete === null) return;
    setIsSubmitting(true);
    try {
      const updated = await mediaApi.deleteMediaVersion(activeItem.id, versionIdToDelete);
      setLiveUpdatedItem(updated);
      setVersionIdToDelete(null);
      setSelectedVersionId(null);
      await onMediaUpdated();
    } catch {
      setErrorMessage('Nie można usunąć tej wersji pliku.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartEditMode = async () => {
    syncSingleEditFields(activeItem);
    setIsEditingItem(true);
    try {
      const cols = await mediaApi.getAllCollections();
      setAvailableCollections(cols);
    } catch {
      // Ignore collection fetch error
    }
  };

  const handleOpenVersionUpload = () => {
    setVersionFile(null);
    setVersionLabelInput('');
    setVersionTypeInput('RESTORED');
    setVersionSetAsMain(true);
    setErrorMessage(null);
    setShowVersionUpload(true);
  };

  const handleOpenVersionEdit = (version: NonNullable<MediaItemDto['versions']>[number]) => {
    setEditingVersionId(version.id);
    setEditVersionTypeInput(version.versionType);
    setEditVersionLabelInput(version.versionLabel);
    setErrorMessage(null);
  };

  const handleSaveVersionEdit = async () => {
    if (editingVersionId === null) return;
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const updated = await mediaApi.updateMediaVersion(activeItem.id, editingVersionId, {
        versionType: editVersionTypeInput,
        versionLabel: editVersionLabelInput,
      });
      setLiveUpdatedItem(updated);
      setSelectedVersionId(editingVersionId);
      setEditingVersionId(null);
      await onMediaUpdated();
    } catch (error: unknown) {
      if (axios.isAxiosError<{ message?: string }>(error) && error.response?.data.message) {
        setErrorMessage(error.response.data.message);
      } else {
        setErrorMessage('Nie udało się zmienić typu wersji.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMoveCollectionOrder = (idx: number, dir: -1 | 1) => {
    setEditCollectionIds(prev => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const tmp = copy[idx];
      copy[idx] = copy[target];
      copy[target] = tmp;
      return copy;
    });
  };

  const handleSaveItemEdit = async () => {
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const updated = await mediaApi.updateMedia(activeItem.id, {
        fileName: editFileName,
        customFolderName: editFolderName.trim() || null,
        collectionIds: editCollectionIds,
        portrait: editIsPortrait,
        groupPortrait: editIsPortrait ? editPortraitType === 'GROUP' : false,
        unknownMedia: editIsUnknown,
        title: editTitle,
        inscriptionText: editInscription,
        description: editDescription,
        sourceText: editSourceText,
        dateSourceMode: editDateMode,
        selectedMetadataSourceTag: editSelectedMetadataTag || null,
        contextEventId: eventId ?? null,
        isBetweenRange: editIsBetween,
        dateQualifier: editDateQual,
        year: parseOptInt(editYear),
        month: parseOptInt(editMonth),
        day: parseOptInt(editDay),
        timeQualifier: editTimeQual,
        hour: parseOptInt(editHour),
        minute: parseOptInt(editMinute),
        second: parseOptInt(editSecond),
        rangeEndQualifier: editRangeEndQual,
        rangeEndYear: parseOptInt(editRangeEndYear),
        rangeEndMonth: parseOptInt(editRangeEndMonth),
        rangeEndDay: parseOptInt(editRangeEndDay),
        rangeEndTimeQualifier: editRangeEndTimeQual,
        rangeEndHour: parseOptInt(editRangeEndHour),
        rangeEndMinute: parseOptInt(editRangeEndMinute),
        rangeEndSecond: parseOptInt(editRangeEndSecond),
        personLinks: editPersonLinks.map(l => ({
          personId: l.personId,
          personText: l.personText,
          personSex: l.personSex,
          linkType: l.linkType,
          faceX: l.faceX,
          faceY: l.faceY,
          faceWidth: l.faceWidth,
          faceHeight: l.faceHeight,
        })),
      });
      setLiveUpdatedItem(updated);
      syncSingleEditFields(updated);
      setIsEditingItem(false);
      await onMediaUpdated();
    } catch (err: unknown) {
      if (axios.isAxiosError<{ message?: string }>(err) && err.response?.data.message) {
        setErrorMessage(err.response.data.message);
      } else {
        setErrorMessage('Nie udało się zaktualizować danych pliku.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUploadVersionSubmit = async () => {
    if (!versionFile) return;
    setIsSubmitting(true);
    setVersionUploadProgress({
      loadedBytes: 0,
      totalBytes: versionFile.size,
      percent: 0,
    });
    try {
      const updated = await mediaApi.uploadMediaVersion({
        mediaId: activeItem.id,
        file: versionFile,
        versionType: versionTypeInput,
        versionLabel: versionLabelInput.trim() || undefined,
        setAsMain: versionTypeInput !== 'REVERSE' && versionSetAsMain,
        onUploadProgress: (loaded, total) => {
          const safeTotal = total > 0 ? total : 1;
          setVersionUploadProgress({
            loadedBytes: loaded,
            totalBytes: total,
            percent: Math.min(100, Math.round((loaded / safeTotal) * 100)),
          });
        },
      });
      setLiveUpdatedItem(updated);
      setShowVersionUpload(false);
      setVersionFile(null);
      setVersionLabelInput('');
      setSelectedVersionId(null);
      await onMediaUpdated();
    } catch {
      setErrorMessage('Nie udało się wgrać nowej wersji pliku.');
    } finally {
      setIsSubmitting(false);
      setVersionUploadProgress(null);
    }
  };

  const handleSetVersionAsMain = async (versionId: number) => {
    try {
      const updated = await mediaApi.setMainMediaVersion(activeItem.id, versionId);
      setLiveUpdatedItem(updated);
      setSelectedVersionId(null);
      await onMediaUpdated();
    } catch {
      setErrorMessage('Nie udało się ustawić wybranej wersji jako głównej.');
    }
  };

  const handleSavePrimaryOrAvatarCrop = async (cx?: number, cy?: number, cz?: number) => {
    try {
      const updated = await mediaApi.updateMedia(activeItem.id, {
        setAsAvatarForPersonId: personId ?? null,
        avatarCropX: personId !== undefined ? (cx ?? 50) : null,
        avatarCropY: personId !== undefined ? (cy ?? 50) : null,
        avatarCropZoom: personId !== undefined ? (cz ?? 1.0) : null,
        setAsPrimaryForGraveId: graveId ?? null,
      });
      setLiveUpdatedItem(updated);
      setShowCropper(false);
      await onMediaUpdated();
    } catch {
      setErrorMessage('Nie udało się ustawić zdjęcia/filmu jako głównego.');
    }
  };

  const activeVersions = activeItem.versions ?? [];

  const versionOptions = getVersionTypeOptions(activeItem.mediaType);
  const startWeekday = getPolishWeekdayLabel(editYear, editMonth, editDay);
  const endWeekday = getPolishWeekdayLabel(editRangeEndYear, editRangeEndMonth, editRangeEndDay);

  const roleBadgeForType = (role: 'DEPICTED' | 'RELATED' | 'AUTHOR'): string => {
    if (role === 'DEPICTED') return personLabels.depictedBadge;
    if (role === 'RELATED') return personLabels.relatedBadge;
    return personLabels.authorBadge;
  };

  const handleOpenFaceTagEditor = () => {
    faceTagZoomPan.reset();
    faceTagPanStartRef.current = null;
    faceTagPinchRef.current = null;
    setIsFaceTagPinching(false);
    setIsFaceTagPanning(false);
    setFaceTagManualPersonDraft(null);
    setFaceTags((activeItem.depictedPersons ?? [])
      .map(person => ({
        key: `saved-${String(person.linkId ?? Math.random())}`,
        x: person.faceX ?? 0,
        y: person.faceY ?? 0,
        width: person.faceWidth ?? 0,
        height: person.faceHeight ?? 0,
        hasRectangle: person.faceX != null && person.faceY != null &&
          person.faceWidth != null && person.faceHeight != null,
        personId: person.personId,
        personName: person.displayName || null,
        personText: person.personText ?? null,
        personSex: person.sex,
      })));
    setFaceTagError(null);
    setFaceTagNotice(null);
    setFaceTagDrawTargetKey(null);
    setIsEditingFaceTags(true);
  };

  const handleOpenPersonDetails = async (personId: number) => {
    const requestId = selectedPersonRequestRef.current + 1;
    selectedPersonRequestRef.current = requestId;
    setSelectedPersonId(personId);
    setSelectedPersonDetails(null);
    setSelectedPersonError(null);
    setIsLoadingSelectedPerson(true);
    try {
      const details = await biographyApi.getBiography(personId);
      if (selectedPersonRequestRef.current === requestId) {
        setSelectedPersonDetails(details);
      }
    } catch {
      if (selectedPersonRequestRef.current === requestId) {
        setSelectedPersonError('Nie udało się wczytać danych tej osoby.');
      }
    } finally {
      if (selectedPersonRequestRef.current === requestId) {
        setIsLoadingSelectedPerson(false);
      }
    }
  };

  const closePersonDetails = () => {
    selectedPersonRequestRef.current += 1;
    setSelectedPersonId(null);
    setSelectedPersonDetails(null);
    setIsLoadingSelectedPerson(false);
    setSelectedPersonError(null);
  };

  const handleApplyFaceTags = async () => {
    setFaceTagError(null);
    setFaceTagNotice(null);
    setFaceTagSaving(true);
    try {
      const updated = await mediaApi.updateMediaFaceTags(
        activeItem.id,
        faceTags.map(tag => ({
          personId: tag.personId,
          personText: tag.personText,
          personSex: tag.personSex,
          linkType: 'DEPICTED',
          faceX: tag.hasRectangle ? tag.x : null,
          faceY: tag.hasRectangle ? tag.y : null,
          faceWidth: tag.hasRectangle ? tag.width : null,
          faceHeight: tag.hasRectangle ? tag.height : null,
        }))
      );
      setLiveUpdatedItem(updated);
      await onMediaUpdated();
      setIsEditingFaceTags(false);
    } catch (error: unknown) {
      if (axios.isAxiosError<{ message?: string }>(error) && error.response?.data.message) {
        setFaceTagError(error.response.data.message);
      } else {
        setFaceTagError('Nie udało się zapisać oznaczeń twarzy. Spróbuj ponownie.');
      }
    } finally {
      setFaceTagSaving(false);
    }
  };

  const normalizeFaceRect = (rect: { x: number; y: number; width: number; height: number }) => {
    const x = Math.max(0, Math.min(1, rect.x));
    const y = Math.max(0, Math.min(1, rect.y));
    const width = Math.max(0, Math.min(1 - x, rect.width));
    const height = Math.max(0, Math.min(1 - y, rect.height));
    return { x, y, width, height };
  };

  const handleDetectFaces = async () => {
    setFaceTagError(null);
    setFaceTagNotice('Wykrywanie twarzy…');
    try {
      const detected = await mediaApi.detectMediaFaces(activeItem.id, activeSelectedVersion?.id);
      const next = detected.map((face, index) => {
        const paddingX = face.width * 0.25;
        const paddingTop = face.height * 0.4;
        const paddingBottom = face.height * 0.18;
        const left = Math.max(0, face.x - paddingX);
        const top = Math.max(0, face.y - paddingTop);
        const right = Math.min(1, face.x + face.width + paddingX);
        const bottom = Math.min(1, face.y + face.height + paddingBottom);
        return {
          key: `detected-${String(Date.now())}-${String(index)}`,
          ...normalizeFaceRect({
            x: left,
            y: top,
            width: right - left,
            height: bottom - top,
          }),
          hasRectangle: true,
          personId: null,
          personName: null,
        };
      });
      setFaceTagNotice(`Wykryto ${String(next.length)} twarzy. Sprawdź prostokąty i popraw je w razie potrzeby.`);
      setFaceTags(current => [...current.filter(tag => !tag.hasRectangle), ...next]);
    } catch {
      setFaceTagNotice(null);
      setFaceTagError('Nie udało się wykryć twarzy. Możesz zaznaczyć je ręcznie.');
    }
  };

  const facePointFromCoordinates = (clientX: number, clientY: number) => {
    const bounds = faceTagStageRef.current?.getBoundingClientRect();
    if (!bounds || bounds.width <= 0 || bounds.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(1, (clientX - bounds.left) / bounds.width)),
      y: Math.max(0, Math.min(1, (clientY - bounds.top) / bounds.height)),
    };
  };

  const facePointFromPointer = (event: ReactPointerEvent<HTMLElement>) =>
    facePointFromCoordinates(event.clientX, event.clientY);

  const updateFaceTagDrafts = (update: (current: FaceTagDraft[]) => FaceTagDraft[]) => {
    setFaceTags(update);
    setFaceTagNotice(null);
    setFaceTagError(null);
  };

  const updateFaceTagRect = (key: string, rect: FaceTagDraft) => {
    updateFaceTagDrafts(current => current.map(tag =>
      tag.key === key
        ? { ...tag, x: rect.x, y: rect.y, width: rect.width, height: rect.height, hasRectangle: true }
        : tag
    ));
  };

  const handleFaceRectPointerDown = (
    event: ReactPointerEvent<HTMLElement>,
    tag: FaceTagDraft,
    mode: 'move' | 'resize'
  ) => {
    event.stopPropagation();
    faceTagSuppressClickRef.current = false;
    const point = facePointFromPointer(event);
    if (!point) return;
    const bounds = faceTagStageRef.current?.getBoundingClientRect();
    if (!bounds || bounds.width <= 0 || bounds.height <= 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    faceTagRectDragRef.current = {
      key: tag.key,
      mode,
      startClientX: event.clientX,
      startClientY: event.clientY,
      stageWidth: bounds.width,
      stageHeight: bounds.height,
      rect: tag,
      moved: false,
    };
  };

  const handleFacePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return;
    if (!isDrawingFaceTag) {
      if (faceTagZoomPan.view.zoom > 1 && faceTagViewportRef.current) {
        event.currentTarget.setPointerCapture(event.pointerId);
        faceTagPanStartRef.current = {
          x: event.clientX,
          y: event.clientY,
          pan: { ...faceTagZoomPan.view.pan },
        };
        setIsFaceTagPanning(true);
      }
      return;
    }
    const point = facePointFromPointer(event);
    if (!point) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    faceTagDragStartRef.current = point;
    setDraftFaceTag({ x: point.x, y: point.y, width: 0, height: 0 });
  };

  const handleFacePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rectDrag = faceTagRectDragRef.current;
    if (rectDrag) {
      if (
        Math.abs(event.clientX - rectDrag.startClientX) > 2 ||
        Math.abs(event.clientY - rectDrag.startClientY) > 2
      ) {
        rectDrag.moved = true;
      }
      const deltaX = (event.clientX - rectDrag.startClientX) / rectDrag.stageWidth;
      const deltaY = (event.clientY - rectDrag.startClientY) / rectDrag.stageHeight;
      const nextRect = rectDrag.mode === 'move'
        ? {
          ...rectDrag.rect,
          x: Math.max(0, Math.min(1 - rectDrag.rect.width, rectDrag.rect.x + deltaX)),
          y: Math.max(0, Math.min(1 - rectDrag.rect.height, rectDrag.rect.y + deltaY)),
        }
        : {
          ...rectDrag.rect,
          width: Math.max(0.015, Math.min(1 - rectDrag.rect.x, rectDrag.rect.width + deltaX)),
          height: Math.max(0.015, Math.min(1 - rectDrag.rect.y, rectDrag.rect.height + deltaY)),
        };
      updateFaceTagRect(rectDrag.key, nextRect);
      return;
    }
    const panStart = faceTagPanStartRef.current;
    if (panStart) {
      faceTagZoomPan.panTo({
        x: panStart.pan.x + event.clientX - panStart.x,
        y: panStart.pan.y + event.clientY - panStart.y,
      });
      return;
    }
    const point = facePointFromPointer(event);
    const start = faceTagDragStartRef.current;
    if (!start || !point) return;
    setDraftFaceTag({
      x: Math.min(start.x, point.x),
      y: Math.min(start.y, point.y),
      width: Math.abs(point.x - start.x),
      height: Math.abs(point.y - start.y),
    });
  };

  const handleFacePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rectDrag = faceTagRectDragRef.current;
    if (rectDrag) {
      faceTagSuppressClickRef.current = rectDrag.moved;
      faceTagRectDragRef.current = null;
      return;
    }
    if (faceTagPanStartRef.current) {
      faceTagPanStartRef.current = null;
      setIsFaceTagPanning(false);
      return;
    }
    const start = faceTagDragStartRef.current;
    const point = facePointFromPointer(event);
    faceTagDragStartRef.current = null;
    setDraftFaceTag(null);
    if (!start || !point) return;
    const rect = normalizeFaceRect({
      x: Math.min(start.x, point.x),
      y: Math.min(start.y, point.y),
      width: Math.abs(point.x - start.x),
      height: Math.abs(point.y - start.y),
    });
    if (rect.width < 0.015 || rect.height < 0.015) return;
    setIsDrawingFaceTag(false);
    if (faceTagDrawTargetKey) {
      updateFaceTagDrafts(current => current.map(tag =>
        tag.key === faceTagDrawTargetKey ? { ...tag, ...rect, hasRectangle: true } : tag
      ));
      setFaceTagDrawTargetKey(null);
      return;
    }
    updateFaceTagDrafts(current => [...current, {
      key: `manual-${String(Date.now())}`,
      ...rect,
      hasRectangle: true,
      personId: null,
      personName: null,
    }]);
  };

  const handleFaceTagTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (event.touches.length >= 2) {
      const first = event.touches[0];
      const second = event.touches[1];
      const midpoint = {
        x: (first.clientX + second.clientX) / 2,
        y: (first.clientY + second.clientY) / 2,
      };
      faceTagPinchRef.current = {
        distance: Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY) || 1,
        zoom: faceTagZoomPan.view.zoom,
        pan: { ...faceTagZoomPan.view.pan },
        midX: midpoint.x,
        midY: midpoint.y,
      };
      faceTagDragStartRef.current = null;
      faceTagPanStartRef.current = null;
      faceTagRectDragRef.current = null;
      setIsFaceTagPanning(false);
      setIsFaceTagPinching(true);
      setDraftFaceTag(null);
      return;
    }
    if (event.touches.length !== 1) return;
    const touch = event.touches[0];
    if (
      event.target instanceof HTMLElement &&
      event.target.closest('button') &&
      !event.target.closest('[data-face-tag-key]')
    ) return;
    if (isDrawingFaceTag) {
      const point = facePointFromCoordinates(touch.clientX, touch.clientY);
      if (!point) return;
      faceTagDragStartRef.current = point;
      setDraftFaceTag({ x: point.x, y: point.y, width: 0, height: 0 });
    } else if (event.target instanceof HTMLElement) {
      const rectElement = event.target.closest<HTMLElement>('[data-face-tag-key]');
      const tag = faceTags.find(item => item.key === rectElement?.dataset.faceTagKey);
      if (tag) {
        const mode = event.target.closest('[data-face-tag-resize]') ? 'resize' : 'move';
        const point = facePointFromCoordinates(touch.clientX, touch.clientY);
        const bounds = faceTagStageRef.current?.getBoundingClientRect();
        if (point && bounds && bounds.width > 0 && bounds.height > 0) {
          faceTagRectDragRef.current = {
            key: tag.key,
            mode,
            startClientX: touch.clientX,
            startClientY: touch.clientY,
            stageWidth: bounds.width,
            stageHeight: bounds.height,
            rect: tag,
            moved: false,
          };
        }
      }
    }
    if (
      !isDrawingFaceTag &&
      !faceTagRectDragRef.current &&
      faceTagZoomPan.view.zoom > 1 &&
      faceTagViewportRef.current
    ) {
      faceTagPanStartRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        pan: { ...faceTagZoomPan.view.pan },
      };
      setIsFaceTagPanning(true);
    }
  };

  const handleFaceTagTouchMove = (event: ReactTouchEvent<HTMLDivElement>) => {
    const pinch = faceTagPinchRef.current;
    const viewport = faceTagViewportRef.current;
    if (event.touches.length >= 2 && pinch && viewport) {
      const first = event.touches[0];
      const second = event.touches[1];
      const distance = Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY);
      const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, pinch.zoom * distance / pinch.distance));
      const midX = (first.clientX + second.clientX) / 2;
      const midY = (first.clientY + second.clientY) / 2;
      const bounds = viewport.getBoundingClientRect();
      const ratio = nextZoom / pinch.zoom;
      faceTagZoomPan.zoomAt(nextZoom, midX, midY);
      faceTagZoomPan.panTo({
        x: midX - (bounds.left + bounds.width / 2) -
          ratio * (pinch.midX - (bounds.left + bounds.width / 2) - pinch.pan.x),
        y: midY - (bounds.top + bounds.height / 2) -
          ratio * (pinch.midY - (bounds.top + bounds.height / 2) - pinch.pan.y),
      });
      return;
    }

    if (event.touches.length !== 1) return;
    const touch = event.touches[0];
    const rectDrag = faceTagRectDragRef.current;
    const point = facePointFromCoordinates(touch.clientX, touch.clientY);
    if (rectDrag) {
      if (
        Math.abs(touch.clientX - rectDrag.startClientX) > 2 ||
        Math.abs(touch.clientY - rectDrag.startClientY) > 2
      ) {
        rectDrag.moved = true;
      }
      const deltaX = (touch.clientX - rectDrag.startClientX) / rectDrag.stageWidth;
      const deltaY = (touch.clientY - rectDrag.startClientY) / rectDrag.stageHeight;
      const nextRect = rectDrag.mode === 'move'
        ? {
          ...rectDrag.rect,
          x: Math.max(0, Math.min(1 - rectDrag.rect.width, rectDrag.rect.x + deltaX)),
          y: Math.max(0, Math.min(1 - rectDrag.rect.height, rectDrag.rect.y + deltaY)),
        }
        : {
          ...rectDrag.rect,
          width: Math.max(Math.min(0.015, 1 - rectDrag.rect.x), Math.min(1 - rectDrag.rect.x, rectDrag.rect.width + deltaX)),
          height: Math.max(Math.min(0.015, 1 - rectDrag.rect.y), Math.min(1 - rectDrag.rect.y, rectDrag.rect.height + deltaY)),
        };
      updateFaceTagRect(rectDrag.key, nextRect);
      return;
    }
    const start = faceTagDragStartRef.current;
    if (start && point) {
      setDraftFaceTag({
        x: Math.min(start.x, point.x),
        y: Math.min(start.y, point.y),
        width: Math.abs(point.x - start.x),
        height: Math.abs(point.y - start.y),
      });
    } else if (faceTagPanStartRef.current) {
      const panStart = faceTagPanStartRef.current;
      faceTagZoomPan.panTo({
        x: panStart.pan.x + touch.clientX - panStart.x,
        y: panStart.pan.y + touch.clientY - panStart.y,
      });
    }
  };

  const handleFaceTagTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (event.touches.length >= 2) return;
    if (faceTagPinchRef.current) {
      faceTagPinchRef.current = null;
      faceTagPanStartRef.current = null;
      setIsFaceTagPinching(false);
      setIsFaceTagPanning(false);
      return;
    }
    const rectDrag = faceTagRectDragRef.current;
    if (rectDrag) {
      faceTagSuppressClickRef.current = rectDrag.moved;
      faceTagRectDragRef.current = null;
      return;
    }
    faceTagPanStartRef.current = null;
    setIsFaceTagPanning(false);
    const start = faceTagDragStartRef.current;
    if (!start || event.changedTouches.length === 0) return;
    const touch = event.changedTouches[0];
    const point = facePointFromCoordinates(touch.clientX, touch.clientY);
    faceTagDragStartRef.current = null;
    setDraftFaceTag(null);
    if (!point) return;
    const rect = normalizeFaceRect({
      x: Math.min(start.x, point.x),
      y: Math.min(start.y, point.y),
      width: Math.abs(point.x - start.x),
      height: Math.abs(point.y - start.y),
    });
    if (rect.width < 0.015 || rect.height < 0.015) return;
    setIsDrawingFaceTag(false);
    if (faceTagDrawTargetKey) {
      updateFaceTagDrafts(current => current.map(tag =>
        tag.key === faceTagDrawTargetKey ? { ...tag, ...rect, hasRectangle: true } : tag
      ));
      setFaceTagDrawTargetKey(null);
      return;
    }
    updateFaceTagDrafts(current => [...current, {
      key: `manual-${String(Date.now())}`,
      ...rect,
      hasRectangle: true,
      personId: null,
      personName: null,
    }]);
  };

  const prevItem =
    items.length > 1 ? items[(activeIndex - 1 + items.length) % items.length] : null;
  const nextItem =
    items.length > 1 ? items[(activeIndex + 1) % items.length] : null;

  const renderSlideMediaContent = (slideItem: MediaItemDto, isCenterActive: boolean) => {
    const maxMediaWidth = showDetailsDrawer && viewportSize.width > 767 ? '100%' : '94vw';
    const maxMediaHeight =
      showDetailsDrawer && viewportSize.width <= 767 ? '52vh' : '92vh';
    const url =
      isCenterActive && activeSelectedVersion
        ? mediaApi.getVersionFileUrl(slideItem.id, activeSelectedVersion.id)
        : mediaApi.getFileUrl(slideItem.id);

    if (
      slideItem.mediaType === 'VIDEO' &&
      !(isCenterActive && activeSelectedVersion?.reverseSide)
    ) {
      return (
        <video
          src={isCenterActive ? url : `${url}#t=0.5`}
          controls={isCenterActive}
          muted={!isCenterActive}
          preload="metadata"
          style={{ maxWidth: maxMediaWidth, maxHeight: maxMediaHeight, objectFit: 'contain' }}
        />
      );
    }
    if (slideItem.mediaType === 'AUDIO') {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '1.25rem',
            padding: '2rem',
            background: 'rgba(15, 23, 42, 0.85)',
            borderRadius: '16px',
            maxWidth: '90vw',
            width: '460px',
          }}
        >
          <span style={{ fontSize: '4.5rem', color: '#818cf8' }}>🎵</span>
          <div
            style={{
              fontSize: '1.2rem',
              fontWeight: 700,
              color: '#ffffff',
              textAlign: 'center',
            }}
          >
            {slideItem.title ?? slideItem.fileName}
          </div>
          {isCenterActive && (
            <audio src={url} controls style={{ width: '100%', borderRadius: '30px' }} />
          )}
        </div>
      );
    }
    return (
      <div style={{ position: 'relative', display: 'inline-block', maxWidth: maxMediaWidth }}>
        <img
          ref={isCenterActive ? viewerImageRef : undefined}
          src={url}
          alt={slideItem.title ?? ''}
          draggable={false}
          onLoad={event => {
            if (isCenterActive) {
              const image = event.currentTarget;
              setLightboxImageSize({
                src: image.currentSrc || image.src,
                width: image.clientWidth,
                height: image.clientHeight,
              });
            }
          }}
          style={{
            display: 'block',
            maxWidth: maxMediaWidth,
            maxHeight: maxMediaHeight,
            objectFit: 'contain',
          }}
        />
      </div>
    );
  };

  const activeFacesWithRegions = (activeItem.depictedPersons ?? []).filter(
    face => face.faceX != null && face.faceY != null && face.faceWidth != null && face.faceHeight != null
  );
  const canShowFaceLabels =
    isImageActive &&
    showFaceTagOverlay &&
    carouselAnimTarget === 0 &&
    lightboxImageSize?.src === faceTagImageUrl &&
    viewerStageSize.width > 0;

  return (
    <div
      className={styles.fullscreenOverlay}
      data-testid="media-lightbox-modal"
    >
      <div className={styles.viewerLayout}>
        <div className={styles.viewerMain}>
      <div
        className={styles.fullscreenTopBar}
        onClick={e => {
          e.stopPropagation();
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>
            {activeItem.title ?? 'Podgląd multimediów'} ({String(activeIndex + 1)} /{' '}
            {String(items.length)})
          </span>

          {activeVersions.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
              {activeVersions.map(ver => {
                const isVerActive =
                  selectedVersionId !== null ? selectedVersionId === ver.id : ver.main;
                return (
                  <button
                    key={ver.id}
                    type="button"
                    onClick={() => {
                      setSelectedVersionId(ver.id);
                      setView(1, { x: 0, y: 0 });
                    }}
                    style={{
                      padding: '0.22rem 0.6rem',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      borderRadius: '999px',
                      border: isVerActive
                        ? '1px solid #60a5fa'
                        : '1px solid rgba(255,255,255,0.3)',
                      backgroundColor: isVerActive ? '#2563eb' : 'rgba(255,255,255,0.12)',
                      color: '#ffffff',
                      cursor: 'pointer',
                    }}
                  >
                    {ver.reverseSide ? '🔄 ' : ver.main ? '⭐ ' : ''}
                    {ver.versionLabel}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className={styles.topBarButtons}>
          {activeItem.mediaType === 'IMAGE' && (
            <>
              <button
                type="button"
                onClick={() => {
                  zoomAt(viewRef.current.zoom / 1.5);
                }}
                className={styles.btnSecondary}
              >
                −
              </button>
              <button
                type="button"
                onClick={() => {
                  zoomAt(1);
                }}
                className={styles.btnSecondary}
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => {
                  zoomAt(viewRef.current.zoom * 1.5);
                }}
                className={styles.btnSecondary}
              >
                +
              </button>
            </>
          )}
          {activeItem.mediaType === 'IMAGE' && activeItem.depictedPersons?.some(face => face.faceWidth != null) && (
            <button
              type="button"
              onClick={() => setShowFaceTagOverlay(value => !value)}
              className={styles.btnSecondary}
            >
              {showFaceTagOverlay ? 'Ukryj zaznaczone twarze' : 'Pokaż zaznaczone twarze'}
            </button>
          )}
          <button
            type="button"
            data-testid="toggle-media-details-drawer"
            aria-expanded={showDetailsDrawer}
            onClick={() => setShowDetailsDrawer(prev => !prev)}
            className={`${styles.btnSecondary} ${styles.detailsToggleButton}`}
          >
            {showDetailsDrawer ? 'Ukryj szczegóły' : `ℹ️ ${isAdmin ? 'Szczegóły i opcje' : 'Szczegóły'}`}
          </button>
          <button type="button" onClick={onClose} className={styles.btnSecondary}>
            ✕ Zamknij
          </button>
        </div>
      </div>

      <div className={styles.viewerContent}>
        <div
        ref={stageRef}
        className={styles.viewerStage}
        data-testid="media-viewer-stage"
        style={{ touchAction: 'none', userSelect: 'none' }}
        onClick={e => {
          e.stopPropagation();
        }}
        onDoubleClick={e => {
          if (!isImageActive || Date.now() - lastTouchAtRef.current < 700) return;
          if ((e.target as HTMLElement).closest('button, [role="button"]')) return;
          zoomAt(viewRef.current.zoom > 1 ? 1 : DOUBLE_TAP_ZOOM, e.clientX, e.clientY);
        }}
        onMouseDown={e => {
          if (e.button !== 0 || viewRef.current.zoom <= 1) return;
          if ((e.target as HTMLElement).closest('button, [role="button"]')) return;
          e.preventDefault();
          setDragStart({
            x: e.clientX - viewRef.current.pan.x,
            y: e.clientY - viewRef.current.pan.y,
          });
        }}
        onMouseMove={e => {
          if (!dragStart || viewRef.current.zoom <= 1) return;
          setPan(clampPan({
            x: e.clientX - dragStart.x,
            y: e.clientY - dragStart.y,
          }, viewRef.current.zoom));
        }}
        onMouseUp={() => {
          setDragStart(null);
        }}
        onMouseLeave={() => setDragStart(null)}
        onTouchStart={e => {
          if (e.touches.length === 2 && isImageActive) {
            const t1 = e.touches[0];
            const t2 = e.touches[1];
            pinchRef.current = {
              dist: Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY) || 1,
              zoom: viewRef.current.zoom,
              pan: viewRef.current.pan,
              midX: (t1.clientX + t2.clientX) / 2,
              midY: (t1.clientY + t2.clientY) / 2,
            };
            tapStartRef.current = null;
            setIsPinching(true);
            setDragStart(null);
            setSwipeTouchStart(null);
            setSwipeOffsetX(0);
          } else if (e.touches.length === 1) {
            if ((e.target as HTMLElement).closest('button, [role="button"]')) {
              tapStartRef.current = null;
              setDragStart(null);
              setSwipeTouchStart(null);
              return;
            }
            const t = e.touches[0];
            tapStartRef.current = { x: t.clientX, y: t.clientY };
            if (zoom > 1) {
              setDragStart({
                x: t.clientX - viewRef.current.pan.x,
                y: t.clientY - viewRef.current.pan.y,
              });
              setSwipeTouchStart(null);
            } else {
              setSwipeTouchStart({ x: t.clientX, y: t.clientY });
            }
          }
        }}
        onTouchMove={e => {
          const gesture = pinchRef.current;
          if (e.touches.length === 2 && gesture) {
            const stage = stageRef.current;
            if (!stage) return;
            const t1 = e.touches[0];
            const t2 = e.touches[1];
            const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
            const midX = (t1.clientX + t2.clientX) / 2;
            const midY = (t1.clientY + t2.clientY) / 2;
            const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, gesture.zoom * dist / gesture.dist));
            if (next <= MIN_ZOOM) {
              setView(MIN_ZOOM, { x: 0, y: 0 });
              return;
            }
            const rect = stage.getBoundingClientRect();
            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;
            const ratio = next / gesture.zoom;
            setView(next, clampPan({
              x: midX - cx - ratio * (gesture.midX - cx - gesture.pan.x),
              y: midY - cy - ratio * (gesture.midY - cy - gesture.pan.y),
            }, next));
          } else if (e.touches.length === 1 && dragStart && viewRef.current.zoom > 1) {
            setPan(clampPan({
              x: e.touches[0].clientX - dragStart.x,
              y: e.touches[0].clientY - dragStart.y,
            }, viewRef.current.zoom));
          } else if (e.touches.length === 1 && swipeTouchStart && viewRef.current.zoom === 1) {
            const dx = e.touches[0].clientX - swipeTouchStart.x;
            const dy = e.touches[0].clientY - swipeTouchStart.y;
            if (Math.abs(dx) > Math.abs(dy)) {
              setSwipeOffsetX(dx);
            }
          }
        }}
        onTouchEnd={e => {
          lastTouchAtRef.current = Date.now();
          const wasPinching = pinchRef.current !== null;
          if (e.touches.length === 0) {
            const t = e.changedTouches[0];
            const tapStart = tapStartRef.current;
            const isTap = !wasPinching && tapStart !== null &&
              Math.hypot(t.clientX - tapStart.x, t.clientY - tapStart.y) < 10;
            if (swipeTouchStart && viewRef.current.zoom === 1 && items.length > 1 && !wasPinching) {
              const dx = t.clientX - swipeTouchStart.x;
              const dy = t.clientY - swipeTouchStart.y;
              if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
                triggerSlideNavigation(dx < 0 ? 1 : -1);
              }
            }
            if (
              isTap &&
              isImageActive &&
              !(e.target as HTMLElement).closest('button, [role="button"]')
            ) {
              const now = Date.now();
              const last = lastTapRef.current;
              if (last && now - last.time < 300 && Math.hypot(t.clientX - last.x, t.clientY - last.y) < 30) {
                lastTapRef.current = null;
                zoomAt(viewRef.current.zoom > 1 ? 1 : DOUBLE_TAP_ZOOM, t.clientX, t.clientY);
              } else {
                lastTapRef.current = { x: t.clientX, y: t.clientY, time: now };
              }
            }
            pinchRef.current = null;
            tapStartRef.current = null;
            setIsPinching(false);
            setSwipeOffsetX(0);
            setSwipeTouchStart(null);
            setDragStart(null);
          } else if (e.touches.length === 1 && wasPinching) {
            const t = e.touches[0];
            pinchRef.current = null;
            tapStartRef.current = null;
            setIsPinching(false);
            if (viewRef.current.zoom > 1) {
              setDragStart({
                x: t.clientX - viewRef.current.pan.x,
                y: t.clientY - viewRef.current.pan.y,
              });
            }
          }
        }}
      >
        {items.length > 1 && (
          <button
            type="button"
            aria-label="Poprzednie zdjęcie lub film"
            onClick={() => {
              triggerSlideNavigation(-1);
            }}
            className={`${styles.navArrowBtn} ${styles.navArrowLeft}`}
          >
            ‹
          </button>
        )}

        <div
          style={{
            position: 'relative',
            width: '100%',
            height: '100%',
            transform:
              carouselAnimTarget === 1
                ? 'translate3d(-100%, 0, 0)'
                : carouselAnimTarget === -1
                  ? 'translate3d(100%, 0, 0)'
                  : `translate3d(${String(swipeOffsetX)}px, 0, 0)`,
            transition:
              carouselAnimTarget !== 0
                ? 'transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)'
                : 'none',
          }}
        >
          {prevItem && zoom === 1 && (
            <div style={{ position: 'absolute', inset: 0, transform: 'translateX(-100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
              {renderSlideMediaContent(prevItem, false)}
            </div>
          )}
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
            <div
              ref={zoomTargetRef}
              style={{
                transform: `translate3d(${String(pan.x)}px, ${String(pan.y)}px, 0) scale(${String(zoom)})`,
                transformOrigin: 'center center',
                transition: dragStart !== null || isPinching ? 'none' : 'transform 0.12s ease-out',
                cursor: zoom > 1 ? (dragStart !== null ? 'grabbing' : 'grab') : 'default',
              }}
            >
              {renderSlideMediaContent(activeItem, true)}
            </div>
          </div>
          {nextItem && zoom === 1 && (
            <div style={{ position: 'absolute', inset: 0, transform: 'translateX(100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
              {renderSlideMediaContent(nextItem, false)}
            </div>
          )}
        </div>
        {canShowFaceLabels && lightboxImageSize && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              overflow: 'hidden',
              pointerEvents: 'none',
              zIndex: 2,
            }}
          >
            {activeFacesWithRegions.map((face, index) => {
              const stageWidth = viewerStageSize.width;
              const stageHeight = viewerStageSize.height;
              const renderedWidth = lightboxImageSize.width * zoom;
              const renderedHeight = lightboxImageSize.height * zoom;
              const left =
                stageWidth / 2 + pan.x - renderedWidth / 2 +
                (face.faceX ?? 0) * renderedWidth;
              const top =
                stageHeight / 2 + pan.y - renderedHeight / 2 +
                (face.faceY ?? 0) * renderedHeight;
              const personId = face.personId;
              return (
                <div
                  key={`face-region-${face.linkId ?? index}`}
                  role={personId !== null ? 'button' : undefined}
                  tabIndex={personId !== null ? 0 : undefined}
                  aria-label={personId !== null ? `Otwórz dane osoby: ${face.displayName}` : undefined}
                  onClick={event => {
                    event.stopPropagation();
                    if (personId !== null) void handleOpenPersonDetails(personId);
                  }}
                  onKeyDown={event => {
                    if ((event.key === 'Enter' || event.key === ' ') && personId !== null) {
                      event.preventDefault();
                      void handleOpenPersonDetails(personId);
                    }
                  }}
                  style={{
                    position: 'absolute',
                    left: `${String(left)}px`,
                    top: `${String(top)}px`,
                    width: `${String((face.faceWidth ?? 0) * renderedWidth)}px`,
                    height: `${String((face.faceHeight ?? 0) * renderedHeight)}px`,
                    boxSizing: 'border-box',
                    border: '1px dashed #d1d5db',
                    pointerEvents: personId !== null ? 'auto' : 'none',
                    cursor: personId !== null ? 'pointer' : 'default',
                    transition: dragStart !== null || isPinching
                      ? 'none'
                      : 'left 120ms ease-out, top 120ms ease-out, width 120ms ease-out, height 120ms ease-out',
                  }}
                />
              );
            })}
            {activeFacesWithRegions.map((face, index) => {
              const stageWidth = viewerStageSize.width;
              const stageHeight = viewerStageSize.height;
              const renderedWidth = lightboxImageSize.width * zoom;
              const renderedHeight = lightboxImageSize.height * zoom;
              const faceLeft =
                stageWidth / 2 + pan.x - renderedWidth / 2 +
                (face.faceX ?? 0) * renderedWidth;
              const faceTop =
                stageHeight / 2 + pan.y - renderedHeight / 2 +
                (face.faceY ?? 0) * renderedHeight;
              const faceBottom = faceTop + (face.faceHeight ?? 0) * renderedHeight;
              const labelAbove = faceTop >= 20;
              const label = face.displayName || `Twarz ${String(index + 1)}`;
              const personId = face.personId;
              const labelStyle: React.CSSProperties = {
                position: 'absolute',
                left: `${String(faceLeft)}px`,
                top: `${String(labelAbove ? faceTop : faceBottom)}px`,
                transform: labelAbove ? 'translateY(-100%)' : 'none',
                color: '#111827',
                background: '#d1d5db',
                borderRadius: '2px',
                fontSize: '12px',
                lineHeight: '16px',
                fontWeight: 700,
                whiteSpace: 'nowrap',
                padding: '1px 5px',
                pointerEvents: personId === null ? 'none' : 'auto',
                transition: dragStart !== null || isPinching
                  ? 'none'
                  : 'left 120ms ease-out, top 120ms ease-out',
              };
              return (
                personId !== null ? (
                  <button
                    key={face.linkId ?? index}
                    type="button"
                    aria-label={`Pokaż dane osoby: ${label}`}
                    onClick={event => {
                      event.stopPropagation();
                      void handleOpenPersonDetails(personId);
                    }}
                    style={{
                      ...labelStyle,
                      border: 'none',
                      cursor: 'pointer',
                      textAlign: 'left',
                      fontFamily: 'inherit',
                    }}
                  >
                    {label}
                  </button>
                ) : (
                  <span key={face.linkId ?? index} style={labelStyle}>{label}</span>
                )
              );
            })}
          </div>
        )}

        {items.length > 1 && (
          <button
            type="button"
            aria-label="Następne zdjęcie lub film"
            onClick={() => {
              triggerSlideNavigation(1);
            }}
            className={`${styles.navArrowBtn} ${styles.navArrowRight}`}
          >
            ›
          </button>
        )}
      </div>
      </div>
      </div>

      {showDetailsDrawer && (
        <div
          className={styles.detailsDrawer}
          onClick={e => {
            e.stopPropagation();
          }}
        >
          <div className={styles.detailsDrawerHeader}>
            <strong>Szczegóły zdjęcia</strong>
            <button
              type="button"
              className={styles.btnSecondary}
              aria-label="Zamknij szczegóły zdjęcia"
              onClick={() => setShowDetailsDrawer(false)}
            >
              ✕
            </button>
          </div>
          {errorMessage && (
            <div role="alert" style={{ color: '#dc2626', fontSize: '0.85rem', fontWeight: 600 }}>
              {errorMessage}
            </div>
          )}

          {isEditingItem ? createPortal((
            <div
              className={styles.modalBackdrop}
              style={{ zIndex: 1400 }}
            >
              <div className={styles.modalDialog} onClick={event => event.stopPropagation()}>
                <header className={styles.modalHeader}>
                  <div>
                    <h2 style={{ margin: 0 }}>Edytuj dane multimediów</h2>
                    <span style={{ color: '#64748b', fontSize: '0.84rem' }}>{activeItem.fileName}</span>
                  </div>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    disabled={isSubmitting}
                    aria-label="Zamknij edycję danych"
                    onClick={() => setIsEditingItem(false)}
                  >
                    ✕
                  </button>
                </header>
                <div className={styles.modalBody}>
                  {errorMessage && <div role="alert" style={{ color: '#dc2626', fontWeight: 600 }}>{errorMessage}</div>}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div className={styles.formGrid}>
                <div className={styles.formField}>
                  <label htmlFor="edit-media-filename" className={styles.label}>
                    Nazwa pliku na dysku (snake_case)
                  </label>
                  <input
                    id="edit-media-filename"
                    type="text"
                    value={editFileName}
                    onChange={e => {
                      setEditFileName(e.target.value);
                    }}
                    className={styles.input}
                  />
                </div>
                <div className={styles.formField}>
                  <label htmlFor="edit-media-folder" className={styles.label}>
                    Zmień nazwę całego folderu docelowego (opcjonalnie)
                  </label>
                  <input
                    id="edit-media-folder"
                    type="text"
                    placeholder={activeItem.directoryPath ?? 'np. nowy_folder'}
                    value={editFolderName}
                    onChange={e => {
                      setEditFolderName(e.target.value);
                    }}
                    className={styles.input}
                  />
                </div>
                <div className={styles.formField}>
                  <label htmlFor="edit-media-title" className={styles.label}>
                    Tytuł (krótka nazwa kafelka)
                  </label>
                  <input
                    id="edit-media-title"
                    type="text"
                    value={editTitle}
                    onChange={e => {
                      setEditTitle(e.target.value);
                    }}
                    className={styles.input}
                  />
                </div>
                <div className={styles.formField}>
                  <label htmlFor="edit-media-source" className={styles.label}>
                    Źródło pliku (tekstowo)
                  </label>
                  <input
                    id="edit-media-source"
                    type="text"
                    placeholder="np. Z albumu babci Katarzyny"
                    value={editSourceText}
                    onChange={e => {
                      setEditSourceText(e.target.value);
                    }}
                    className={styles.input}
                  />
                </div>
                <div className={styles.formField}>
                  <label htmlFor="edit-media-inscription" className={styles.label}>
                    Podpis z odwrotu zdjęcia / oryginalna dedykacja
                  </label>
                  <input
                    id="edit-media-inscription"
                    type="text"
                    placeholder="np. Na pamiątkę z Krynicy, 1938 r."
                    value={editInscription}
                    onChange={e => {
                      setEditInscription(e.target.value);
                    }}
                    className={styles.input}
                  />
                </div>
              </div>

              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '0.75rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.65rem',
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.2rem', alignItems: 'center' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.83rem', fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={editIsPortrait}
                      onChange={e => {
                        setEditIsPortrait(e.target.checked);
                        if (e.target.checked) setEditIsUnknown(false);
                      }}
                    />
                    <span>Portret (zdjęcie portretowe osoby)</span>
                  </label>

                  {editIsPortrait && (
                    <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap' }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.82rem', fontWeight: 600 }}>
                        <input
                          type="radio"
                          name="editPortraitType"
                          checked={editPortraitType === 'SINGLE'}
                          onChange={() => {
                            setEditPortraitType('SINGLE');
                          }}
                        />
                        <span>👤 Portret pojedynczy</span>
                      </label>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.82rem', fontWeight: 600 }}>
                        <input
                          type="radio"
                          name="editPortraitType"
                          checked={editPortraitType === 'GROUP'}
                          onChange={() => {
                            setEditPortraitType('GROUP');
                          }}
                        />
                        <span>👥 Portret grupowy</span>
                      </label>
                    </div>
                  )}

                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.83rem', fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={editIsUnknown}
                      onChange={e => {
                        setEditIsUnknown(e.target.checked);
                        if (e.target.checked) setEditIsPortrait(false);
                      }}
                    />
                    <span>❓ Oznacz jako nieznane (do identyfikacji)</span>
                  </label>
                </div>

                {availableCollections.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                    <span className={styles.label}>
                      Przypisane kolekcje (pierwsza kolekcja na liście określa folder na dysku):
                    </span>
                    <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <select
                        value={addCollectionSelectId}
                        onChange={e => {
                          setAddCollectionSelectId(e.target.value);
                        }}
                        className={styles.input}
                        style={{ maxWidth: '340px' }}
                      >
                        <option value="">— Wybierz kolekcję do dodania —</option>
                        {availableCollections
                          .filter(c => !editCollectionIds.includes(c.id))
                          .map(col => (
                            <option key={col.id} value={String(col.id)}>
                              {col.datedCollection ? `📅 [Album] ${col.name}` : `📦 [Kolekcja] ${col.name}`}
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          if (!addCollectionSelectId) return;
                          const cId = Number(addCollectionSelectId);
                          if (!editCollectionIds.includes(cId)) {
                            setEditCollectionIds(prev => [...prev, cId]);
                          }
                          setAddCollectionSelectId('');
                        }}
                        className={styles.btnSecondary}
                      >
                        + Dodaj do kolekcji
                      </button>
                    </div>

                    {editCollectionIds.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                        {editCollectionIds.map((cId, cIdx) => {
                          const colObj = availableCollections.find(c => c.id === cId);
                          return (
                            <span key={cId} className={styles.selectedFilesBadge} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                              <span>
                                {cIdx === 0 ? '📁 [Główna] ' : '📦 '}
                                {colObj?.name ?? 'Kolekcja'}
                              </span>
                              <button
                                type="button"
                                disabled={cIdx === 0}
                                onClick={() => {
                                  handleMoveCollectionOrder(cIdx, -1);
                                }}
                                style={{ border: 'none', background: 'none', cursor: 'pointer', fontWeight: 700 }}
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                disabled={cIdx === editCollectionIds.length - 1}
                                onClick={() => {
                                  handleMoveCollectionOrder(cIdx, 1);
                                }}
                                style={{ border: 'none', background: 'none', cursor: 'pointer', fontWeight: 700 }}
                              >
                                ↓
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditCollectionIds(prev => prev.filter(id => id !== cId));
                                }}
                                className={styles.pillRemoveBtn}
                              >
                                ✕
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className={styles.formField} style={{ width: '100%' }}>
                <label htmlFor="edit-media-desc" className={styles.label}>
                  Opis tekstowy (zwykły tekst)
                </label>
                <textarea
                  id="edit-media-desc"
                  rows={4}
                  placeholder="Dodatkowe informacje o zdjęciu/nagraniu..."
                  value={editDescription}
                  onChange={e => {
                    setEditDescription(e.target.value);
                  }}
                  className={styles.textarea}
                />
              </div>

              <div className={styles.formGrid}>
                <div className={styles.formField}>
                  <label htmlFor="edit-media-date-mode" className={styles.label}>
                    Źródło daty i czasu tego pliku
                  </label>
                  <select
                    id="edit-media-date-mode"
                    value={editDateMode}
                    onChange={e => {
                      const nextM = e.target.value as 'MANUAL' | 'METADATA' | 'EVENT' | 'UNDATED';
                      setEditDateMode(nextM);
                      if (nextM === 'METADATA') {
                        setEditIsBetween(false);
                        setEditDateQual('EXACT');
                        setEditTimeQual('EXACT');
                        if (activeItem.metadataYear) {
                          setEditYear(numToStr(activeItem.metadataYear));
                          setEditMonth(numToStr(activeItem.metadataMonth));
                          setEditDay(numToStr(activeItem.metadataDay));
                          setEditHour(numToStr(activeItem.metadataHour));
                          setEditMinute(numToStr(activeItem.metadataMinute));
                          setEditSecond(numToStr(activeItem.metadataSecond));
                        }
                      }
                    }}
                    className={styles.input}
                  >
                    <option value="MANUAL">
                      Wpisz datę i czas ręcznie (lub przedział „między … a …”)
                    </option>
                    <option value="METADATA">
                      Przywróć datę i czas z metadanych pliku (zawsze Dokładnie)
                    </option>
                    {eventId !== undefined && (
                      <option value="EVENT">Ustaw z daty bieżącego wydarzenia</option>
                    )}
                    <option value="UNDATED">Wyczyść datę (undated)</option>
                  </select>
                </div>

                {editDateMode === 'METADATA' &&
                  activeItem.availableMetadataDates &&
                  activeItem.availableMetadataDates.length > 0 && (
                    <div className={styles.formField}>
                      <label htmlFor="edit-media-meta-tag" className={styles.label}>
                        Wybierz pole metadanych pliku
                      </label>
                      <select
                        id="edit-media-meta-tag"
                        value={editSelectedMetadataTag}
                        onChange={e => {
                          const tag = e.target.value;
                          setEditSelectedMetadataTag(tag);
                          const opt = activeItem.availableMetadataDates?.find(
                            o => o.sourceTag === tag
                          );
                          if (opt) {
                            setEditYear(numToStr(opt.year));
                            setEditMonth(numToStr(opt.month));
                            setEditDay(numToStr(opt.day));
                            setEditHour(numToStr(opt.hour));
                            setEditMinute(numToStr(opt.minute));
                            setEditSecond(numToStr(opt.second));
                          }
                        }}
                        className={styles.input}
                      >
                        {activeItem.availableMetadataDates.map(opt => (
                          <option key={opt.sourceTag} value={opt.sourceTag}>
                            {opt.sourceTag} — {opt.dateText}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
              </div>

              {editDateMode === 'MANUAL' && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.65rem',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    padding: '0.75rem',
                  }}
                >
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem', fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={editIsBetween}
                      onChange={e => {
                        setEditIsBetween(e.target.checked);
                      }}
                    />
                    <span>Przedział niepewności „między … a …” dla daty wykonania</span>
                  </label>

                  <div className={styles.formGrid}>
                    <div className={styles.formField}>
                      <span className={styles.label}>Kwalifikator daty</span>
                      <select
                        value={editDateQual}
                        onChange={e => {
                          setEditDateQual(e.target.value);
                        }}
                        className={styles.input}
                      >
                        {QUALIFIER_OPTIONS.map(q => (
                          <option key={q.value} value={q.value}>
                            {q.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className={styles.formField}>
                      <span className={styles.label}>
                        Wybór z kalendarza {startWeekday ? `(📅 ${startWeekday})` : ''}
                      </span>
                      <input
                        type="date"
                        value={toIsoDateInputValue(editYear, editMonth, editDay)}
                        onChange={e => {
                          if (e.target.value) {
                            const p = e.target.value.split('-');
                            if (p.length === 3) {
                              setEditYear(String(Number(p[0])));
                              setEditMonth(String(Number(p[1])));
                              setEditDay(String(Number(p[2])));
                            }
                          }
                        }}
                        className={styles.input}
                      />
                    </div>

                    <div className={styles.formField}>
                      <span className={styles.label}>Rok / Miesiąc / Dzień</span>
                      <div className={styles.compactDateTimeInputs}>
                        <input
                          type="number"
                          placeholder="RRRR"
                          value={editYear}
                          onChange={e => {
                            setEditYear(e.target.value);
                          }}
                          className={`${styles.miniDateInput} ${styles.miniYearInput}`}
                        />
                        <input
                          type="number"
                          min={1}
                          max={12}
                          placeholder="MM"
                          value={editMonth}
                          onChange={e => {
                            setEditMonth(e.target.value);
                          }}
                          className={styles.miniDateInput}
                        />
                        <input
                          type="number"
                          min={1}
                          max={31}
                          placeholder="DD"
                          value={editDay}
                          onChange={e => {
                            setEditDay(e.target.value);
                          }}
                          className={styles.miniDateInput}
                        />
                      </div>
                    </div>

                    <div className={styles.formField}>
                      <span className={styles.label}>Kwalifikator i czas (GG:MM:SS)</span>
                      <div className={styles.compactDateTimeInputs}>
                        <select
                          value={editTimeQual}
                          onChange={e => {
                            setEditTimeQual(e.target.value);
                          }}
                          className={styles.input}
                          style={{ width: 'auto', minWidth: '165px', height: '34px' }}
                        >
                          {QUALIFIER_OPTIONS.map(q => (
                            <option key={q.value} value={q.value}>
                              {q.label}
                            </option>
                          ))}
                        </select>
                        <div className={styles.timeHmsGroup}>
                          <input
                            type="number"
                            min={0}
                            max={23}
                            placeholder="GG"
                            value={editHour}
                            onChange={e => {
                              setEditHour(e.target.value);
                            }}
                            className={styles.miniDateInput}
                          />
                          <span>:</span>
                          <input
                            type="number"
                            min={0}
                            max={59}
                            placeholder="MM"
                            value={editMinute}
                            onChange={e => {
                              setEditMinute(e.target.value);
                            }}
                            className={styles.miniDateInput}
                          />
                          <span>:</span>
                          <input
                            type="number"
                            min={0}
                            max={59}
                            placeholder="SS"
                            value={editSecond}
                            onChange={e => {
                              setEditSecond(e.target.value);
                            }}
                            className={styles.miniDateInput}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {editIsBetween && (
                    <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: '0.65rem' }}>
                      <div className={styles.formGrid}>
                        <div className={styles.formField}>
                          <span className={styles.label}>Druga granica („… a …”)</span>
                          <select
                            value={editRangeEndQual}
                            onChange={e => {
                              setEditRangeEndQual(e.target.value);
                            }}
                            className={styles.input}
                          >
                            {QUALIFIER_OPTIONS.map(q => (
                              <option key={q.value} value={q.value}>
                                {q.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className={styles.formField}>
                          <span className={styles.label}>
                            Wybór z kalendarza {endWeekday ? `(📅 ${endWeekday})` : ''}
                          </span>
                          <input
                            type="date"
                            value={toIsoDateInputValue(
                              editRangeEndYear,
                              editRangeEndMonth,
                              editRangeEndDay
                            )}
                            onChange={e => {
                              if (e.target.value) {
                                const p = e.target.value.split('-');
                                if (p.length === 3) {
                                  setEditRangeEndYear(String(Number(p[0])));
                                  setEditRangeEndMonth(String(Number(p[1])));
                                  setEditRangeEndDay(String(Number(p[2])));
                                }
                              }
                            }}
                            className={styles.input}
                          />
                        </div>

                        <div className={styles.formField}>
                          <span className={styles.label}>Rok / Miesiąc / Dzień końca</span>
                          <div className={styles.compactDateTimeInputs}>
                            <input
                              type="number"
                              placeholder={editYear || 'RRRR'}
                              value={editRangeEndYear}
                              onChange={e => {
                                setEditRangeEndYear(e.target.value);
                              }}
                              className={`${styles.miniDateInput} ${styles.miniYearInput}`}
                            />
                            <input
                              type="number"
                              min={1}
                              max={12}
                              placeholder="MM"
                              value={editRangeEndMonth}
                              onChange={e => {
                                setEditRangeEndMonth(e.target.value);
                              }}
                              className={styles.miniDateInput}
                            />
                            <input
                              type="number"
                              min={1}
                              max={31}
                              placeholder="DD"
                              value={editRangeEndDay}
                              onChange={e => {
                                setEditRangeEndDay(e.target.value);
                              }}
                              className={styles.miniDateInput}
                            />
                          </div>
                        </div>

                        <div className={styles.formField}>
                          <span className={styles.label}>Czas drugiej granicy (GG:MM:SS)</span>
                          <div className={styles.compactDateTimeInputs}>
                            <select
                              value={editRangeEndTimeQual}
                              onChange={e => {
                                setEditRangeEndTimeQual(e.target.value);
                              }}
                              className={styles.input}
                              style={{ width: 'auto', minWidth: '165px', height: '34px' }}
                            >
                              {QUALIFIER_OPTIONS.map(q => (
                                <option key={q.value} value={q.value}>
                                  {q.label}
                                </option>
                              ))}
                            </select>
                            <div className={styles.timeHmsGroup}>
                              <input
                                type="number"
                                min={0}
                                max={23}
                                placeholder="GG"
                                value={editRangeEndHour}
                                onChange={e => {
                                  setEditRangeEndHour(e.target.value);
                                }}
                                className={styles.miniDateInput}
                              />
                              <span>:</span>
                              <input
                                type="number"
                                min={0}
                                max={59}
                                placeholder="MM"
                                value={editRangeEndMinute}
                                onChange={e => {
                                  setEditRangeEndMinute(e.target.value);
                                }}
                                className={styles.miniDateInput}
                              />
                              <span>:</span>
                              <input
                                type="number"
                                min={0}
                                max={59}
                                placeholder="SS"
                                value={editRangeEndSecond}
                                onChange={e => {
                                  setEditRangeEndSecond(e.target.value);
                                }}
                                className={styles.miniDateInput}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '0.75rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.55rem',
                }}
              >
                <span className={styles.label}>{personLabels.sectionTitle}</span>
                <div className={styles.personLinksGrid}>
                  <div className={styles.formField}>
                    <span className={styles.label}>Rodzaj powiązania</span>
                    <select
                      value={linkRoleType}
                      onChange={e => {
                        setLinkRoleType(e.target.value as 'DEPICTED' | 'RELATED' | 'AUTHOR');
                      }}
                      className={styles.input}
                    >
                      <option value="DEPICTED">{personLabels.depictedOption}</option>
                      <option value="RELATED">{personLabels.relatedOption}</option>
                      <option value="AUTHOR">{personLabels.authorOption}</option>
                    </select>
                  </div>

                  <div className={styles.formField}>
                    <span className={styles.label}>Dodaj osobę z drzewa</span>
                    <PersonPickerModal
                      title="Dodaj osobę do multimediów"
                      buttonLabel="Wybierz osobę z drzewa"
                      buttonClassName={styles.btnSecondary}
                      onSelect={person => {
                        const fullName = `${person.givenName ?? ''} ${person.surname ?? ''}`.trim();
                        setEditPersonLinks(prev => [
                          ...prev,
                          {
                            personId: person.id,
                            linkType: linkRoleType,
                            displayLabel: `${roleBadgeForType(linkRoleType)}: ${fullName}`,
                          },
                        ]);
                      }}
                    />
                  </div>

                  <div className={styles.formField}>
                    <span className={styles.label}>Lub wpisz osobę tekstowo</span>
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <input
                        type="text"
                        placeholder="np. Fotograf z Lublina"
                        value={linkTextInput}
                        onChange={e => {
                          setLinkTextInput(e.target.value);
                        }}
                        className={styles.input}
                      />
                      <select
                        value={linkTextSex}
                        onChange={e => {
                          setLinkTextSex(e.target.value as PersonSex);
                        }}
                        className={styles.input}
                        style={{ width: '75px' }}
                      >
                        <option value="MALE">M</option>
                        <option value="FEMALE">K</option>
                        <option value="INTERSEX">I</option>
                        <option value="UNKNOWN">?</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          if (linkTextInput.trim() === '') return;
                          const txt = linkTextInput.trim();
                          setEditPersonLinks(prev => [
                            ...prev,
                            {
                              personText: txt,
                              personSex: linkTextSex,
                              linkType: linkRoleType,
                              displayLabel: `${roleBadgeForType(linkRoleType)}: ${txt} [spoza bazy]`,
                            },
                          ]);
                          setLinkTextInput('');
                        }}
                        className={styles.btnSecondary}
                      >
                        + Dodaj
                      </button>
                    </div>
                  </div>
                </div>


                {editPersonLinks.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                    {editPersonLinks.map((pl, idx) => (
                      <span
                        key={`${pl.displayLabel}-${String(idx)}`}
                        className={styles.selectedFilesBadge}
                      >
                        {pl.displayLabel}{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setEditPersonLinks(prev => prev.filter((_, i) => i !== idx));
                          }}
                          style={{
                            marginLeft: '0.35rem',
                            border: 'none',
                            background: 'none',
                            cursor: 'pointer',
                            fontWeight: 800,
                          }}
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                  </div>
                </div>
                </div>
                <footer className={styles.modalFooter}>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleSaveItemEdit()}
                    className={styles.btnPrimary}
                  >
                    Zapisz zmiany
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setIsEditingItem(false)}
                    className={styles.btnSecondary}
                  >
                    Anuluj
                  </button>
                </footer>
              </div>
            </div>
          ), document.body) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem' }}>
              {activeItem.title && (
                <strong style={{ fontSize: '1rem' }}>{activeItem.title}</strong>
              )}
              {activeItem.dateText && (
                <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#1e293b' }}>
                  📅 Data i czas wykonania: {activeItem.dateText}
                </div>
              )}
              {activeItem.inscriptionText && (
                <div style={{ fontSize: '0.84rem', color: '#1e293b', fontStyle: 'italic' }}>
                  ✍️ Podpis z odwrotu: „{activeItem.inscriptionText}”
                </div>
              )}
              {activeItem.description && (
                <div style={{ fontSize: '0.84rem', color: '#334155', whiteSpace: 'pre-wrap' }}>
                  📝 Opis: {activeItem.description}
                </div>
              )}
              {activeItem.sourceText && (
                <div style={{ fontSize: '0.82rem', color: '#475569' }}>
                  📚 Źródło: <strong>{activeItem.sourceText}</strong>
                </div>
              )}
              {activeItem.authors && activeItem.authors.length > 0 && (
                <div style={{ fontSize: '0.82rem', color: '#475569' }}>
                  {personLabels.authorSummary}{' '}
                  <strong>{activeItem.authors.map(a => a.displayName).join(', ')}</strong>
                </div>
              )}
              {activeItem.depictedPersons && activeItem.depictedPersons.length > 0 && (
                <div style={{ fontSize: '0.82rem', color: '#475569' }}>
                  {personLabels.depictedSummary}{' '}
                  <strong>{activeItem.depictedPersons.map(d => d.displayName).join(', ')}</strong>
                </div>
              )}
              {activeItem.relatedPersons && activeItem.relatedPersons.length > 0 && (
                <div style={{ fontSize: '0.82rem', color: '#475569' }}>
                  🔗 Osoby powiązane:{' '}
                  <strong>{activeItem.relatedPersons.map(r => r.displayName).join(', ')}</strong>
                </div>
              )}
              {activeItem.collectionNames && activeItem.collectionNames.length > 0 && (
                <div style={{ fontSize: '0.82rem', color: '#475569' }}>
                  📦 Kolekcje: <strong>{activeItem.collectionNames.join(', ')}</strong>
                </div>
              )}
              {isAdmin && activeItem.metadataDateText && (
                <div className={styles.metadataBadge} style={{ alignSelf: 'flex-start' }}>
                  📷 Data z metadanych — {activeItem.metadataDateSource ?? 'Metadane'}:{' '}
                  <strong>{activeItem.metadataDateText}</strong>
                </div>
              )}
              <div className={styles.breakableCode}>
                Nazwa pliku:{' '}
                {activeSelectedVersion ? activeSelectedVersion.fileName : activeItem.fileName}
              </div>
              {isAdmin && activeItem.relativePath && (
                <div className={styles.breakableCode}>
                  Ścieżka na dysku:{' '}
                  {activeSelectedVersion?.relativePath ?? activeItem.relativePath}
                </div>
              )}
            </div>
          )}

          {isAdmin && showVersionUpload && createPortal((
            <div
              className={styles.modalBackdrop}
              style={{ zIndex: 1400 }}
            >
              <div className={styles.modalDialog} onClick={event => event.stopPropagation()}>
                <header className={styles.modalHeader}>
                  <div>
                    <h2 style={{ margin: 0 }}>
                      {activeItem.mediaType === 'IMAGE' ? 'Dodaj wersję lub rewers' : 'Dodaj wersję pliku'}
                    </h2>
                    <span style={{ color: '#64748b', fontSize: '0.84rem' }}>{activeItem.fileName}</span>
                  </div>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    disabled={isSubmitting}
                    aria-label="Zamknij dodawanie wersji"
                    onClick={() => setShowVersionUpload(false)}
                  >
                    ✕
                  </button>
                </header>
                <div className={styles.modalBody}>
                  {errorMessage && <div role="alert" style={{ color: '#dc2626', fontWeight: 600 }}>{errorMessage}</div>}
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'flex-end',
                      gap: '0.65rem',
                    }}
                  >
              <div className={styles.formField} style={{ flex: '1 1 200px' }}>
                <span className={styles.label}>
                  {activeItem.mediaType === 'IMAGE'
                    ? 'Typ wersji / strony zdjęcia'
                    : activeItem.mediaType === 'VIDEO'
                      ? 'Typ wersji filmu'
                      : 'Typ wersji nagrania audio'}
                </span>
                <select
                  value={versionTypeInput}
                  onChange={e => {
                    setVersionTypeInput(e.target.value);
                  }}
                  className={styles.input}
                >
                  {versionOptions.map(opt => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className={styles.formField} style={{ flex: '1 1 180px' }}>
                <span className={styles.label}>Własna etykieta (opcjonalnie)</span>
                <input
                  type="text"
                  placeholder="np. Koloryzacja z 2025 r."
                  value={versionLabelInput}
                  onChange={e => {
                    setVersionLabelInput(e.target.value);
                  }}
                  className={styles.input}
                />
              </div>
              <div className={styles.filePickerRow}>
                <label htmlFor={versionFileInputId} className={styles.filePickerLabel}>
                  📂 Wybierz plik wersji
                </label>
                <input
                  id={versionFileInputId}
                  type="file"
                  accept={
                    activeItem.mediaType === 'VIDEO'
                      ? 'video/*'
                      : activeItem.mediaType === 'AUDIO'
                        ? 'audio/*'
                        : 'image/*'
                  }
                  onChange={e => {
                    setVersionFile(e.target.files?.[0] ?? null);
                  }}
                  className={styles.hiddenFileInput}
                />
                <span className={styles.selectedFilesBadge}>
                  {versionFile ? versionFile.name : 'Nie wybrano'}
                </span>
              </div>
              {versionTypeInput !== 'REVERSE' && (
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={versionSetAsMain}
                    onChange={e => {
                      setVersionSetAsMain(e.target.checked);
                    }}
                  />
                  <span>Ustaw jako główną wyświetlaną wersję</span>
                </label>
              )}
              <button
                type="button"
                disabled={!versionFile || isSubmitting}
                onClick={() => {
                  void handleUploadVersionSubmit();
                }}
                className={styles.btnPrimary}
              >
                ✓ Wgraj wersję
              </button>

              {isSubmitting && versionUploadProgress && (
                <div className={styles.uploadProgressBox}>
                  <div className={styles.uploadProgressHeader}>
                    <span>📤 Wgrywanie wersji: {versionFile?.name ?? ''}</span>
                    <span>{String(versionUploadProgress.percent)}%</span>
                  </div>
                  <div className={styles.uploadProgressTrack}>
                    <div
                      className={styles.uploadProgressFill}
                      style={{ width: `${String(versionUploadProgress.percent)}%` }}
                    />
                  </div>
                </div>
              )}
                  </div>
                </div>
              </div>
            </div>
          ), document.body)}

          {isAdmin &&
            showCropper &&
            personId !== undefined &&
            activeItem.mediaType !== 'AUDIO' && (
              <InteractiveAvatarCropper
                mediaId={activeItem.id}
                mediaType={activeItem.mediaType}
                onSaveCrop={(cx, cy, cz) => {
                  void handleSavePrimaryOrAvatarCrop(cx, cy, cz);
                }}
                onCancel={() => {
                  setShowCropper(false);
                }}
              />
            )}

          {isAdmin && (
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {!isEditingItem ? (
                <>
                  <button
                    type="button"
                    data-testid="start-edit-media-item-button"
                    onClick={() => {
                      void handleStartEditMode();
                    }}
                    className={styles.btnSecondary}
                  >
                    ✏️ Edytuj dane, opis, osoby, autora lub datę
                  </button>
                  {activeItem.mediaType === 'IMAGE' && (
                    <button
                      type="button"
                      onClick={handleOpenFaceTagEditor}
                      className={styles.btnSecondary}
                    >
                      👤 Zaznacz osoby na zdjęciu
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      handleOpenVersionUpload();
                    }}
                    className={styles.btnSecondary}
                  >
                    ➕{' '}
                    {activeItem.mediaType === 'IMAGE'
                      ? 'Dodaj wersję / rewers'
                      : 'Dodaj wersję pliku'}
                  </button>
                  {activeSelectedVersion && !activeSelectedVersion.main && (
                    <>
                      {!activeSelectedVersion.reverseSide && (
                        <button
                          type="button"
                          onClick={() => {
                            void handleSetVersionAsMain(activeSelectedVersion.id);
                          }}
                          className={styles.btnSecondary}
                        >
                          ⭐ Ustaw tę wersję jako główną
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setVersionIdToDelete(activeSelectedVersion.id);
                        }}
                        className={styles.btnDanger}
                      >
                        🗑️ Usuń tę wersję
                      </button>
                    </>
                  )}
                  {activeSelectedVersion && (
                    <button
                      type="button"
                      onClick={() => handleOpenVersionEdit(activeSelectedVersion)}
                      className={styles.btnSecondary}
                    >
                      ✏️ Edytuj typ wersji
                    </button>
                  )}
                  {context === 'PERSON' &&
                    personId !== undefined &&
                    activeItem.mediaType !== 'AUDIO' && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowCropper(prev => !prev);
                        }}
                        className={styles.btnSecondary}
                      >
                        ⭐ Ustaw jako portret / wykadruj kółko
                      </button>
                    )}
                  {context === 'GRAVE' &&
                    graveId !== undefined &&
                    activeItem.mediaType === 'IMAGE' &&
                    primaryMediaId !== activeItem.id && (
                      <button
                        type="button"
                        onClick={() => {
                          void handleSavePrimaryOrAvatarCrop();
                        }}
                        className={styles.btnSecondary}
                      >
                        ⭐ Ustaw jako główne zdjęcie nagrobka
                      </button>
                    )}
                  {(graveId !== undefined ||
                    personId !== undefined ||
                    eventId !== undefined ||
                    collectionId !== undefined) && (
                    <button
                      type="button"
                      onClick={() => {
                        void handleOpenUnlinkModal();
                      }}
                      className={styles.btnSecondary}
                    >
                      🔗 Odepnij z tego miejsca
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowDeleteFileConfirm(true);
                    }}
                    className={styles.btnDanger}
                  >
                    🗑️ Usuń całkowicie
                  </button>
                </>
              ) : null}
            </div>
          )}
        </div>
      )}
      </div>

      {isAdmin && isEditingFaceTags && createPortal((
        <div className={styles.modalBackdrop} style={{ zIndex: 1460 }}>
          <div className={styles.modalDialog} onClick={event => event.stopPropagation()}>
            <header className={styles.modalHeader}>
              <div>
                <h2 style={{ margin: 0 }}>Osoby widoczne na zdjęciu</h2>
                <span style={{ color: '#64748b', fontSize: '0.84rem' }}>
                  Zmiany zapiszą się po wybraniu przycisku „Zapisz”.
                </span>
              </div>
              <button type="button" className={styles.btnSecondary} onClick={() => setIsEditingFaceTags(false)}>
                Anuluj
              </button>
            </header>
            <div className={styles.modalBody} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
              <div className={styles.faceTagToolbar}>
                <button type="button" className={styles.btnSecondary} onClick={() => void handleDetectFaces()}>
                  ✨ Wykryj twarze
                </button>
                <button
                  type="button"
                  className={isDrawingFaceTag ? styles.btnPrimary : styles.btnSecondary}
                  onClick={() => {
                    setFaceTagDrawTargetKey(null);
                    setIsDrawingFaceTag(value => !value);
                  }}
                >
                  ▧ {isDrawingFaceTag ? 'Zakończ rysowanie' : 'Narysuj prostokąt'}
                </button>
                <div className={styles.faceTagZoomControls}>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    disabled={faceTagZoomPan.view.zoom <= MIN_ZOOM}
                    aria-label="Pomniejsz zdjęcie"
                    onClick={() => {
                      const bounds = faceTagViewportRef.current?.getBoundingClientRect();
                      faceTagZoomPan.zoomAt(
                        faceTagZoomPan.viewRef.current.zoom - 0.25,
                        bounds ? bounds.left + bounds.width / 2 : 0,
                        bounds ? bounds.top + bounds.height / 2 : 0
                      );
                    }}
                  >−</button>
                  <span>{String(Math.round(faceTagZoomPan.view.zoom * 100))}%</span>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    disabled={faceTagZoomPan.view.zoom >= MAX_ZOOM}
                    aria-label="Powiększ zdjęcie"
                    onClick={() => {
                      const bounds = faceTagViewportRef.current?.getBoundingClientRect();
                      faceTagZoomPan.zoomAt(
                        faceTagZoomPan.viewRef.current.zoom + 0.25,
                        bounds ? bounds.left + bounds.width / 2 : 0,
                        bounds ? bounds.top + bounds.height / 2 : 0
                      );
                    }}
                  >+</button>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    disabled={faceTagZoomPan.view.zoom === MIN_ZOOM}
                    onClick={faceTagZoomPan.reset}
                  >Resetuj widok</button>
                </div>
              </div>
              {faceTagNotice && <div role="status" style={{ color: '#1d4ed8', fontSize: '0.86rem' }}>{faceTagNotice}</div>}
              {faceTagSaving && <div role="status" style={{ color: '#64748b', fontSize: '0.82rem' }}>Zapisywanie oznaczeń…</div>}
              {faceTagError && <div role="alert" style={{ color: '#dc2626', fontSize: '0.86rem' }}>{faceTagError}</div>}
              <div
                ref={setFaceTagViewportRef}
                className={styles.faceTagViewport}
                data-testid="face-tag-viewport"
                onPointerMove={event => { event.stopPropagation(); handleFacePointerMove(event); }}
                onPointerUp={event => { event.stopPropagation(); handleFacePointerUp(event); }}
                onTouchStart={handleFaceTagTouchStart}
                onTouchMove={handleFaceTagTouchMove}
                onTouchEnd={handleFaceTagTouchEnd}
                style={{
                  position: 'relative',
                  width: '100%',
                  height: faceTagBaseHeight === null
                    ? '55vh'
                    : `${String(Math.min(faceTagBaseHeight, viewportSize.height * 0.55))}px`,
                  maxHeight: '55vh',
                  overflow: 'hidden',
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  background: '#fff',
                  touchAction: 'none',
                  overscrollBehavior: 'contain',
                }}
              >
                <div
                  style={{
                    position: 'relative',
                    flex: '0 0 auto',
                    width: `${String(faceTagBaseWidth)}px`,
                    height: faceTagBaseHeight === null
                      ? undefined
                      : `${String(faceTagBaseHeight)}px`,
                    transform: `translate3d(${String(faceTagZoomPan.view.pan.x)}px, ${String(faceTagZoomPan.view.pan.y)}px, 0) scale(${String(faceTagZoomPan.view.zoom)})`,
                    transformOrigin: 'center center',
                    transition: isFaceTagPanning || isFaceTagPinching
                      ? 'none'
                      : 'transform 120ms ease-out',
                  }}
                >
                  <div
                    ref={faceTagStageRef}
                    data-testid="face-tag-canvas"
                    onPointerDown={event => { event.stopPropagation(); handleFacePointerDown(event); }}
                    onMouseDown={event => event.stopPropagation()}
                    onMouseMove={event => event.stopPropagation()}
                    onMouseUp={event => event.stopPropagation()}
                    style={{
                      position: 'relative',
                      width: `${String(faceTagBaseWidth)}px`,
                      height: faceTagBaseHeight === null
                        ? undefined
                        : `${String(faceTagBaseHeight)}px`,
                      cursor: isDrawingFaceTag
                        ? 'crosshair'
                        : faceTagZoomPan.view.zoom > 1
                          ? (isFaceTagPanning ? 'grabbing' : 'grab')
                          : 'default',
                      touchAction: 'none',
                      userSelect: 'none',
                    }}
                  >
                  <img
                    src={faceTagImageUrl}
                    alt={activeItem.title ?? activeItem.fileName}
                    draggable={false}
                    onLoad={event => {
                      const image = event.currentTarget;
                      setFaceTagImageDimensions({
                        src: faceTagImageUrl,
                        width: image.naturalWidth,
                        height: image.naturalHeight,
                      });
                    }}
                    style={{
                      display: 'block',
                      width: '100%',
                      height: faceTagBaseHeight === null ? 'auto' : '100%',
                      objectFit: 'contain',
                      pointerEvents: 'none',
                    }}
                  />
                  </div>
                </div>
                {faceTagBaseHeight !== null && (
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      pointerEvents: 'none',
                      zIndex: 2,
                    }}
                  >
                    {faceTags.map((tag, index) => {
                      if (!tag.hasRectangle) return null;
                      const renderedWidth = faceTagBaseWidth * faceTagZoomPan.view.zoom;
                      const renderedHeight = faceTagBaseHeight * faceTagZoomPan.view.zoom;
                      const viewportWidth = faceTagViewportRef.current?.clientWidth ?? 0;
                      const viewportHeight = faceTagViewportRef.current?.clientHeight ?? 0;
                      const left =
                        viewportWidth / 2 + faceTagZoomPan.view.pan.x -
                        renderedWidth / 2 + tag.x * renderedWidth;
                      const top =
                        viewportHeight / 2 + faceTagZoomPan.view.pan.y -
                        renderedHeight / 2 + tag.y * renderedHeight;
                      const personId = tag.personId;
                      return (
                        <div
                          key={`region-${tag.key}`}
                          data-face-tag-key={tag.key}
                          onPointerDown={event => handleFaceRectPointerDown(event, tag, 'move')}
                          onClick={event => {
                            event.stopPropagation();
                            const isResizeHandle =
                              event.target instanceof HTMLElement &&
                              event.target.closest('[data-face-tag-resize]') !== null;
                            if (faceTagSuppressClickRef.current || isResizeHandle) {
                              faceTagSuppressClickRef.current = false;
                              return;
                            }
                            if (personId !== null) void handleOpenPersonDetails(personId);
                          }}
                          onKeyDown={event => {
                            const isResizeHandle =
                              event.target instanceof HTMLElement &&
                              event.target.closest('[data-face-tag-resize]') !== null;
                            if (
                              (event.key === 'Enter' || event.key === ' ') &&
                              personId !== null &&
                              !isResizeHandle
                            ) {
                              event.preventDefault();
                              void handleOpenPersonDetails(personId);
                            }
                          }}
                          role={personId !== null ? 'button' : undefined}
                          tabIndex={personId !== null ? 0 : undefined}
                          aria-label={personId !== null ? `Otwórz dane osoby: ${tag.personName ?? 'osoba'}` : undefined}
                          style={{
                            position: 'absolute',
                            left: `${String(left)}px`,
                            top: `${String(top)}px`,
                            width: `${String(tag.width * renderedWidth)}px`,
                            height: `${String(tag.height * renderedHeight)}px`,
                            boxSizing: 'border-box',
                            border: '1px dashed #d1d5db',
                            cursor: 'move',
                            touchAction: 'none',
                            pointerEvents: 'auto',
                            transition: isFaceTagPanning || isFaceTagPinching || faceTagRectDragRef.current
                              ? 'none'
                              : 'left 120ms ease-out, top 120ms ease-out, width 120ms ease-out, height 120ms ease-out',
                          }}
                        >
                          <button
                            type="button"
                            data-face-tag-resize
                            aria-label={`Zmień rozmiar zaznaczenia twarzy ${String(index + 1)}`}
                            onPointerDown={event => handleFaceRectPointerDown(event, tag, 'resize')}
                            style={{
                              position: 'absolute',
                              right: '-7px',
                              bottom: '-7px',
                              display: 'block',
                              boxSizing: 'border-box',
                              appearance: 'none',
                              width: '14px',
                              height: '14px',
                              minWidth: '14px',
                              minHeight: '14px',
                              margin: 0,
                              padding: 0,
                              border: '1px solid #6b7280',
                              borderRadius: '50%',
                              background: '#d1d5db',
                              boxShadow: 'none',
                              fontSize: 0,
                              lineHeight: 0,
                              cursor: 'nwse-resize',
                              touchAction: 'none',
                            }}
                          />
                        </div>
                      );
                    })}
                    {draftFaceTag && (() => {
                      const renderedWidth = faceTagBaseWidth * faceTagZoomPan.view.zoom;
                      const renderedHeight = faceTagBaseHeight * faceTagZoomPan.view.zoom;
                      const viewportWidth = faceTagViewportRef.current?.clientWidth ?? 0;
                      const viewportHeight = faceTagViewportRef.current?.clientHeight ?? 0;
                      return (
                        <div
                          style={{
                            position: 'absolute',
                            left: `${String(viewportWidth / 2 + faceTagZoomPan.view.pan.x - renderedWidth / 2 + draftFaceTag.x * renderedWidth)}px`,
                            top: `${String(viewportHeight / 2 + faceTagZoomPan.view.pan.y - renderedHeight / 2 + draftFaceTag.y * renderedHeight)}px`,
                            width: `${String(draftFaceTag.width * renderedWidth)}px`,
                            height: `${String(draftFaceTag.height * renderedHeight)}px`,
                            boxSizing: 'border-box',
                            border: '1px dashed #d1d5db',
                            pointerEvents: 'none',
                          }}
                        />
                      );
                    })()}
                    {faceTags.map((tag, index) => {
                      if (!tag.hasRectangle) return null;
                      const renderedWidth = faceTagBaseWidth * faceTagZoomPan.view.zoom;
                      const renderedHeight = faceTagBaseHeight * faceTagZoomPan.view.zoom;
                      const viewportWidth = faceTagViewportRef.current?.clientWidth ?? 0;
                      const viewportHeight = faceTagViewportRef.current?.clientHeight ?? 0;
                      const personId = tag.personId;
                      const label = tag.personName ?? `Twarz ${String(index + 1)}`;
                      const labelStyle = {
                        left: `${String(
                          viewportWidth / 2 +
                          faceTagZoomPan.view.pan.x -
                          renderedWidth / 2 +
                          tag.x * renderedWidth
                        )}px`,
                        top: `${String(
                          viewportHeight / 2 +
                          faceTagZoomPan.view.pan.y -
                          renderedHeight / 2 +
                          (tag.y + (tag.y < 0.08 ? tag.height : 0)) * renderedHeight
                        )}px`,
                        transform: tag.y < 0.08 ? 'translateY(2px)' : 'translateY(-100%)',
                        pointerEvents: tag.personId !== null ? 'auto' : 'none',
                        cursor: tag.personId !== null ? 'pointer' : 'default',
                        border: tag.personId !== null ? 'none' : undefined,
                        textAlign: tag.personId !== null ? 'left' : undefined,
                        fontFamily: tag.personId !== null ? 'inherit' : undefined,
                      } as const;
                      return personId !== null ? (
                        <button
                          key={`label-${tag.key}`}
                          type="button"
                          className={styles.faceTagCanvasLabel}
                          data-testid="face-tag-canvas-label"
                          aria-label={`Pokaż dane osoby: ${label}`}
                          onClick={event => {
                            event.stopPropagation();
                            void handleOpenPersonDetails(personId);
                          }}
                          style={labelStyle}
                        >
                          {label}
                        </button>
                      ) : (
                        <span
                          key={`label-${tag.key}`}
                          className={styles.faceTagCanvasLabel}
                          data-testid="face-tag-canvas-label"
                          style={labelStyle}
                        >
                          {label}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className={styles.faceTagList}>
                {faceTags.length === 0 && (
                  <div style={{ color: '#64748b', fontSize: '0.86rem' }}>
                    Nie ma jeszcze zaznaczonych twarzy. Wykryj je lub narysuj prostokąty na zdjęciu.
                  </div>
                )}
                {faceTags.map((tag, index) => (
                  <div key={tag.key} className={styles.faceTagRow}>
                    <div className={styles.faceTagIdentity}>
                      <strong className={styles.faceTagTitle}>Twarz {String(index + 1)}</strong>
                      <PersonPickerModal
                        title={`Przypisz osobę do twarzy ${String(index + 1)}`}
                        buttonLabel="Przypisz osobę"
                        selectedLabel={tag.personName ?? undefined}
                        buttonClassName={styles.btnSecondary}
                        onSelect={person => {
                          const name = `${person.givenName ?? ''} ${person.surname ?? ''}`.trim();
                          updateFaceTagDrafts(current => current.map(item => item.key === tag.key
                            ? {
                              ...item,
                              personId: person.id,
                              personName: name || `Osoba #${String(person.id)}`,
                              personText: null,
                              personSex: person.sex,
                            }
                            : item));
                          setFaceTagManualPersonDraft(null);
                        }}
                      />
                      {!tag.hasRectangle && (
                        <span style={{ color: '#64748b', fontSize: '0.82rem' }}>Brak prostokąta</span>
                      )}
                    </div>
                    <div className={styles.faceTagActions}>
                      <button
                        type="button"
                        className={styles.btnSecondary}
                        onClick={() => {
                          if (faceTagManualPersonDraft?.key === tag.key) {
                            setFaceTagManualPersonDraft(null);
                            return;
                          }
                          setFaceTagManualPersonDraft({
                            key: tag.key,
                            name: tag.personText ?? '',
                            sex: tag.personSex ?? 'UNKNOWN',
                          });
                        }}
                      >
                        {faceTagManualPersonDraft?.key === tag.key ? 'Anuluj wpis' : 'Osoba spoza bazy'}
                      </button>
                      {!tag.hasRectangle && (
                        <button
                          type="button"
                          className={styles.btnSecondary}
                          onClick={() => {
                            setFaceTagDrawTargetKey(tag.key);
                            setIsDrawingFaceTag(true);
                          }}
                        >
                          Dodaj prostokąt
                        </button>
                      )}
                      {tag.personId !== null || tag.personText ? (
                        <button
                          type="button"
                          className={styles.btnSecondary}
                          onClick={() => {
                            updateFaceTagDrafts(current => current.map(item => item.key === tag.key
                              ? { ...item, personId: null, personName: null, personText: null, personSex: null }
                              : item));
                            setFaceTagManualPersonDraft(null);
                          }}
                        >
                          Wyczyść osobę
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className={styles.btnDanger}
                        aria-label={`Usuń zaznaczenie twarzy ${String(index + 1)}`}
                        onClick={() => {
                          if (!tag.hasRectangle && (tag.personId !== null || tag.personText)) {
                            updateFaceTagDrafts(current => current.filter(item => item.key !== tag.key));
                            return;
                          }
                          if (tag.personId !== null || tag.personText) {
                            updateFaceTagDrafts(current => current.map(item => item.key === tag.key
                              ? { ...item, x: 0, y: 0, width: 0, height: 0, hasRectangle: false }
                              : item));
                          } else {
                            updateFaceTagDrafts(current => current.filter(item => item.key !== tag.key));
                          }
                        }}
                      >
                        {tag.hasRectangle ? 'Usuń prostokąt' : 'Usuń osobę'}
                      </button>
                    </div>
                    {faceTagManualPersonDraft?.key === tag.key && (
                      <div className={styles.faceTagManualForm}>
                        <input
                          type="text"
                          aria-label={`Imię i nazwisko lub opis osoby spoza bazy dla twarzy ${String(index + 1)}`}
                          placeholder="Imię i nazwisko lub np. Fotograf z Lublina"
                          value={faceTagManualPersonDraft.name}
                          onChange={event => setFaceTagManualPersonDraft(current =>
                            current?.key === tag.key
                              ? { ...current, name: event.target.value }
                              : current
                          )}
                          className={styles.input}
                        />
                        <select
                          aria-label={`Płeć osoby spoza bazy dla twarzy ${String(index + 1)}`}
                          value={faceTagManualPersonDraft.sex}
                          onChange={event => setFaceTagManualPersonDraft(current =>
                            current?.key === tag.key
                              ? { ...current, sex: event.target.value as PersonSex }
                              : current
                          )}
                          className={styles.input}
                        >
                          <option value="MALE">Mężczyzna</option>
                          <option value="FEMALE">Kobieta</option>
                          <option value="INTERSEX">Interpłciowa</option>
                          <option value="UNKNOWN">Nieznana</option>
                        </select>
                        <button
                          type="button"
                          className={styles.btnPrimary}
                          disabled={!faceTagManualPersonDraft.name.trim()}
                          onClick={() => {
                            const fullName = faceTagManualPersonDraft.name.trim();
                            updateFaceTagDrafts(current => current.map(item => item.key === tag.key
                              ? {
                                ...item,
                                personId: null,
                                personName: fullName,
                                personText: fullName,
                                personSex: faceTagManualPersonDraft.sex,
                              }
                              : item));
                            setFaceTagManualPersonDraft(null);
                          }}
                        >
                          Przypisz
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <footer className={styles.modalFooter} style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className={styles.btnPrimary}
                disabled={faceTagSaving}
                onClick={() => { void handleApplyFaceTags(); }}
              >
                {faceTagSaving ? 'Zapisywanie…' : 'Zapisz'}
              </button>
            </footer>
          </div>
        </div>
      ), document.body)}

      {isAdmin && editingVersionId !== null && (
        <div
          className={styles.modalBackdrop}
          style={{ zIndex: 1450 }}
        >
          <div className={styles.modalDialog} onClick={event => event.stopPropagation()}>
            <header className={styles.modalHeader}>
              <div>
                <h2 style={{ margin: 0 }}>Edytuj typ wersji</h2>
                <span style={{ color: '#64748b', fontSize: '0.84rem' }}>{activeItem.fileName}</span>
              </div>
              <button
                type="button"
                className={styles.btnSecondary}
                disabled={isSubmitting}
                aria-label="Zamknij edycję wersji"
                onClick={() => setEditingVersionId(null)}
              >
                ✕
              </button>
            </header>
            <div className={styles.modalBody}>
              {errorMessage && <div role="alert" style={{ color: '#dc2626', fontWeight: 600 }}>{errorMessage}</div>}
              <div className={styles.formField}>
                <label htmlFor="edit-media-version-type" className={styles.label}>Typ wersji / strony</label>
                <select
                  id="edit-media-version-type"
                  value={editVersionTypeInput}
                  onChange={event => setEditVersionTypeInput(event.target.value)}
                  className={styles.input}
                >
                  {versionOptions
                    .filter(option => {
                      const version = activeVersions.find(item => item.id === editingVersionId);
                      return !(version?.main && option.value === 'REVERSE');
                    })
                    .map(option => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                </select>
              </div>
              <div className={styles.formField}>
                <label htmlFor="edit-media-version-label" className={styles.label}>Etykieta wersji</label>
                <input
                  id="edit-media-version-label"
                  type="text"
                  maxLength={150}
                  value={editVersionLabelInput}
                  onChange={event => setEditVersionLabelInput(event.target.value)}
                  className={styles.input}
                />
              </div>
            </div>
            <footer className={styles.modalFooter}>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleSaveVersionEdit()}
                className={styles.btnPrimary}
              >
                Zapisz zmiany
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setEditingVersionId(null)}
                className={styles.btnSecondary}
              >
                Anuluj
              </button>
            </footer>
          </div>
        </div>
      )}

      {isAdmin && showUnlinkConfirm && (
        <div
          className={styles.modalBackdrop}
          style={{ zIndex: 1450 }}
        >
          <div
            className={styles.smallConfirmModal}
            onClick={e => {
              e.stopPropagation();
            }}
          >
            <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#0f172a' }}>
              🔗 Odpiąć plik z tego miejsca?
            </h3>
            <p style={{ margin: 0, fontSize: '0.9rem', color: '#475569', lineHeight: 1.5 }}>
              Czy na pewno chcesz odpiąć plik{' '}
              <strong>„{activeItem.title ?? activeItem.fileName}”</strong> z tej sekcji?
            </p>
            {doesUnlinkRequireTargetCollection() && (
              <div
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '0.85rem',
                  textAlign: 'left',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.45rem',
                }}
              >
                <span className={styles.label}>
                  Plik traci ostatnie powiązanie – wskaż kolekcję docelową, do której ma zostać
                  przeniesiony fizycznie na dysku *
                </span>
                <select
                  value={unlinkTargetCollectionId}
                  onChange={e => {
                    setUnlinkTargetCollectionId(e.target.value);
                  }}
                  className={styles.input}
                >
                  <option value="">— Wybierz kolekcję docelową —</option>
                  {availableCollections.map(col => (
                    <option key={col.id} value={String(col.id)}>
                      {col.datedCollection
                        ? `📅 [Album datowany] ${col.name}`
                        : `📦 [Kolekcja] ${col.name}`}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.65rem' }}>
              <button
                type="button"
                onClick={() => {
                  setShowUnlinkConfirm(false);
                }}
                className={styles.btnSecondary}
              >
                Anuluj
              </button>
              <button
                type="button"
                disabled={
                  isSubmitting ||
                  (doesUnlinkRequireTargetCollection() && unlinkTargetCollectionId === '')
                }
                onClick={() => {
                  void handleConfirmUnlink();
                }}
                className={styles.btnPrimary}
              >
                Tak, odepnij plik
              </button>
            </div>
          </div>
        </div>
      )}

      {isAdmin && showDeleteFileConfirm && (
        <div
          className={styles.modalBackdrop}
          style={{ zIndex: 1450 }}
        >
          <div
            className={styles.smallConfirmModal}
            onClick={e => {
              e.stopPropagation();
            }}
          >
            <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#0f172a' }}>
              🗑️ Usunąć plik całkowicie?
            </h3>
            <p style={{ margin: 0, fontSize: '0.9rem', color: '#475569', lineHeight: 1.5 }}>
              Czy na pewno chcesz bezpowrotnie usunąć plik{' '}
              <strong>„{activeItem.title ?? activeItem.fileName}”</strong> ze wszystkich sekcji?
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.65rem' }}>
              <button
                type="button"
                onClick={() => {
                  setShowDeleteFileConfirm(false);
                }}
                className={styles.btnSecondary}
              >
                Anuluj
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  void handleConfirmDeleteFile();
                }}
                className={styles.btnDanger}
              >
                Tak, usuń całkowicie
              </button>
            </div>
          </div>
        </div>
      )}

      {isAdmin && versionIdToDelete !== null && (
        <div
          className={styles.modalBackdrop}
          style={{ zIndex: 1450 }}
        >
          <div
            className={styles.smallConfirmModal}
            onClick={e => {
              e.stopPropagation();
            }}
          >
            <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#0f172a' }}>
              🗑️ Usunąć tę wersję pliku?
            </h3>
            <p style={{ margin: 0, fontSize: '0.9rem', color: '#475569', lineHeight: 1.5 }}>
              Czy na pewno chcesz bezpowrotnie usunąć wybraną wersję pliku?
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.65rem' }}>
              <button
                type="button"
                onClick={() => {
                  setVersionIdToDelete(null);
                }}
                className={styles.btnSecondary}
              >
                Anuluj
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  void handleConfirmDeleteVersion();
                }}
                className={styles.btnDanger}
              >
                Tak, usuń wersję
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedPersonId !== null && (
        <PersonDetailsModal
          person={selectedPersonDetails ? { ...selectedPersonDetails, privateRecord: false } : null}
          onClose={closePersonDetails}
          isLoading={isLoadingSelectedPerson}
          error={selectedPersonError}
          showTreeLink
          zIndex={1600}
        />
      )}
    </div>
  );
}
