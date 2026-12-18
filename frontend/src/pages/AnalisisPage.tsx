import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ExternalLink, FileText, Folder, KeyRound, X } from 'lucide-react';
import {
  analyzeDriveFile,
  ApiError,
  fetchDriveProxyImageAsFile,
  runPrediction,
} from '../api';
import {
  InputPanel,
  type BatchQueueProgress,
  type RemoteImageErrorState,
} from '../components/InputPanel';
import { useAppLayoutContext } from '../components/Layout';
import { PrintableReport } from '../components/PrintableReport';
import type { ViewerImageNavigation } from '../components/RadiologyViewer';
import {
  ResultsPanel,
  type DriveSaveStatus,
  type PredictionErrorState,
} from '../components/ResultsPanel';
import { SaveToDriveModal } from '../components/SaveToDriveModal';
import {
  SessionHistoryModal,
  type SessionBulkDriveProgress,
} from '../components/SessionHistoryModal';
import type { DealtTarotCard } from '../components/TarotCardDeck';
import { useAuth } from '../context/AuthContext';
import {
  downloadOriginalFileFromDrive,
  DriveAuthExpiredError,
  DriveDuplicateEntryError,
  DriveForbiddenError,
  DriveNotFoundError,
  listUserSubfolders,
  saveAnalysisToDrive,
  uploadPdfReportToDrive,
} from '../lib/googleDrive';
import {
  getCachedDriveImage,
  isManagedCacheUrl,
  setCachedDriveImage,
} from '../lib/imageCache';
import { generateClinicalReportPdfBlob } from '../lib/pdfGenerator';
import {
  addSessionHistoryItem,
  clearSessionHistoryStore,
  getSessionHistory,
  isSessionManagedUrl,
  removeSessionHistoryItem,
  removeSessionWorkspace,
  updateSessionHistoryItem,
} from '../lib/sessionHistoryStore';
import {
  generateDefaultCaseCode,
  type AnalysisMode,
  type CXRClass,
  type InspectNavigationState,
  type ModelKey,
  type PredictResponse,
  type SessionHistoryItem,
  type UploadQueueItem,
} from '../types';

const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg']);
const ALLOWED_EXTENSIONS = /\.(png|jpe?g)$/i;
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;
const LAST_FOLDER_STORAGE_KEY = 'cxr_last_drive_folder_v1';

function loadLastFolderName(): string {
  try {
    return sessionStorage.getItem(LAST_FOLDER_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function saveLastFolderName(name: string): void {
  try {
    sessionStorage.setItem(LAST_FOLDER_STORAGE_KEY, name);
  } catch {
    // Ignore storage errors
  }
}

function formatTimeShort(date: Date): string {
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function computeSessionConfidence(response: PredictResponse): number | null {
  if (response.mode === 'single') {
    return response.result?.confidence ?? null;
  }
  if (response.consensus) {
    const agreed = response.consensus.agreed_class;
    if (agreed !== null) {
      const matching = response.results.filter((r) => r.predicted_class === agreed);
      if (matching.length > 0) {
        return (
          Math.round(
            (matching.reduce((sum, r) => sum + r.confidence, 0) / matching.length) * 100
          ) / 100
        );
      }
    }
    return response.consensus.highest_confidence_model.confidence;
  }
  return null;
}

export function AnalisisPage() {
  const { health, healthState } = useAppLayoutContext();
  const { user, accessToken, markTokenExpired, refreshSession } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageDimensions, setImageDimensions] = useState<{ width: number; height: number } | null>(
    null
  );
  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);
  const [activeQueueItemId, setActiveQueueItemId] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<BatchQueueProgress | null>(null);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);

  const [fileError, setFileError] = useState<string | null>(null);
  const [remoteImageError, setRemoteImageError] = useState<RemoteImageErrorState | null>(null);
  const [isLoadingRemoteImage, setIsLoadingRemoteImage] = useState(false);

  const [caseCode, setCaseCode] = useState<string>(() => generateDefaultCaseCode());
  const [notes, setNotes] = useState<string>('');
  const [activeGroundTruth, setActiveGroundTruth] = useState<CXRClass | null>(null);

  const [mode, setMode] = useState<AnalysisMode>('single');
  const [selectedModel, setSelectedModel] = useState<ModelKey>('mobilenetv2');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeckShuffling, setIsDeckShuffling] = useState(false);
  const [showCardSpread, setShowCardSpread] = useState(false);
  const [spreadInitialAllFlipped, setSpreadInitialAllFlipped] = useState(false);
  const [cardSpreadKey, setCardSpreadKey] = useState<string>('');
  const [latestRunEntries, setLatestRunEntries] = useState<SessionHistoryItem[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [isReconstructingGradCAM, setIsReconstructingGradCAM] = useState(false);
  const [predictionError, setPredictionError] = useState<PredictionErrorState | null>(null);
  const [predictionData, setPredictionData] = useState<PredictResponse | null>(null);

  const [driveSaveStatus, setDriveSaveStatus] = useState<DriveSaveStatus>('unsaved');
  const [driveSaveError, setDriveSaveError] = useState<string | null>(null);
  const [driveSaveAuthExpired, setDriveSaveAuthExpired] = useState<boolean>(false);
  const [activeRemoteDriveId, setActiveRemoteDriveId] = useState<string | null>(null);
  const [lastInspectRequest, setLastInspectRequest] = useState<InspectNavigationState | null>(null);

  // Save-to-Drive Folder Modal state (shared across ResultsPanel, PDF report, single session row, & bulk session save)
  type SaveModalTarget =
    | { kind: 'current'; allowDuplicate: boolean }
    | { kind: 'pdf-report' }
    | { kind: 'session-one'; item: SessionHistoryItem }
    | { kind: 'session-all'; items: SessionHistoryItem[] };

  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saveModalTarget, setSaveModalTarget] = useState<SaveModalTarget | null>(null);
  const [existingFolders, setExistingFolders] = useState<string[]>([]);
  const [isLoadingFolders, setIsLoadingFolders] = useState(false);
  const [lastUsedFolder, setLastUsedFolder] = useState<string>(loadLastFolderName);
  const [saveModalError, setSaveModalError] = useState<string | null>(null);
  const [isSavingPdfToDrive, setIsSavingPdfToDrive] = useState(false);
  const [pdfDriveNotice, setPdfDriveNotice] = useState<{
    type: 'success' | 'error';
    message: string;
    fileUrl?: string;
    folderUrl?: string;
    folderName?: string;
    isAuthExpired?: boolean;
  } | null>(null);

  // Session History (in-memory store preserved across routes & reopening supports Drive + PDF)
  const [sessionHistory, setSessionHistory] = useState<SessionHistoryItem[]>(() =>
    getSessionHistory()
  );
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [savingSessionItemId, setSavingSessionItemId] = useState<string | null>(null);
  const [bulkDriveProgress, setBulkDriveProgress] = useState<SessionBulkDriveProgress | null>(null);
  const [sessionDriveNotice, setSessionDriveNotice] = useState<{
    type: 'success' | 'error';
    message: string;
    isAuthExpired?: boolean;
    folderId?: string | null;
    folderName?: string | null;
  } | null>(null);

  const previewUrlRef = useRef<string | null>(null);
  previewUrlRef.current = previewUrl;
  const uploadQueueRef = useRef<UploadQueueItem[]>([]);
  uploadQueueRef.current = uploadQueue;
  const activeRunIdRef = useRef<number>(0);
  const batchStopRequestedRef = useRef<boolean>(false);

  const revokeIfSafe = useCallback((url: string | null) => {
    if (!url || !url.startsWith('blob:')) return;
    if (isManagedCacheUrl(url) || isSessionManagedUrl(url)) return;
    if (uploadQueueRef.current.some((q) => q.previewUrl === url)) return;
    URL.revokeObjectURL(url);
  }, []);

  useEffect(() => {
    return () => {
      // On unmount, only revoke standalone temporary URLs (session & cache URLs persist in memory)
      revokeIfSafe(previewUrlRef.current);
      for (const q of uploadQueueRef.current) {
        if (q.previewUrl.startsWith('blob:') && !isManagedCacheUrl(q.previewUrl) && !isSessionManagedUrl(q.previewUrl)) {
          URL.revokeObjectURL(q.previewUrl);
        }
      }
    };
  }, [revokeIfSafe]);

  const setLoadedFilePreview = useCallback(
    (file: File | null, prebuiltObjectUrl?: string | null) => {
      const nextUrl = prebuiltObjectUrl ?? (file ? URL.createObjectURL(file) : null);
      if (previewUrlRef.current && previewUrlRef.current !== nextUrl) {
        revokeIfSafe(previewUrlRef.current);
      }

      setSelectedFile(file);
      setPreviewUrl(nextUrl);
      setImageDimensions(null);
      setRemoteImageError(null);

      if (!nextUrl) return;

      const img = new Image();
      img.onload = () => {
        setImageDimensions({ width: img.naturalWidth, height: img.naturalHeight });
      };
      img.onerror = () => {
        setFileError('Berkas tidak dapat dimuat sebagai gambar yang valid.');
      };
      img.src = nextUrl;
    },
    [revokeIfSafe]
  );

  const pushToSessionHistory = useCallback(
    (params: {
      response: PredictResponse;
      fallbackName: string;
      entryCaseCode: string;
      entryNotes: string;
      originalFile: File | null;
      entryPreviewUrl: string | null;
      initialDriveStatus?: DriveSaveStatus;
      remoteDriveId?: string | null;
      sourceDriveFileId?: string | null;
      groundTruth?: CXRClass | null;
      savedFolderName?: string | null;
      savedFolderId?: string | null;
      workspaceId?: string;
      workspaceTitle?: string;
    }): SessionHistoryItem => {
      const {
        response,
        fallbackName,
        entryCaseCode,
        entryNotes,
        originalFile,
        entryPreviewUrl,
        initialDriveStatus = 'unsaved',
        remoteDriveId = null,
        sourceDriveFileId = null,
        groundTruth = null,
        savedFolderName = null,
        savedFolderId = null,
        workspaceId,
        workspaceTitle,
      } = params;

      const newEntryId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const normalizedCaseCode = entryCaseCode.trim() || generateDefaultCaseCode();
      const entry: SessionHistoryItem = {
        id: newEntryId,
        workspaceId: workspaceId || `ws-${newEntryId}`,
        workspaceTitle: workspaceTitle || normalizedCaseCode,
        createdAt: formatTimeShort(new Date()),
        filename: response.filename || fallbackName,
        caseCode: normalizedCaseCode,
        notes: entryNotes,
        mode: response.mode,
        modelKey: response.mode === 'single' ? (response.result?.model_key ?? selectedModel) : null,
        modelLabel:
          response.mode === 'compare'
            ? 'Komparasi 3 Model'
            : response.result?.model_name || selectedModel,
        predictedClass:
          response.mode === 'single'
            ? (response.result?.predicted_class ?? null)
            : (response.consensus?.agreed_class ?? null),
        confidence: computeSessionConfidence(response),
        response,
        originalFile,
        previewUrl: entryPreviewUrl,
        driveSaveStatus: initialDriveStatus,
        remoteDriveId,
        sourceDriveFileId,
        groundTruth,
        savedFolderName,
        savedFolderId,
      };

      const nextList = addSessionHistoryItem(entry);
      setSessionHistory([...nextList]);
      return entry;
    },
    [selectedModel]
  );

  const handleCaseCodeChange = (value: string) => {
    setCaseCode(value);
    if (activeHistoryId) {
      const next = updateSessionHistoryItem(activeHistoryId, { caseCode: value });
      setSessionHistory([...next]);
    }
  };

  const handleNotesChange = (value: string) => {
    setNotes(value);
    if (activeHistoryId) {
      const next = updateSessionHistoryItem(activeHistoryId, { notes: value });
      setSessionHistory([...next]);
    }
  };

  const persistToGoogleDrive = useCallback(
    async (
      file: File | null,
      response: PredictResponse,
      saveCaseCode: string,
      saveNotes: string,
      folderName: string,
      tokenOverride?: string | null,
      allowDuplicate = false
    ): Promise<boolean> => {
      const tokenToUse = tokenOverride ?? accessToken;
      if (!tokenToUse) {
        setDriveSaveStatus('error');
        setDriveSaveAuthExpired(true);
        const msg =
          'Sesi Google Drive telah kedaluwarsa. Klik Perbarui Sesi Google untuk melanjutkan penyimpanan.';
        setDriveSaveError(msg);
        setSaveModalError(msg);
        markTokenExpired();
        return false;
      }

      setDriveSaveStatus('saving');
      setDriveSaveError(null);
      setSaveModalError(null);
      setDriveSaveAuthExpired(false);
      try {
        let fileToUpload = file;
        if (!fileToUpload && activeRemoteDriveId) {
          const cached = getCachedDriveImage('default-dataset', activeRemoteDriveId);
          if (cached) {
            fileToUpload = cached.file;
          } else {
            fileToUpload = await fetchDriveProxyImageAsFile(
              activeRemoteDriveId,
              response.filename || `${saveCaseCode || 'cxr'}.png`,
              20_000,
              tokenToUse
            );
            setCachedDriveImage('default-dataset', activeRemoteDriveId, fileToUpload);
          }
        }
        if (!fileToUpload) {
          throw new Error('Berkas citra asli tidak tersedia untuk diunggah ke Google Drive.');
        }

        const saved = await saveAnalysisToDrive(tokenToUse, fileToUpload, response, {
          caseCode: saveCaseCode.trim() || generateDefaultCaseCode(),
          folderName,
          notes: saveNotes,
          groundTruth: activeGroundTruth ?? lastInspectRequest?.groundTruth ?? null,
          source: activeRemoteDriveId ? 'default_dataset' : 'upload',
          sourceDriveFileId: activeRemoteDriveId ?? lastInspectRequest?.sourceDriveFileId ?? null,
          allowDuplicate,
        });
        setCachedDriveImage('user-drive', saved.driveFileId, fileToUpload);
        const resolvedFolder = saved.folderName || folderName;
        setLastUsedFolder(resolvedFolder);
        saveLastFolderName(resolvedFolder);
        setExistingFolders((prev) =>
          prev.some((f) => f.toLowerCase() === resolvedFolder.toLowerCase())
            ? prev
            : [...prev, resolvedFolder].sort((a, b) => a.localeCompare(b, 'id'))
        );
        setDriveSaveStatus('saved');
        setSaveModalOpen(false);

        if (activeHistoryId) {
          const next = updateSessionHistoryItem(activeHistoryId, {
            driveSaveStatus: 'saved',
            savedFolderName: resolvedFolder,
            savedFolderId: saved.driveFolderId ?? null,
            caseCode: saveCaseCode.trim() || saved.caseCode,
            notes: saveNotes,
          });
          setSessionHistory([...next]);
        }

        return true;
      } catch (err) {
        if (err instanceof DriveDuplicateEntryError) {
          setDriveSaveStatus('already_in_drive');
          setDriveSaveError(null);
          setDriveSaveAuthExpired(false);
          setSaveModalOpen(false);
          if (activeHistoryId) {
            const next = updateSessionHistoryItem(activeHistoryId, {
              driveSaveStatus: 'already_in_drive',
              savedFolderName: err.existingItem.folderName ?? null,
              savedFolderId: err.existingItem.driveFolderId ?? null,
            });
            setSessionHistory([...next]);
          }
          return false;
        }
        if (err instanceof DriveAuthExpiredError) {
          markTokenExpired();
          setDriveSaveStatus('error');
          setDriveSaveAuthExpired(true);
          setDriveSaveError(err.message);
          setSaveModalError(err.message);
          setSaveModalOpen(false);
        } else {
          const msg =
            err instanceof Error ? err.message : 'Gagal menyimpan hasil ke Google Drive.';
          setDriveSaveStatus('error');
          setDriveSaveAuthExpired(false);
          setDriveSaveError(msg);
          setSaveModalError(msg);
        }
        return false;
      }
    },
    [
      accessToken,
      activeGroundTruth,
      activeHistoryId,
      activeRemoteDriveId,
      lastInspectRequest,
      markTokenExpired,
    ]
  );

  /**
   * Decoupled remote inspection runner (from /riwayat -> /analisis).
   */
  const executeInspectRequest = useCallback(
    async (navState: InspectNavigationState, tokenOverride?: string | null) => {
      const runId = ++activeRunIdRef.current;
      const targetMode: AnalysisMode = navState.preferredMode || 'compare';
      const targetModel: ModelKey = navState.preferredModel || 'mobilenetv2';
      const initialSaveStatus: DriveSaveStatus =
        navState.inspectSource === 'user-drive' || navState.alreadySavedInDrive
          ? 'already_in_drive'
          : 'unsaved';

      // Clear local upload queue when inspecting a remote Drive record
      for (const q of uploadQueueRef.current) {
        if (
          q.previewUrl.startsWith('blob:') &&
          !isManagedCacheUrl(q.previewUrl) &&
          !isSessionManagedUrl(q.previewUrl)
        ) {
          URL.revokeObjectURL(q.previewUrl);
        }
      }
      setUploadQueue([]);
      setActiveQueueItemId(null);
      setBatchProgress(null);
      setBatchNotice(null);
      setIsDeckShuffling(false);
      setShowCardSpread(false);
      setSpreadInitialAllFlipped(false);
      setLatestRunEntries([]);
      setActiveWorkspaceId(null);

      setLastInspectRequest(navState);
      setMode(targetMode);
      setSelectedModel(targetModel);
      setCaseCode(navState.caseCode || generateDefaultCaseCode());
      setNotes(navState.notes || '');
      setActiveGroundTruth(navState.groundTruth ?? null);
      setFileError(null);
      setRemoteImageError(null);
      setPredictionError(null);
      setDriveSaveStatus(initialSaveStatus);
      setDriveSaveError(null);
      setDriveSaveAuthExpired(false);

      if (navState.prefetchedSummary) {
        setPredictionData(navState.prefetchedSummary);
      } else {
        setPredictionData(null);
      }

      const cachedEntry = getCachedDriveImage(navState.inspectSource, navState.driveFileId);
      if (cachedEntry) {
        setLoadedFilePreview(cachedEntry.file, cachedEntry.objectUrl);
        setIsLoadingRemoteImage(false);
      } else {
        revokeIfSafe(previewUrlRef.current);
        setSelectedFile(null);
        setPreviewUrl(null);
        setImageDimensions(null);
        setIsLoadingRemoteImage(true);
      }

      setIsSubmitting(true);
      setIsReconstructingGradCAM(true);

      // ---------- CASE 1: DEFAULT DATASET ----------
      if (navState.inspectSource === 'default-dataset') {
        setActiveRemoteDriveId(navState.driveFileId);
        const tokenForProxy = tokenOverride ?? accessToken;
        let resolvedFile: File | null = cachedEntry?.file ?? null;
        let resolvedUrl: string | null = cachedEntry?.objectUrl ?? null;

        const imageTask = (async () => {
          if (cachedEntry) return;
          try {
            const origFile = await fetchDriveProxyImageAsFile(
              navState.driveFileId,
              navState.filename,
              20_000,
              tokenForProxy
            );
            if (activeRunIdRef.current !== runId) return;
            const cached = setCachedDriveImage('default-dataset', navState.driveFileId, origFile);
            resolvedFile = cached.file;
            resolvedUrl = cached.objectUrl;
            setLoadedFilePreview(cached.file, cached.objectUrl);
          } catch (err) {
            if (activeRunIdRef.current !== runId) return;
            const msg =
              err instanceof Error
                ? err.message
                : 'Gagal mengunduh citra asli dari server proxy.';
            setRemoteImageError({ message: msg, isAuthError: false });
          } finally {
            if (activeRunIdRef.current === runId) {
              setIsLoadingRemoteImage(false);
            }
          }
        })();

        let finalResponse: PredictResponse | null = null;
        const gradcamTask = (async () => {
          try {
            const response = await analyzeDriveFile(
              navState.driveFileId,
              targetMode,
              targetModel,
              navState.filename,
              tokenForProxy
            );
            if (activeRunIdRef.current !== runId) return;
            finalResponse = response;
            setPredictionData(response);
            setPredictionError(null);
          } catch (err) {
            if (activeRunIdRef.current !== runId) return;
            if (err instanceof ApiError) {
              setPredictionError({
                message: err.message,
                isValidation: err.status === 400,
              });
            } else {
              setPredictionError({
                message:
                  err instanceof Error
                    ? err.message
                    : 'Gagal menjalankan rekonstruksi Grad-CAM.',
                isValidation: false,
              });
            }
          } finally {
            if (activeRunIdRef.current === runId) {
              setIsReconstructingGradCAM(false);
              setIsSubmitting(false);
            }
          }
        })();

        await Promise.allSettled([imageTask, gradcamTask]);
        if (activeRunIdRef.current === runId && finalResponse) {
          const entry = pushToSessionHistory({
            response: finalResponse,
            fallbackName: navState.filename,
            entryCaseCode: navState.caseCode,
            entryNotes: navState.notes || '',
            originalFile: resolvedFile,
            entryPreviewUrl: resolvedUrl,
            initialDriveStatus: initialSaveStatus,
            remoteDriveId: navState.driveFileId,
            sourceDriveFileId: navState.driveFileId,
            groundTruth: navState.groundTruth ?? null,
            savedFolderName: navState.savedFolderName ?? null,
            savedFolderId: navState.savedFolderId ?? null,
          });
          setActiveHistoryId(entry.id);
        }
        return;
      }

      // ---------- CASE 2: USER HISTORY (PERSONAL GOOGLE DRIVE) ----------
      setActiveRemoteDriveId(null);
      let loadedFile: File | null = cachedEntry?.file ?? null;
      let loadedUrl: string | null = cachedEntry?.objectUrl ?? null;

      if (!loadedFile) {
        try {
          let tokenToUse = tokenOverride ?? accessToken;
          if (!tokenToUse) {
            tokenToUse = await refreshSession();
          }
          if (!tokenToUse) {
            throw new DriveAuthExpiredError();
          }

          try {
            loadedFile = await downloadOriginalFileFromDrive(
              tokenToUse,
              navState.driveFileId,
              navState.filename,
              20_000
            );
            const cached = setCachedDriveImage('user-drive', navState.driveFileId, loadedFile);
            loadedUrl = cached.objectUrl;
            if (activeRunIdRef.current !== runId) return;
            setLoadedFilePreview(cached.file, cached.objectUrl);
          } catch (driveErr) {
            if (driveErr instanceof DriveNotFoundError && navState.sourceDriveFileId) {
              loadedFile = await fetchDriveProxyImageAsFile(
                navState.sourceDriveFileId,
                navState.filename,
                20_000
              );
              const cached = setCachedDriveImage(
                'default-dataset',
                navState.sourceDriveFileId,
                loadedFile
              );
              loadedUrl = cached.objectUrl;
              if (activeRunIdRef.current !== runId) return;
              setLoadedFilePreview(cached.file, cached.objectUrl);
            } else {
              throw driveErr;
            }
          }
        } catch (err) {
          if (activeRunIdRef.current !== runId) return;
          const isAuth =
            err instanceof DriveAuthExpiredError || err instanceof DriveForbiddenError;
          if (err instanceof DriveAuthExpiredError) {
            markTokenExpired();
          }
          const msg =
            err instanceof Error
              ? err.message
              : 'Gagal mengunduh citra asli dari Google Drive.';
          setRemoteImageError({ message: msg, isAuthError: isAuth });
          setPredictionError({ message: msg, isValidation: false });
          setIsReconstructingGradCAM(false);
          setIsSubmitting(false);
          return;
        } finally {
          if (activeRunIdRef.current === runId) {
            setIsLoadingRemoteImage(false);
          }
        }
      }

      if (!loadedFile || activeRunIdRef.current !== runId) {
        if (activeRunIdRef.current === runId) {
          setIsReconstructingGradCAM(false);
          setIsSubmitting(false);
        }
        return;
      }

      try {
        const response = await runPrediction(loadedFile, targetMode, targetModel);
        if (activeRunIdRef.current !== runId) return;
        setPredictionData(response);
        setPredictionError(null);
        const entry = pushToSessionHistory({
          response,
          fallbackName: navState.filename,
          entryCaseCode: navState.caseCode,
          entryNotes: navState.notes || '',
          originalFile: loadedFile,
          entryPreviewUrl: loadedUrl,
          initialDriveStatus: initialSaveStatus,
          remoteDriveId: null,
          sourceDriveFileId: navState.sourceDriveFileId ?? null,
          groundTruth: navState.groundTruth ?? null,
          savedFolderName: navState.savedFolderName ?? null,
          savedFolderId: navState.savedFolderId ?? null,
        });
        setActiveHistoryId(entry.id);
      } catch (err) {
        if (activeRunIdRef.current !== runId) return;
        if (err instanceof ApiError) {
          setPredictionError({
            message: err.message,
            isValidation: err.status === 400,
          });
        } else {
          setPredictionError({
            message:
              err instanceof Error
                ? err.message
                : 'Gagal menjalankan rekonstruksi Grad-CAM.',
            isValidation: false,
          });
        }
      } finally {
        if (activeRunIdRef.current === runId) {
          setIsReconstructingGradCAM(false);
          setIsSubmitting(false);
        }
      }
    },
    [
      accessToken,
      markTokenExpired,
      refreshSession,
      revokeIfSafe,
      setLoadedFilePreview,
      pushToSessionHistory,
    ]
  );

  // Trigger inspection when navigating from /riwayat
  useEffect(() => {
    const navState = location.state as InspectNavigationState | null;
    if (!navState || !navState.inspectSource || !navState.driveFileId) {
      return;
    }

    navigate(location.pathname, { replace: true, state: null });
    void executeInspectRequest(navState);
  }, [location.state, location.pathname, navigate, executeInspectRequest]);

  /**
   * Multi-file handler: validates each individual file against format & 15 MB per-file limit,
   * adds valid files to the upload queue, and reports any skipped files cleanly.
   */
  const handleFilesSelect = (incomingFiles: File[]) => {
    if (incomingFiles.length === 0) return;

    activeRunIdRef.current += 1;
    setRemoteImageError(null);
    setPredictionError(null);
    setBatchNotice(null);
    setActiveRemoteDriveId(null);
    setLastInspectRequest(null);
    setActiveGroundTruth(null);
    setIsLoadingRemoteImage(false);
    setIsReconstructingGradCAM(false);

    const validFiles: File[] = [];
    const rejectedReasons: string[] = [];

    for (const file of incomingFiles) {
      const hasValidMime = file.type ? ALLOWED_MIME_TYPES.has(file.type.toLowerCase()) : false;
      const hasValidExt = ALLOWED_EXTENSIONS.test(file.name);

      if (!hasValidMime && !hasValidExt) {
        rejectedReasons.push(`${file.name} (format bukan PNG/JPG)`);
        continue;
      }
      if (file.size === 0) {
        rejectedReasons.push(`${file.name} (berkas kosong)`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        rejectedReasons.push(`${file.name} (> 15 MB)`);
        continue;
      }
      validFiles.push(file);
    }

    if (rejectedReasons.length > 0) {
      const preview = rejectedReasons.slice(0, 3).join(', ');
      const extra =
        rejectedReasons.length > 3 ? ` dan ${rejectedReasons.length - 3} berkas lainnya` : '';
      setFileError(
        `${rejectedReasons.length} berkas dilewati (batas 15 MB per file, format PNG/JPG): ${preview}${extra}.`
      );
    } else {
      setFileError(null);
    }

    if (validFiles.length === 0) {
      return;
    }

    // If current queue already completed (no pending items left), start a fresh queue;
    // otherwise append new files to the existing pending queue.
    const hasPendingExisting = uploadQueue.some((q) => q.status === 'pending');
    const baseQueue = hasPendingExisting ? uploadQueue : [];

    if (!hasPendingExisting) {
      for (const old of uploadQueue) {
        if (
          old.previewUrl.startsWith('blob:') &&
          !isManagedCacheUrl(old.previewUrl) &&
          !isSessionManagedUrl(old.previewUrl)
        ) {
          URL.revokeObjectURL(old.previewUrl);
        }
      }
    }

    const existingKeys = new Set(
      baseQueue.map((q) => `${q.file.name}::${q.file.size}::${q.file.lastModified}`)
    );
    const newItems: UploadQueueItem[] = [];

    for (const file of validFiles) {
      const key = `${file.name}::${file.size}::${file.lastModified}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      newItems.push({
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        status: 'pending',
      });
    }

    if (newItems.length === 0) return;

    const nextQueue = [...baseQueue, ...newItems];
    setUploadQueue(nextQueue);

    if (!hasPendingExisting) {
      const first = nextQueue[0];
      setActiveQueueItemId(first.id);
      setLoadedFilePreview(first.file, first.previewUrl);
      setPredictionData(null);
      setActiveHistoryId(null);
      setDriveSaveStatus('unsaved');
      setDriveSaveError(null);
      setDriveSaveAuthExpired(false);
      setCaseCode(generateDefaultCaseCode());
    }
  };

  const handleSelectQueueItem = (item: UploadQueueItem) => {
    setActiveQueueItemId(item.id);
    setLoadedFilePreview(item.file, item.previewUrl);

    // If this queue item already completed and has a session entry, jump straight to its full result
    if (item.sessionEntryId) {
      const entry = sessionHistory.find((s) => s.id === item.sessionEntryId);
      if (entry) {
        handleSelectHistoryItem(entry);
        return;
      }
    }

    if (item.status === 'error' && item.errorMessage) {
      setPredictionData(null);
      setPredictionError({
        message: `${item.file.name}: ${item.errorMessage}`,
        isValidation: item.errorMessage.toLowerCase().includes('berwarna'),
      });
    }
  };

  const handleRemoveQueueItem = (id: string) => {
    const target = uploadQueue.find((q) => q.id === id);
    const remaining = uploadQueue.filter((q) => q.id !== id);
    setUploadQueue(remaining);

    if (
      target &&
      target.previewUrl.startsWith('blob:') &&
      !isManagedCacheUrl(target.previewUrl) &&
      !isSessionManagedUrl(target.previewUrl)
    ) {
      URL.revokeObjectURL(target.previewUrl);
    }

    if (remaining.length === 0) {
      setActiveQueueItemId(null);
      setSelectedFile(null);
      setPreviewUrl(null);
      setImageDimensions(null);
      setPredictionData(null);
      setActiveHistoryId(null);
      setDriveSaveStatus('unsaved');
      return;
    }

    if (activeQueueItemId === id) {
      const nextActive = remaining[0];
      setActiveQueueItemId(nextActive.id);
      setLoadedFilePreview(nextActive.file, nextActive.previewUrl);
    }
  };

  const handleClearFile = () => {
    activeRunIdRef.current += 1;
    batchStopRequestedRef.current = true;

    for (const q of uploadQueue) {
      if (
        q.previewUrl.startsWith('blob:') &&
        !isManagedCacheUrl(q.previewUrl) &&
        !isSessionManagedUrl(q.previewUrl)
      ) {
        URL.revokeObjectURL(q.previewUrl);
      }
    }
    revokeIfSafe(previewUrl);

    setUploadQueue([]);
    setActiveQueueItemId(null);
    setBatchProgress(null);
    setBatchNotice(null);
    setSelectedFile(null);
    setPreviewUrl(null);
    setImageDimensions(null);
    setFileError(null);
    setRemoteImageError(null);
    setPredictionError(null);
    setPredictionData(null);
    setActiveHistoryId(null);
    setActiveRemoteDriveId(null);
    setLastInspectRequest(null);
    setActiveGroundTruth(null);
    setDriveSaveStatus('unsaved');
    setDriveSaveError(null);
    setDriveSaveAuthExpired(false);
    setIsLoadingRemoteImage(false);
    setIsReconstructingGradCAM(false);
    setIsDeckShuffling(false);
    setShowCardSpread(false);
    setSpreadInitialAllFlipped(false);
    setLatestRunEntries([]);
    setActiveWorkspaceId(null);
    setCaseCode(generateDefaultCaseCode());
    setNotes('');
  };

  const handleStopBatch = () => {
    batchStopRequestedRef.current = true;
  };

  /**
   * Sequential queue runner: processes 1 image at a time (e.g. 1..10),
   * immediately pushing every completed result into "Riwayat Sesi Ini" with its original File
   * so Google Drive save & PDF export work on every single session item.
   */
  const handleRunAnalysis = async () => {
    // Fallback for remote Drive re-run when uploadQueue is empty
    if (uploadQueue.length === 0) {
      if (!selectedFile && !activeRemoteDriveId) return;

      const runId = ++activeRunIdRef.current;
      const singleWorkspaceId = `ws-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const singleWorkspaceTitle = caseCode.trim() || selectedFile?.name || generateDefaultCaseCode();
      setIsSubmitting(true);
      setIsDeckShuffling(true);
      setShowCardSpread(false);
      setSpreadInitialAllFlipped(false);
      setLatestRunEntries([]);
      setIsReconstructingGradCAM(true);
      setPredictionError(null);
      setBatchNotice(null);
      setActiveHistoryId(null);
      setDriveSaveStatus('unsaved');
      setDriveSaveError(null);
      setDriveSaveAuthExpired(false);

      try {
        const response =
          activeRemoteDriveId && !selectedFile
            ? await analyzeDriveFile(activeRemoteDriveId, mode, selectedModel, undefined, accessToken)
            : await runPrediction(selectedFile!, mode, selectedModel);

        if (activeRunIdRef.current !== runId) return;
        setPredictionData(response);
        const entry = pushToSessionHistory({
          response,
          fallbackName: selectedFile?.name || 'citra_cxr.png',
          entryCaseCode: caseCode,
          entryNotes: notes,
          originalFile: selectedFile,
          entryPreviewUrl: previewUrl,
          initialDriveStatus: 'unsaved',
          remoteDriveId: activeRemoteDriveId,
          sourceDriveFileId: activeRemoteDriveId ?? lastInspectRequest?.sourceDriveFileId ?? null,
          groundTruth: activeGroundTruth,
          workspaceId: singleWorkspaceId,
          workspaceTitle: singleWorkspaceTitle,
        });
        setActiveHistoryId(entry.id);
        setActiveWorkspaceId(singleWorkspaceId);
        setLatestRunEntries([entry]);
        setSpreadInitialAllFlipped(false);
        setCardSpreadKey(String(Date.now()));
        setShowCardSpread(true);
      } catch (err) {
        if (activeRunIdRef.current !== runId) return;
        setPredictionData(null);
        if (err instanceof ApiError) {
          setPredictionError({
            message: err.message,
            isValidation: err.status === 400,
          });
        } else {
          setPredictionError({
            message:
              err instanceof Error
                ? err.message
                : 'Terjadi kesalahan saat menghubungi server inferensi.',
            isValidation: false,
          });
        }
      } finally {
        if (activeRunIdRef.current === runId) {
          setIsSubmitting(false);
          setIsDeckShuffling(false);
          setIsReconstructingGradCAM(false);
        }
      }
      return;
    }

    // Sequential queue execution for local uploaded file(s)
    const pendingItems = uploadQueue.filter((q) => q.status === 'pending');
    const itemsToRun = pendingItems.length > 0 ? pendingItems : uploadQueue;
    const isBatch = itemsToRun.length > 1;
    const rawBaseCode = caseCode.trim() || generateDefaultCaseCode();
    const baseCode = isBatch
      ? rawBaseCode.replace(/^(CXR-\d{8}-\d{3})(?:-\d{2,3})+$/i, '$1')
      : rawBaseCode;
    const padDigits = itemsToRun.length >= 100 ? 3 : 2;

    const runId = ++activeRunIdRef.current;
    const runWorkspaceId = `ws-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const runWorkspaceTitle = baseCode;
    batchStopRequestedRef.current = false;
    setIsSubmitting(true);
    setIsDeckShuffling(true);
    setShowCardSpread(false);
    setSpreadInitialAllFlipped(false);
    setLatestRunEntries([]);
    setIsReconstructingGradCAM(true);
    setPredictionError(null);
    setBatchNotice(null);
    setDriveSaveError(null);
    setDriveSaveAuthExpired(false);

    // If re-running an already finished queue, reset target statuses to pending
    if (pendingItems.length === 0) {
      setUploadQueue((prev) =>
        prev.map((q) => ({ ...q, status: 'pending', errorMessage: undefined }))
      );
    }

    let successCount = 0;
    let errorCount = 0;
    let lastErrorObj: PredictionErrorState | null = null;
    let stoppedEarly = false;
    const completedRunEntries: SessionHistoryItem[] = [];

    for (let i = 0; i < itemsToRun.length; i++) {
      if (activeRunIdRef.current !== runId) return;
      if (batchStopRequestedRef.current) {
        stoppedEarly = true;
        break;
      }

      const queueItem = itemsToRun[i];
      const itemCaseCode = isBatch
        ? `${baseCode}-${String(i + 1).padStart(padDigits, '0')}`
        : baseCode;

      setActiveQueueItemId(queueItem.id);
      setLoadedFilePreview(queueItem.file, queueItem.previewUrl);
      if (isBatch) {
        setBatchProgress({
          current: i + 1,
          total: itemsToRun.length,
          currentFilename: queueItem.file.name,
        });
      }

      setUploadQueue((prev) =>
        prev.map((q) =>
          q.id === queueItem.id
            ? { ...q, status: 'processing', caseCode: itemCaseCode, errorMessage: undefined }
            : q
        )
      );

      try {
        const response = await runPrediction(queueItem.file, mode, selectedModel);
        if (activeRunIdRef.current !== runId) return;

        const entry = pushToSessionHistory({
          response,
          fallbackName: queueItem.file.name,
          entryCaseCode: itemCaseCode,
          entryNotes: notes,
          originalFile: queueItem.file,
          entryPreviewUrl: queueItem.previewUrl,
          initialDriveStatus: 'unsaved',
          workspaceId: runWorkspaceId,
          workspaceTitle: runWorkspaceTitle,
        });

        successCount += 1;
        completedRunEntries.push(entry);
        setPredictionData(response);
        setPredictionError(null);
        setActiveHistoryId(entry.id);
        setCaseCode(itemCaseCode);
        setDriveSaveStatus('unsaved');
        setDriveSaveError(null);
        setDriveSaveAuthExpired(false);

        setUploadQueue((prev) =>
          prev.map((q) =>
            q.id === queueItem.id
              ? { ...q, status: 'done', caseCode: itemCaseCode, sessionEntryId: entry.id }
              : q
          )
        );
      } catch (err) {
        if (activeRunIdRef.current !== runId) return;
        errorCount += 1;
        const errState: PredictionErrorState =
          err instanceof ApiError
            ? { message: err.message, isValidation: err.status === 400 }
            : {
                message:
                  err instanceof Error
                    ? err.message
                    : 'Terjadi kesalahan saat menghubungi server inferensi.',
                isValidation: false,
              };
        lastErrorObj = errState;

        setUploadQueue((prev) =>
          prev.map((q) =>
            q.id === queueItem.id
              ? { ...q, status: 'error', caseCode: itemCaseCode, errorMessage: errState.message }
              : q
          )
        );

        if (!isBatch) {
          setPredictionData(null);
          setPredictionError(errState);
        }
      }
    }

    if (activeRunIdRef.current !== runId) return;

    setBatchProgress(null);
    setIsSubmitting(false);
    setIsDeckShuffling(false);
    setIsReconstructingGradCAM(false);

    if (completedRunEntries.length > 0) {
      setActiveWorkspaceId(runWorkspaceId);
      setLatestRunEntries(completedRunEntries);
      setSpreadInitialAllFlipped(false);
      setCardSpreadKey(String(Date.now()));
      setShowCardSpread(true);
    }

    if (isBatch) {
      if (successCount === 0 && lastErrorObj) {
        setPredictionData(null);
        setPredictionError(lastErrorObj);
      } else {
        const parts = [`${successCount} dari ${itemsToRun.length} citra selesai diproses dan masuk ke Riwayat Sesi Ini.`];
        if (errorCount > 0) {
          parts.push(`${errorCount} citra ditolak/gagal (arahkan kursor ke item bertanda merah di antrian untuk detail).`);
        }
        if (stoppedEarly) {
          parts.push('Sisa antrian dihentikan oleh pengguna.');
        }
        setBatchNotice(parts.join(' '));
      }
    }
  };

  const loadFoldersAndOpenModal = async (
    target: SaveModalTarget,
    tokenOverride?: string | null,
    origin: 'panel' | 'session-modal' = 'panel'
  ) => {
    const tokenToUse = tokenOverride ?? accessToken;
    if (!tokenToUse) {
      markTokenExpired();
      const msg =
        'Sesi Google Drive telah kedaluwarsa. Klik Perbarui Sesi Google untuk melanjutkan penyimpanan.';
      if (origin === 'session-modal') {
        setSessionDriveNotice({ type: 'error', message: msg, isAuthExpired: true });
      } else {
        setDriveSaveStatus('error');
        setDriveSaveAuthExpired(true);
        setDriveSaveError(msg);
      }
      return;
    }

    setSaveModalTarget(target);
    setSaveModalError(null);
    setSaveModalOpen(true);

    setIsLoadingFolders(true);
    try {
      const folders = await listUserSubfolders(tokenToUse);
      setExistingFolders(folders);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        markTokenExpired();
        setSaveModalOpen(false);
        setSaveModalTarget(null);
        if (origin === 'session-modal') {
          setSessionDriveNotice({ type: 'error', message: err.message, isAuthExpired: true });
        } else {
          setDriveSaveStatus('error');
          setDriveSaveAuthExpired(true);
          setDriveSaveError(err.message);
        }
      }
    } finally {
      setIsLoadingFolders(false);
    }
  };

  const openSaveFolderModal = async (tokenOverride?: string | null) => {
    if ((!selectedFile && !activeRemoteDriveId) || !predictionData) return;
    const allowDuplicate =
      driveSaveStatus === 'already_in_drive' && lastInspectRequest?.inspectSource === 'user-drive';
    await loadFoldersAndOpenModal({ kind: 'current', allowDuplicate }, tokenOverride, 'panel');
  };

  const openSavePdfModal = async (tokenOverride?: string | null) => {
    if (!predictionData) return;
    setPdfDriveNotice(null);
    await loadFoldersAndOpenModal({ kind: 'pdf-report' }, tokenOverride, 'panel');
  };

  const handleRenewAndSavePdf = async () => {
    const newToken = await refreshSession();
    if (newToken) {
      await openSavePdfModal(newToken);
    }
  };

  const handleOpenSaveOneFromSession = (item: SessionHistoryItem) => {
    if (!item.originalFile && !item.remoteDriveId) return;
    setSessionDriveNotice(null);
    void loadFoldersAndOpenModal({ kind: 'session-one', item }, undefined, 'session-modal');
  };

  const handleOpenSaveWorkspaceFromSession = (workspaceUnsavedItems: SessionHistoryItem[]) => {
    if (workspaceUnsavedItems.length === 0) return;
    setSessionDriveNotice(null);
    void loadFoldersAndOpenModal(
      { kind: 'session-all', items: workspaceUnsavedItems },
      undefined,
      'session-modal'
    );
  };

  const handleOpenSaveAllFromSession = () => {
    const unsavedItems = sessionHistory.filter(
      (item) =>
        item.driveSaveStatus !== 'saved' &&
        item.driveSaveStatus !== 'already_in_drive' &&
        Boolean(item.originalFile || item.remoteDriveId)
    );
    if (unsavedItems.length === 0) return;
    setSessionDriveNotice(null);
    void loadFoldersAndOpenModal(
      { kind: 'session-all', items: unsavedItems },
      undefined,
      'session-modal'
    );
  };

  const uploadSingleSessionEntryToDrive = async (
    item: SessionHistoryItem,
    folderName: string,
    tokenToUse: string
  ): Promise<{
    outcome: 'saved' | 'duplicate';
    resolvedFolder: string;
    resolvedFolderId: string | null;
  }> => {
    let fileToUpload: File | null = item.originalFile ?? null;
    if (!fileToUpload && item.remoteDriveId) {
      const cached = getCachedDriveImage('default-dataset', item.remoteDriveId);
      if (cached) {
        fileToUpload = cached.file;
      } else {
        fileToUpload = await fetchDriveProxyImageAsFile(
          item.remoteDriveId,
          item.filename || `${item.caseCode || 'cxr'}.png`,
          20_000,
          tokenToUse
        );
        setCachedDriveImage('default-dataset', item.remoteDriveId, fileToUpload);
      }
    }
    if (!fileToUpload) {
      throw new Error(`Berkas asli untuk ${item.caseCode || item.filename} tidak tersedia.`);
    }

    try {
      const saved = await saveAnalysisToDrive(tokenToUse, fileToUpload, item.response, {
        caseCode: item.caseCode.trim() || generateDefaultCaseCode(),
        folderName,
        notes: item.notes || '',
        groundTruth: item.groundTruth ?? null,
        source: item.remoteDriveId ? 'default_dataset' : 'upload',
        sourceDriveFileId: item.sourceDriveFileId ?? item.remoteDriveId ?? null,
        allowDuplicate: false,
      });

      setCachedDriveImage('user-drive', saved.driveFileId, fileToUpload);
      const resolvedFolder = saved.folderName || folderName;
      const resolvedFolderId = saved.driveFolderId ?? null;
      setLastUsedFolder(resolvedFolder);
      saveLastFolderName(resolvedFolder);
      setExistingFolders((prev) =>
        prev.some((f) => f.toLowerCase() === resolvedFolder.toLowerCase())
          ? prev
          : [...prev, resolvedFolder].sort((a, b) => a.localeCompare(b, 'id'))
      );

      const nextList = updateSessionHistoryItem(item.id, {
        driveSaveStatus: 'saved',
        savedFolderName: resolvedFolder,
        savedFolderId: resolvedFolderId,
      });
      setSessionHistory([...nextList]);
      if (activeHistoryId === item.id) {
        setDriveSaveStatus('saved');
        setDriveSaveError(null);
        setDriveSaveAuthExpired(false);
      }

      return { outcome: 'saved', resolvedFolder, resolvedFolderId };
    } catch (err) {
      if (err instanceof DriveDuplicateEntryError) {
        const existingFolderName = err.existingItem.folderName || folderName;
        const existingFolderId = err.existingItem.driveFolderId ?? null;
        const nextList = updateSessionHistoryItem(item.id, {
          driveSaveStatus: 'already_in_drive',
          savedFolderName: existingFolderName,
          savedFolderId: existingFolderId,
        });
        setSessionHistory([...nextList]);
        if (activeHistoryId === item.id) {
          setDriveSaveStatus('already_in_drive');
        }
        return {
          outcome: 'duplicate',
          resolvedFolder: existingFolderName,
          resolvedFolderId: existingFolderId,
        };
      }
      throw err;
    }
  };

  const handleConfirmSaveFolder = async (folderName: string, customFilename?: string) => {
    if (!saveModalTarget) return;

    // Case 1: Current active analysis from ResultsPanel
    if (saveModalTarget.kind === 'current') {
      if ((!selectedFile && !activeRemoteDriveId) || !predictionData) return;
      await persistToGoogleDrive(
        selectedFile,
        predictionData,
        caseCode,
        notes,
        folderName,
        undefined,
        saveModalTarget.allowDuplicate
      );
      return;
    }

    // Case 2: Generate A4 PDF report and upload directly to user-chosen Google Drive folder
    if (saveModalTarget.kind === 'pdf-report') {
      if (!predictionData) return;
      const tokenToUse = accessToken;
      if (!tokenToUse) {
        markTokenExpired();
        setSaveModalOpen(false);
        setSaveModalTarget(null);
        setPdfDriveNotice({
          type: 'error',
          message:
            'Sesi Google Drive telah kedaluwarsa. Klik Perbarui Sesi Google untuk menyimpan laporan PDF.',
          isAuthExpired: true,
        });
        return;
      }

      setIsSavingPdfToDrive(true);
      setSaveModalError(null);
      setPdfDriveNotice(null);
      try {
        const pdfBlob = generateClinicalReportPdfBlob({
          data: predictionData,
          caseCode,
          notes,
          operator: user,
        });
        const uploaded = await uploadPdfReportToDrive(
          tokenToUse,
          pdfBlob,
          customFilename || `Laporan-${caseCode || 'CXR'}`,
          folderName
        );
        setLastUsedFolder(uploaded.folderName);
        saveLastFolderName(uploaded.folderName);
        setExistingFolders((prev) =>
          prev.some((f) => f.toLowerCase() === uploaded.folderName.toLowerCase())
            ? prev
            : [...prev, uploaded.folderName].sort((a, b) => a.localeCompare(b, 'id'))
        );
        setSaveModalOpen(false);
        setSaveModalTarget(null);
        setPdfDriveNotice({
          type: 'success',
          message: `Laporan PDF "${uploaded.filename}" berhasil disimpan ke Drive Saya / ${uploaded.folderName}.`,
          fileUrl: uploaded.fileUrl,
          folderUrl: uploaded.folderUrl,
          folderName: uploaded.folderName,
        });
      } catch (err) {
        if (err instanceof DriveAuthExpiredError) {
          markTokenExpired();
          setSaveModalOpen(false);
          setSaveModalTarget(null);
          setPdfDriveNotice({
            type: 'error',
            message: err.message,
            isAuthExpired: true,
          });
        } else {
          setSaveModalError(
            err instanceof Error
              ? err.message
              : 'Gagal mengunggah laporan PDF ke Google Drive.'
          );
        }
      } finally {
        setIsSavingPdfToDrive(false);
      }
      return;
    }

    const tokenToUse = accessToken;
    if (!tokenToUse) {
      markTokenExpired();
      setSaveModalOpen(false);
      setSaveModalTarget(null);
      setSessionDriveNotice({
        type: 'error',
        message:
          'Sesi Google Drive telah kedaluwarsa. Klik Perbarui Sesi Google untuk melanjutkan penyimpanan.',
        isAuthExpired: true,
      });
      return;
    }

    // Close folder picker immediately so live progress shows cleanly inside SessionHistoryModal
    setSaveModalOpen(false);

    // Case 2: Save 1 specific session row from SessionHistoryModal
    if (saveModalTarget.kind === 'session-one') {
      const targetItem = saveModalTarget.item;
      setSavingSessionItemId(targetItem.id);
      setSessionDriveNotice(null);
      try {
        const { outcome, resolvedFolder, resolvedFolderId } = await uploadSingleSessionEntryToDrive(
          targetItem,
          folderName,
          tokenToUse
        );
        setSessionDriveNotice({
          type: 'success',
          message:
            outcome === 'saved'
              ? `${targetItem.caseCode || targetItem.filename} berhasil disimpan ke Drive Saya / ${resolvedFolder}.`
              : `${targetItem.caseCode || targetItem.filename} sudah tersimpan di Google Drive sebelumnya.`,
          folderId: resolvedFolderId,
          folderName: resolvedFolder,
        });
      } catch (err) {
        if (err instanceof DriveAuthExpiredError) {
          markTokenExpired();
          setSessionDriveNotice({ type: 'error', message: err.message, isAuthExpired: true });
        } else {
          setSessionDriveNotice({
            type: 'error',
            message:
              err instanceof Error ? err.message : 'Gagal menyimpan sesi ini ke Google Drive.',
          });
        }
      } finally {
        setSavingSessionItemId(null);
        setSaveModalTarget(null);
      }
      return;
    }

    // Case 3: Save ALL unsaved session rows sequentially 1-by-1 (avoids history.json race conditions)
    if (saveModalTarget.kind === 'session-all') {
      const queueToSave = saveModalTarget.items;
      setSessionDriveNotice(null);
      let savedCount = 0;
      let duplicateCount = 0;
      let failedCount = 0;
      let resolvedFolderFinal = folderName;
      let resolvedFolderIdFinal: string | null = null;
      let authExpiredMsg: string | null = null;

      for (let i = 0; i < queueToSave.length; i++) {
        const item = queueToSave[i];
        setSavingSessionItemId(item.id);
        setBulkDriveProgress({
          current: i + 1,
          total: queueToSave.length,
          currentLabel: `${item.caseCode || item.filename} (${item.filename})`,
        });

        try {
          const { outcome, resolvedFolder, resolvedFolderId } =
            await uploadSingleSessionEntryToDrive(item, folderName, tokenToUse);
          resolvedFolderFinal = resolvedFolder;
          if (resolvedFolderId) {
            resolvedFolderIdFinal = resolvedFolderId;
          }
          if (outcome === 'saved') savedCount += 1;
          else duplicateCount += 1;
        } catch (err) {
          if (err instanceof DriveAuthExpiredError) {
            markTokenExpired();
            authExpiredMsg = err.message;
            break;
          }
          failedCount += 1;
        }
      }

      setSavingSessionItemId(null);
      setBulkDriveProgress(null);
      setSaveModalTarget(null);

      if (authExpiredMsg) {
        setSessionDriveNotice({
          type: 'error',
          message: `${savedCount} citra tersimpan sebelum sesi Google kedaluwarsa. Klik Perbarui Sesi Google untuk melanjutkan sisanya.`,
          isAuthExpired: true,
        });
      } else if (failedCount > 0 && savedCount === 0) {
        setSessionDriveNotice({
          type: 'error',
          message: `Gagal menyimpan ${failedCount} citra ke Google Drive. Periksa koneksi lalu coba ulang.`,
        });
      } else {
        const summaryParts: string[] = [];
        if (savedCount > 0) {
          summaryParts.push(
            `${savedCount} citra berhasil disimpan ke Drive Saya / ${resolvedFolderFinal}.`
          );
        }
        if (duplicateCount > 0) {
          summaryParts.push(`${duplicateCount} citra sudah tersimpan sebelumnya.`);
        }
        if (failedCount > 0) {
          summaryParts.push(`${failedCount} citra gagal diunggah.`);
        }
        setSessionDriveNotice({
          type: failedCount > 0 ? 'error' : 'success',
          message: summaryParts.join(' '),
          folderId: resolvedFolderIdFinal,
          folderName: resolvedFolderFinal,
        });
      }
    }
  };

  const handleRenewAndSaveToDrive = async () => {
    if ((!selectedFile && !activeRemoteDriveId) || !predictionData) return;
    const newToken = await refreshSession();
    if (newToken) {
      setDriveSaveAuthExpired(false);
      setDriveSaveError(null);
      await openSaveFolderModal(newToken);
    }
  };

  const handleRenewFromSessionModal = async () => {
    const newToken = await refreshSession();
    if (newToken) {
      setSessionDriveNotice(null);
    }
  };

  const handleRetryInspect = () => {
    if (lastInspectRequest) {
      void executeInspectRequest(lastInspectRequest);
    }
  };

  const handleRenewAndRetryInspect = async () => {
    const newToken = await refreshSession();
    if (newToken && lastInspectRequest) {
      void executeInspectRequest(lastInspectRequest, newToken);
    }
  };

  /**
   * Reopen any item from Session History popup with FULL state restored:
   * - originalFile & remoteDriveId -> Google Drive save stays 100% functional
   * - full response (Grad-CAM + probabilities + consensus) + caseCode + notes -> A4 PDF print stays 100% functional
   */
  const handleSelectHistoryItem = (item: SessionHistoryItem) => {
    setPredictionError(null);
    setRemoteImageError(null);
    setBatchNotice(null);
    setIsDeckShuffling(false);
    setShowCardSpread(false);
    setPredictionData(item.response);
    setActiveHistoryId(item.id);
    const wsId = item.workspaceId || item.id;
    setActiveWorkspaceId(wsId);
    const wsEntries = [...sessionHistory]
      .filter((s) => (s.workspaceId || s.id) === wsId)
      .reverse();
    if (wsEntries.length > 0) {
      setLatestRunEntries(wsEntries);
    }
    setCaseCode(item.caseCode || generateDefaultCaseCode());
    setNotes(item.notes || '');
    setMode(item.mode);
    if (item.modelKey) {
      setSelectedModel(item.modelKey);
    }
    setActiveGroundTruth(item.groundTruth ?? null);
    setActiveRemoteDriveId(item.remoteDriveId ?? null);
    setDriveSaveStatus(item.driveSaveStatus ?? 'unsaved');
    setDriveSaveError(null);
    setDriveSaveAuthExpired(false);

    const restoredPreview =
      item.previewUrl ||
      (item.response.original_image_base64
        ? `data:image/png;base64,${item.response.original_image_base64}`
        : null);

    setSelectedFile(item.originalFile ?? null);
    setPreviewUrl(restoredPreview);
    setImageDimensions(item.response.original_dimensions ?? null);

    // Highlight matching queue item if it is still in uploadQueue
    const matchedQueue = uploadQueue.find((q) => q.sessionEntryId === item.id);
    setActiveQueueItemId(matchedQueue ? matchedQueue.id : null);
  };

  /**
   * Reopen an entire Workspace from "Riwayat Sesi Ini" at once:
   * - Restores ALL photos of that workspace into uploadQueue (left stacked deck + Antrian Unggahan)
   * - Restores ALL entries into the Tarot Card Spread (already revealed so all photos are immediately visible)
   * - Keeps Drive Save & A4 PDF export 100% functional on every single photo
   */
  const handleSelectWorkspace = (workspaceItems: SessionHistoryItem[]) => {
    if (workspaceItems.length === 0) return;

    const first = workspaceItems[0];
    const wsId = first.workspaceId || first.id;

    // Release any old non-session-managed queue preview URLs before replacing the queue
    for (const old of uploadQueueRef.current) {
      if (
        old.previewUrl.startsWith('blob:') &&
        !isManagedCacheUrl(old.previewUrl) &&
        !isSessionManagedUrl(old.previewUrl)
      ) {
        URL.revokeObjectURL(old.previewUrl);
      }
    }

    const restoredQueue: UploadQueueItem[] = workspaceItems
      .filter((entry): entry is SessionHistoryItem & { originalFile: File } =>
        Boolean(entry.originalFile)
      )
      .map((entry) => {
        const preview =
          entry.previewUrl ||
          (entry.response.original_image_base64
            ? entry.response.original_image_base64.startsWith('data:')
              ? entry.response.original_image_base64
              : `data:image/png;base64,${entry.response.original_image_base64}`
            : '');
        return {
          id: `restored-${entry.id}`,
          file: entry.originalFile,
          previewUrl: preview,
          status: 'done',
          caseCode: entry.caseCode,
          sessionEntryId: entry.id,
        };
      });

    setUploadQueue(restoredQueue);
    setActiveQueueItemId(restoredQueue[0]?.id ?? null);
    setBatchProgress(null);
    setBatchNotice(null);
    setPredictionError(null);
    setRemoteImageError(null);
    setIsDeckShuffling(false);

    setPredictionData(first.response);
    setActiveHistoryId(first.id);
    setActiveWorkspaceId(wsId);
    setCaseCode(first.caseCode || generateDefaultCaseCode());
    setNotes(first.notes || '');
    setMode(first.mode);
    if (first.modelKey) {
      setSelectedModel(first.modelKey);
    }
    setActiveGroundTruth(first.groundTruth ?? null);
    setActiveRemoteDriveId(first.remoteDriveId ?? null);
    setDriveSaveStatus(first.driveSaveStatus ?? 'unsaved');
    setDriveSaveError(null);
    setDriveSaveAuthExpired(false);

    const firstPreview =
      first.previewUrl ||
      (first.response.original_image_base64
        ? first.response.original_image_base64.startsWith('data:')
          ? first.response.original_image_base64
          : `data:image/png;base64,${first.response.original_image_base64}`
        : null);

    setSelectedFile(first.originalFile ?? null);
    setPreviewUrl(firstPreview);
    setImageDimensions(first.response.original_dimensions ?? null);
    setLatestRunEntries(workspaceItems);

    if (workspaceItems.length > 1) {
      setSpreadInitialAllFlipped(true);
      setCardSpreadKey(`ws-open-${wsId}-${Date.now()}`);
      setShowCardSpread(true);
    } else {
      setSpreadInitialAllFlipped(false);
      setShowCardSpread(false);
    }
  };

  const handleInspectFromCard = (card: DealtTarotCard) => {
    if (card.sessionEntry) {
      handleSelectHistoryItem(card.sessionEntry);
      return;
    }
    setShowCardSpread(false);
  };

  const handleDeleteOneHistory = (id: string) => {
    const next = removeSessionHistoryItem(id);
    setSessionHistory([...next]);
    setLatestRunEntries((prev) => prev.filter((e) => e.id !== id));
    if (activeHistoryId === id) {
      setActiveHistoryId(null);
    }
  };

  const handleDeleteWorkspace = (workspaceId: string) => {
    const next = removeSessionWorkspace(workspaceId);
    setSessionHistory([...next]);
    setLatestRunEntries((prev) => prev.filter((e) => (e.workspaceId || e.id) !== workspaceId));
    if (activeWorkspaceId === workspaceId) {
      setActiveWorkspaceId(null);
      setActiveHistoryId(null);
      setShowCardSpread(false);
    }
  };

  const handleClearHistory = () => {
    const next = clearSessionHistoryStore();
    setSessionHistory([...next]);
    setActiveHistoryId(null);
    setActiveWorkspaceId(null);
    setLatestRunEntries([]);
  };

  const sessionWorkspaceCount = new Set(
    sessionHistory.map((item) => item.workspaceId || item.id)
  ).size;

  const syncedDealtEntries = latestRunEntries
    .map((entry) => sessionHistory.find((s) => s.id === entry.id) ?? entry)
    .filter((entry) => sessionHistory.some((s) => s.id === entry.id));

  // Build quick < > image navigation for Audit Visual Grad-CAM Interaktif:
  // Prefer completed uploadQueue items in natural 01..N order when active result belongs to the queue;
  // otherwise cycle across all analyzed items in the current session (oldest -> newest).
  const completedQueueEntries: SessionHistoryItem[] = uploadQueue
    .map((q) =>
      q.sessionEntryId ? sessionHistory.find((s) => s.id === q.sessionEntryId) : undefined
    )
    .filter((entry): entry is SessionHistoryItem => Boolean(entry));

  const useQueueOrder =
    completedQueueEntries.length > 1 &&
    activeHistoryId !== null &&
    completedQueueEntries.some((entry) => entry.id === activeHistoryId);

  const navigableSessionEntries: SessionHistoryItem[] = useQueueOrder
    ? completedQueueEntries
    : [...sessionHistory].reverse();

  const activeNavIndex =
    activeHistoryId !== null
      ? navigableSessionEntries.findIndex((entry) => entry.id === activeHistoryId)
      : -1;

  const imageNavigation: ViewerImageNavigation | undefined =
    navigableSessionEntries.length > 1 && activeNavIndex >= 0 && !isSubmitting
      ? {
          currentIndex: activeNavIndex,
          total: navigableSessionEntries.length,
          currentLabel: navigableSessionEntries[activeNavIndex].filename,
          currentCaseCode: navigableSessionEntries[activeNavIndex].caseCode,
          prevLabel:
            navigableSessionEntries[
              (activeNavIndex - 1 + navigableSessionEntries.length) %
                navigableSessionEntries.length
            ].filename,
          nextLabel:
            navigableSessionEntries[(activeNavIndex + 1) % navigableSessionEntries.length]
              .filename,
          onPrev: () => {
            const prevIdx =
              (activeNavIndex - 1 + navigableSessionEntries.length) %
              navigableSessionEntries.length;
            handleSelectHistoryItem(navigableSessionEntries[prevIdx]);
          },
          onNext: () => {
            const nextIdx = (activeNavIndex + 1) % navigableSessionEntries.length;
            handleSelectHistoryItem(navigableSessionEntries[nextIdx]);
          },
        }
      : undefined;

  return (
    <>
      <div className="print:hidden grid grid-cols-1 gap-4 lg:grid-cols-[364px_minmax(0,1fr)] lg:items-stretch">
        <InputPanel
          selectedFile={selectedFile}
          previewUrl={previewUrl}
          imageDimensions={imageDimensions}
          uploadQueue={uploadQueue}
          activeQueueItemId={activeQueueItemId}
          batchProgress={batchProgress}
          fileError={fileError}
          remoteImageError={remoteImageError}
          caseCode={caseCode}
          notes={notes}
          mode={mode}
          selectedModel={selectedModel}
          health={health}
          backendOffline={healthState === 'offline'}
          isSubmitting={isSubmitting}
          isLoadingRemoteImage={isLoadingRemoteImage}
          sessionHistoryCount={sessionWorkspaceCount}
          onFilesSelect={handleFilesSelect}
          onSelectQueueItem={handleSelectQueueItem}
          onRemoveQueueItem={handleRemoveQueueItem}
          onClearFile={handleClearFile}
          onCaseCodeChange={handleCaseCodeChange}
          onNotesChange={handleNotesChange}
          onModeChange={setMode}
          onModelChange={setSelectedModel}
          onRunAnalysis={() => void handleRunAnalysis()}
          onStopBatch={handleStopBatch}
          onRetryRemoteInspect={lastInspectRequest ? handleRetryInspect : undefined}
          onRenewGoogleSession={() => void handleRenewAndRetryInspect()}
          onOpenSessionHistory={() => setHistoryModalOpen(true)}
        />

        <div className="min-w-0 flex flex-col gap-3">
          {batchNotice && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#2b5945]/50 bg-[#f3eee2] px-4 py-2.5 text-xs text-[#16242d] dark:border-[#5bf4e6]/55/55 dark:bg-[#15232d] dark:text-[#edf3f5]"
            >
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#2b5945] dark:bg-[#5bf4e6]" />
                <span>{batchNotice}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHistoryModalOpen(true)}
                  className="rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-2.5 py-1 text-[11px] font-medium text-[#16242d] transition-colors hover:bg-[#f3eee2] dark:border-[#c8a86b]/40 dark:bg-transparent dark:text-[#edf3f5] dark:hover:bg-white/10"
                >
                  Lihat Riwayat Sesi ({sessionWorkspaceCount})
                </button>
                <button
                  type="button"
                  onClick={() => setBatchNotice(null)}
                  className="rounded-[4px] px-2 py-1 text-[11px] text-[#596870] transition-colors hover:bg-white hover:text-[#16242d] dark:text-[#8fa3ad] dark:hover:bg-white/10 dark:hover:text-white"
                >
                  Tutup
                </button>
              </div>
            </div>
          )}

          {pdfDriveNotice && (
            <div
              role={pdfDriveNotice.type === 'error' ? 'alert' : 'status'}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-[2px] border px-4 py-2.5 text-xs ${
                pdfDriveNotice.type === 'success'
                  ? 'border-[#2b5945]/50 bg-[#f3eee2] text-[#16242d] dark:border-[#5bf4e6]/55 dark:bg-[#15232d] dark:text-[#edf3f5]'
                  : 'border-[#ff4136]/60 bg-[#f3eee2] text-[#ff4136] dark:border-[#ff5c52]/60 dark:bg-[#23161a] dark:text-[#ff7870]'
              }`}
            >
              <div className="flex items-center gap-2">
                <FileText
                  className={`h-4 w-4 shrink-0 ${
                    pdfDriveNotice.type === 'success'
                      ? 'text-[#2b5945] dark:text-[#5bf4e6]'
                      : 'text-[#ff4136]'
                  }`}
                  strokeWidth={1.75}
                />
                <span>{pdfDriveNotice.message}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {pdfDriveNotice.fileUrl && (
                  <a
                    href={pdfDriveNotice.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[28px] items-center gap-1 whitespace-nowrap rounded-[4px] bg-[#162731] px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#1f3745] dark:bg-[#e9dfc8] dark:text-[#101d25] dark:hover:bg-white"
                  >
                    <span>Buka PDF di Drive</span>
                    <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
                  </a>
                )}
                {pdfDriveNotice.folderUrl && (
                  <a
                    href={pdfDriveNotice.folderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[28px] items-center gap-1 whitespace-nowrap rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-2.5 py-1 text-[11px] font-medium text-[#16242d] transition-colors hover:bg-[#f3eee2] dark:border-[#c8a86b]/40 dark:bg-transparent dark:text-[#edf3f5] dark:hover:bg-white/10"
                  >
                    <Folder className="h-3 w-3" strokeWidth={1.75} />
                    <span>{pdfDriveNotice.folderName || 'Buka Folder'}</span>
                    <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
                  </a>
                )}
                {pdfDriveNotice.isAuthExpired && (
                  <button
                    type="button"
                    onClick={() => void handleRenewAndSavePdf()}
                    className="inline-flex min-h-[28px] items-center gap-1 rounded-[4px] bg-[#162731] px-2.5 py-1 text-[11px] font-medium text-white dark:bg-[#e9dfc8] dark:text-[#101d25]"
                  >
                    <KeyRound className="h-3 w-3" strokeWidth={1.75} />
                    <span>Perbarui Sesi Google</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPdfDriveNotice(null)}
                  aria-label="Tutup notifikasi PDF"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[#596870] hover:bg-black/5 dark:text-[#8fa3ad] dark:hover:bg-white/10"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          )}

          <ResultsPanel
            data={predictionData}
            caseCode={caseCode}
            previewUrl={previewUrl}
            isSubmitting={isSubmitting}
            isDeckShuffling={isDeckShuffling}
            batchProgress={batchProgress}
            deckCount={Math.max(1, uploadQueue.length)}
            dealtEntries={syncedDealtEntries}
            showCardSpread={showCardSpread}
            cardSpreadKey={cardSpreadKey}
            cardSpreadInitialAllFlipped={spreadInitialAllFlipped}
            canReopenCardSpread={syncedDealtEntries.length > 0 || Boolean(predictionData)}
            isReconstructingGradCAM={isReconstructingGradCAM}
            canSaveToDrive={Boolean(
              (selectedFile || activeRemoteDriveId) && predictionData && !isSubmitting
            )}
            mode={mode}
            error={predictionError}
            driveSaveStatus={driveSaveStatus}
            driveSaveError={driveSaveError}
            driveSaveAuthExpired={driveSaveAuthExpired}
            onSaveToDrive={
              driveSaveStatus === 'already_in_drive' &&
              lastInspectRequest?.inspectSource === 'default-dataset'
                ? undefined
                : () => void openSaveFolderModal()
            }
            onSavePdfToDrive={predictionData ? () => void openSavePdfModal() : undefined}
            isSavingPdfToDrive={isSavingPdfToDrive}
            onRenewAndSaveToDrive={() => void handleRenewAndSaveToDrive()}
            onRetryInspect={lastInspectRequest ? handleRetryInspect : undefined}
            onInspectFromCard={handleInspectFromCard}
            onExitCardSpread={() => setShowCardSpread(false)}
            onOpenCardSpread={() => {
              setSpreadInitialAllFlipped(true);
              setCardSpreadKey(`reopen-${Date.now()}`);
              setShowCardSpread(true);
            }}
            imageNavigation={imageNavigation}
          />
        </div>
      </div>

      {/* Session History Popup Modal (Grouped per Workspace) */}
      <SessionHistoryModal
        open={historyModalOpen}
        items={sessionHistory}
        activeHistoryId={activeHistoryId}
        activeWorkspaceId={activeWorkspaceId}
        savingItemId={savingSessionItemId}
        bulkDriveProgress={bulkDriveProgress}
        driveNotice={sessionDriveNotice}
        suppressEscape={saveModalOpen}
        onSelect={handleSelectHistoryItem}
        onSelectWorkspace={handleSelectWorkspace}
        onSaveOneToDrive={handleOpenSaveOneFromSession}
        onSaveWorkspaceToDrive={handleOpenSaveWorkspaceFromSession}
        onSaveAllToDrive={handleOpenSaveAllFromSession}
        onRenewGoogleSession={() => void handleRenewFromSessionModal()}
        onDismissDriveNotice={() => setSessionDriveNotice(null)}
        onDeleteOne={handleDeleteOneHistory}
        onDeleteWorkspace={handleDeleteWorkspace}
        onClearAll={handleClearHistory}
        onClose={() => {
          setHistoryModalOpen(false);
          setSessionDriveNotice(null);
        }}
      />

      {/* Save-to-Drive Folder (and optional PDF Filename) Picker Modal */}
      <SaveToDriveModal
        open={saveModalOpen}
        title={
          saveModalTarget?.kind === 'pdf-report'
            ? 'Simpan Laporan PDF ke Google Drive'
            : saveModalTarget?.kind === 'session-all'
              ? 'Simpan Semua Sesi ke Folder Google Drive'
              : saveModalTarget?.kind === 'session-one'
                ? 'Simpan Sesi ke Folder Google Drive'
                : 'Simpan Analisis ke Folder Google Drive'
        }
        subtitle={
          saveModalTarget?.kind === 'pdf-report'
            ? 'Pilih folder (sama dengan folder Histori Saya) dan beri nama berkas PDF'
            : saveModalTarget?.kind === 'session-all'
              ? `${saveModalTarget.items.length} citra belum tersimpan akan diunggah berurutan ke folder ini`
              : saveModalTarget?.kind === 'session-one'
                ? `${saveModalTarget.item.caseCode || 'Kasus'} · ${saveModalTarget.item.filename}`
                : `${caseCode || 'Kasus Baru'} · ${predictionData?.filename || selectedFile?.name || ''}`
        }
        existingFolders={existingFolders}
        isLoadingFolders={isLoadingFolders}
        isSubmitting={
          (saveModalTarget?.kind === 'current' && driveSaveStatus === 'saving') ||
          (saveModalTarget?.kind === 'pdf-report' && isSavingPdfToDrive)
        }
        errorMessage={saveModalError}
        initialFolderName={
          sessionHistory.find((s) => s.id === activeHistoryId)?.savedFolderName || lastUsedFolder
        }
        showFilenameInput={saveModalTarget?.kind === 'pdf-report'}
        initialFilename={
          saveModalTarget?.kind === 'pdf-report'
            ? `Laporan-${caseCode || 'CXR'}`
            : ''
        }
        filenameExtension=".pdf"
        confirmLabel={
          saveModalTarget?.kind === 'pdf-report'
            ? 'Buat PDF & Simpan ke Drive'
            : 'Buat/Pilih & Simpan ke Drive'
        }
        onConfirm={(folderName, filename) => void handleConfirmSaveFolder(folderName, filename)}
        onClose={() => {
          setSaveModalOpen(false);
          setSaveModalTarget(null);
        }}
      />

      {/* Dedicated A4 Portrait Print/PDF Report */}
      <PrintableReport
        data={predictionData}
        caseCode={caseCode}
        notes={notes}
        operator={user}
      />
    </>
  );
}
