import type { AiAgentAudienceFilters as BaseAiAgentAudienceFilters } from "../../../lib/sdk-dist/types/ai.types";

export type {
  AiAgent,
  AiAgentActivationCondition,
  AiAgentActivationRule,
  AiAgentTriggerOption,
  AiAgentTriggerOptions,
  CreateAiAgentInput,
  UpdateAiAgentInput,
} from "../sdk-local/types/ai.types";

export type {
  AiAgentActionLog,
  AiAgentActionLogFilters,
  AiAgentActionType,
  AiAgentAudienceDefinition,
  AiAgentAudienceInput,
  AiAgentAudiencePreview,
  AiAgentChatSession,
  AiAgentKnowledgeEntry,
  AiAgentKnowledgeEntryInput,
  AiAgentProactiveConfig,
  AiAgentProactiveEntryMessageMode,
  AiAgentProactiveFrequency,
  AiAgentProactiveSchedule,
  AiAgentTrigger,
  AiAgentTriggerInput,
  AiAgentTriggerType,
  AiFeatureModels,
  AiFeatureUsageStat,
  AiOperatorUsageStat,
  AiOpenAiKeyStatus,
  AiTenantConfig,
  AiUsageSummary,
  CreateSupervisorAiSessionRequest,
  PaginatedActionLogs,
  SendSupervisorAiMessageRequest,
  SupervisorAiContextInput,
  SupervisorAiErrorCode,
  SupervisorAiMessage,
  SupervisorAiMessageError,
  SupervisorAiMessageMetadata,
  SupervisorAiMessageRole,
  SupervisorAiMessageStep,
  SupervisorAiStepKind,
  SupervisorAiStepStatus,
  SupervisorAiStreamErrorPayload,
  SupervisorAiStreamStep,
  SupervisorAiReportFormat,
  SupervisorAiGeneratedReportArtifact,
  SupervisorAiReportPreview,
  SupervisorAiReasoningEffort,
  SupervisorAiSession,
  SupervisorAiChatMode,
  SupervisorAiSessionStatus,
  SupervisorAiSource,
  UpdateSupervisorAiSessionRequest,
} from "../../../lib/sdk-dist/types/ai.types";

export type {
  DecideSupervisorAiActionRequest,
  SendSupervisorAiMessageResponse,
  SupervisorAiAction,
  SupervisorAiActionPreview,
  SupervisorAiActionStatus,
  SupervisorAiActionType,
  SupervisorAiSessionDetail,
} from "@/lib/sdk-local/types/ai.types";

export interface AiAgentAudienceFilters extends BaseAiAgentAudienceFilters {
  state?: string;
}

export type {
  CustomerAgeLevel,
  CustomerInteractionLevel,
  CustomerProfileSummaryLevel,
  CustomerPurchaseInterestLevel,
  CustomerPurchaseLevel,
  WppContactWithCustomer,
} from "../../../lib/sdk-dist/types/whatsapp.types";

export type { CustomerLookupOption } from "../../../lib/sdk-dist/types/customers.types";
