export type CXRClass = 'Normal' | 'Pneumonia' | 'Tuberkulosis';

export type ModelKey = 'mobilenetv2' | 'resnet50' | 'vgg16';

export type AnalysisMode = 'single' | 'compare';

export type ThemeMode = 'light' | 'dark';

export interface GoogleUserProfile {
  sub: string;
  name: string;
  email: string;
  picture?: string;
}

export interface HealthModelInfo {
  loaded: boolean;
  display_name: string;
  paradigm: string;
  weight_file: string;
  target_layer: string;
  size_mb: number | null;
  num_parameters?: number;
  num_parameters_millions?: number;
  error?: string;
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  device: string;
  cuda_available: boolean;
  classes: CXRClass[];
  loaded_models_count: number;
  total_models_count: number;
  models: Record<string, HealthModelInfo>;
}

export interface LaymanSummary {
  title: string;
  explanation: string;
  confidence_note: string;
  next_step: string;
  text: string;
}

export interface ModelPrediction {
  model_key: ModelKey;
  model_name: string;
  paradigm: string;
  target_layer: string;
  predicted_class: CXRClass;
  predicted_index: number;
  confidence: number;
  probabilities: Record<CXRClass, number>;
  latency_ms: number;
  model_size_mb: number;
  num_parameters: number;
  num_parameters_millions: number;
  original_image_base64: string;
  gradcam_overlay_base64: string;
  gradcam_heatmap_base64: string;
  layman_summary: LaymanSummary;
}

export type LightweightModelResult = Omit<
  ModelPrediction,
  'original_image_base64' | 'gradcam_overlay_base64' | 'gradcam_heatmap_base64'
>;

export interface ConsensusInfo {
  status: 'unanimous' | 'majority' | 'divergent';
  is_unanimous: boolean;
  agreed_class: CXRClass | null;
  agreement_count: number;
  total_models: number;
  votes: Record<string, number>;
  summary: string;
  fastest_model: {
    model_key: string;
    model_name: string;
    latency_ms: number;
  };
  highest_confidence_model: {
    model_key: string;
    model_name: string;
    confidence: number;
    predicted_class: CXRClass;
  };
  layman_summary: LaymanSummary;
}

export interface PredictResponse {
  mode: AnalysisMode;
  device: string;
  filename: string | null;
  original_dimensions: {
    width: number;
    height: number;
  };
  original_image_base64: string;
  result: ModelPrediction | null;
  results: ModelPrediction[];
  consensus: ConsensusInfo | null;
  warnings?: string[];
  disclaimer: string;
}

export type QueueItemStatus = 'pending' | 'processing' | 'done' | 'error';

export interface UploadQueueItem {
  id: string;
  file: File;
  previewUrl: string;
  status: QueueItemStatus;
  caseCode?: string;
  errorMessage?: string;
  sessionEntryId?: string;
}

export type SessionDriveSaveStatus =
  | 'unsaved'
  | 'saving'
  | 'saved'
  | 'already_in_drive'
  | 'error';

export interface SessionHistoryItem {
  id: string;
  workspaceId?: string;
  workspaceTitle?: string;
  createdAt: string;
  filename: string;
  caseCode: string;
  notes: string;
  mode: AnalysisMode;
  modelKey: ModelKey | null;
  modelLabel: string;
  predictedClass: CXRClass | null;
  confidence: number | null;
  response: PredictResponse;
  originalFile?: File | null;
  previewUrl?: string | null;
  driveSaveStatus?: SessionDriveSaveStatus;
  remoteDriveId?: string | null;
  sourceDriveFileId?: string | null;
  groundTruth?: CXRClass | null;
  savedFolderName?: string | null;
  savedFolderId?: string | null;
}

export interface DriveHistoryItem {
  id: string;
  driveFileId: string;
  caseCode: string;
  filename: string;
  mode: AnalysisMode;
  modelKey: ModelKey | null;
  modelLabel: string;
  predictedClass: CXRClass | null;
  confidence: number;
  groundTruth: CXRClass | null;
  isUnanimous: boolean | null;
  consensusStatus: 'unanimous' | 'majority' | 'divergent' | null;
  consensusSummary: string | null;
  fastestModel: string | null;
  fastestLatencyMs: number | null;
  modelsResult: LightweightModelResult[];
  laymanSummary: LaymanSummary | null;
  notes: string;
  isBookmarked: boolean;
  fileSizeBytes: number;
  originalDimensions: { width: number; height: number } | null;
  createdAt: string;
  source: 'upload' | 'default_dataset' | 'default-dataset';
  sourceDriveFileId?: string | null;
  folderName?: string | null;
  driveFolderId?: string | null;
}

export interface DefaultDatasetItem {
  id: string;
  drive_file_id: string;
  case_code: string;
  filename: string;
  ground_truth: CXRClass;
  predicted_class: CXRClass;
  is_correct: boolean;
  confidence: number;
  is_unanimous: boolean;
  consensus_status: 'unanimous' | 'majority' | 'divergent';
  consensus_summary: string;
  fastest_model: string;
  fastest_latency_ms: number;
  models_result: LightweightModelResult[];
  layman_summary: LaymanSummary;
  file_size_bytes: number;
  original_dimensions: { width: number; height: number };
}

export interface DefaultDatasetResponse {
  available: boolean;
  message: string | null;
  generated_at: string | null;
  source_folder_id?: string | null;
  device?: string | null;
  total_items: number;
  class_counts: Record<CXRClass, number>;
  summary: {
    unanimous_count: number;
    correct_count: number;
    accuracy_pct: number;
    per_model_accuracy_pct?: Record<string, number>;
  } | null;
  items: DefaultDatasetItem[];
}

export interface InspectNavigationState {
  inspectSource: 'user-drive' | 'default-dataset';
  driveFileId: string;
  sourceDriveFileId?: string | null;
  alreadySavedInDrive?: boolean;
  savedFolderName?: string | null;
  savedFolderId?: string | null;
  filename: string;
  caseCode: string;
  notes?: string;
  groundTruth?: CXRClass | null;
  preferredMode?: AnalysisMode;
  preferredModel?: ModelKey;
  prefetchedSummary?: PredictResponse | null;
}

export function formatDecimalId(value: number, decimals = 2): string {
  return value.toFixed(decimals).replace('.', ',');
}

export function formatBytesId(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${formatDecimalId(bytes / 1024, 1)} KB`;
  return `${formatDecimalId(bytes / (1024 * 1024), 2)} MB`;
}

export function generateDefaultCaseCode(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const seq = String(Math.floor(100 + Math.random() * 900));
  return `CXR-${yyyy}${mm}${dd}-${seq}`;
}

export interface ArchitectureStaticSpec {
  key: ModelKey;
  displayName: string;
  paradigm: string;
  weightFile: string;
  classifierHead: string;
  targetLayer: string;
  targetLayerNote: string;
  isDefault?: boolean;
}

export const MODEL_SELECT_ORDER: ArchitectureStaticSpec[] = [
  {
    key: 'mobilenetv2',
    displayName: 'MobileNetV2',
    paradigm: 'Inverted Residual Lightweight',
    weightFile: 'best_mobilenetv2.pth',
    classifierHead: 'model.classifier[1] = nn.Linear(1280, 3)',
    targetLayer: 'model.features[-1]',
    targetLayerNote: 'Blok konvolusi akhir sebelum pooling',
    isDefault: true,
  },
  {
    key: 'resnet50',
    displayName: 'ResNet-50',
    paradigm: 'Deep Residual Learning',
    weightFile: 'best_resnet50.pth',
    classifierHead: 'model.fc = nn.Linear(2048, 3)',
    targetLayer: 'model.layer4[-1]',
    targetLayerNote: 'Blok residual bottleneck terakhir',
  },
  {
    key: 'vgg16',
    displayName: 'VGG-16',
    paradigm: 'Plain Deep Network',
    weightFile: 'best_vgg16.pth',
    classifierHead: 'model.classifier[6] = nn.Linear(4096, 3)',
    targetLayer: 'model.features[-3]',
    targetLayerNote: 'Conv2d terakhir sebelum MaxPool akhir',
  },
];

export const CLASS_ORDER: CXRClass[] = ['Normal', 'Pneumonia', 'Tuberkulosis'];

export const CLASS_STYLE_MAP: Record<
  CXRClass,
  {
    bg: string;
    text: string;
    border: string;
    borderLeft: string;
    barColor: string;
    dotColor: string;
  }
> = {
  Normal: {
    bg: 'bg-[#f3eee2] dark:bg-[#12262e]',
    text: 'text-[#16242d] dark:text-[#edf3f5]',
    border: 'border-[#2b5945]/50 dark:border-[#5bf4e6]/50',
    borderLeft: 'border-l-[#2b5945] dark:border-l-[#5bf4e6]',
    barColor: 'bg-[#2b5945] dark:bg-[#38d9cc]',
    dotColor: 'bg-[#2b5945] dark:bg-[#5bf4e6]',
  },
  Pneumonia: {
    bg: 'bg-[#f3eee2] dark:bg-[#231f16]',
    text: 'text-[#16242d] dark:text-[#f5e7c4]',
    border: 'border-[#9a6700]/55 dark:border-[#e3b341]/55',
    borderLeft: 'border-l-[#9a6700] dark:border-l-[#e3b341]',
    barColor: 'bg-[#9a6700] dark:bg-[#e3b341]',
    dotColor: 'bg-[#b4690e] dark:bg-[#e3b341]',
  },
  Tuberkulosis: {
    bg: 'bg-[#f3eee2] dark:bg-[#271619]',
    text: 'text-[#16242d] dark:text-[#ffd4d1]',
    border: 'border-[#ff4136]/55 dark:border-[#ff5c52]/60',
    borderLeft: 'border-l-[#ff4136] dark:border-l-[#ff5c52]',
    barColor: 'bg-[#d93025] dark:bg-[#ff5c52]',
    dotColor: 'bg-[#ff4136] dark:bg-[#ff5c52]',
  },
};
