import {
  AlertTriangle,
  CheckCircle2,
  CircleAlert,
  Clock,
  Info,
  Loader2,
  RefreshCw,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import type { DataStatus } from "@/types/api";

export type ViewDataState = DataStatus | "loading" | "error";

interface StateCopy {
  codeLabel: string;
  teluguLabel: string;
  defaultTeluguMessage: string;
}

const STATE_COPY: Record<ViewDataState, StateCopy> = {
  live: {
    codeLabel: "LIVE",
    teluguLabel: "ధృవీకరించిన మూలం",
    defaultTeluguMessage: "ఈ సమాచారం మూలం నుండి పొందబడింది.",
  },
  stale: {
    codeLabel: "STALE",
    teluguLabel: "పాత సమాచారం",
    defaultTeluguMessage: "తాజా నవీకరణ అందుబాటులో లేదు; చివరిగా పొందిన ధృవీకరించిన వివరాలు చూపిస్తున్నాము.",
  },
  demo: {
    codeLabel: "DEMO DATA — NOT LIVE",
    teluguLabel: "నమూనా డేటా",
    defaultTeluguMessage: "ఇది నమూనా సమాచారం మాత్రమే — ప్రత్యక్ష డేటా కాదు.",
  },
  unavailable: {
    codeLabel: "UNAVAILABLE",
    teluguLabel: "అందుబాటులో లేదు",
    defaultTeluguMessage: "ప్రస్తుతం ధృవీకరించిన సమాచారం అందుబాటులో లేదు.",
  },
  loading: {
    codeLabel: "LOADING",
    teluguLabel: "లోడ్ అవుతోంది",
    defaultTeluguMessage: "సమాచారం తెస్తున్నాము, దయచేసి వేచి ఉండండి...",
  },
  error: {
    codeLabel: "ERROR",
    teluguLabel: "లోపం",
    defaultTeluguMessage: "సమాచారం పొందడంలో సమస్య ఎదురైంది. దయచేసి మళ్లీ ప్రయత్నించండి.",
  },
};

export function DataStatusBadge({ status, label }: { status: ViewDataState; label?: string }) {
  const copy = STATE_COPY[status];
  return (
    <span className={`data-status-pill data-status-${status}`} data-status={status}>
      <span aria-hidden="true" />
      {label ?? copy.codeLabel}
    </span>
  );
}

export function DataStatusBanner({
  status,
  englishText,
  teluguText,
  className = "",
}: {
  status: ViewDataState;
  englishText?: string;
  teluguText?: string;
  className?: string;
}) {
  const copy = STATE_COPY[status];
  const primaryText = englishText ?? copy.codeLabel;
  const secondaryText = teluguText ?? copy.defaultTeluguMessage;

  const Icon =
    status === "live"
      ? CheckCircle2
      : status === "stale"
        ? Clock
        : status === "loading"
          ? Loader2
          : status === "error"
            ? AlertTriangle
            : status === "demo"
              ? CircleAlert
              : Info;

  return (
    <div
      className={`contract-banner status-banner-${status}${className ? ` ${className}` : ""}`}
      role={status === "error" ? "alert" : "status"}
      data-status={status}
    >
      <Icon
        size={18}
        aria-hidden="true"
        className={status === "loading" ? "status-spinner" : undefined}
      />
      <span>{primaryText}</span>
      <span className="banner-telugu">{secondaryText}</span>
    </div>
  );
}

export function DataStatePanel({
  status,
  title,
  message,
  onRetry,
  className = "",
}: {
  status: "loading" | "error" | "unavailable" | "stale";
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
}) {
  const copy = STATE_COPY[status];
  const heading = title ?? copy.teluguLabel;
  const description = message ?? copy.defaultTeluguMessage;

  const Icon =
    status === "loading"
      ? Loader2
      : status === "error"
        ? AlertTriangle
        : status === "stale"
          ? Clock
          : Info;

  return (
    <div
      className={`unavailable-panel data-state-panel data-state-${status}${className ? ` ${className}` : ""}`}
      role={status === "error" ? "alert" : "status"}
      aria-live={status === "loading" ? "polite" : undefined}
      data-status={status}
    >
      <span className="empty-icon">
        <Icon
          size={22}
          aria-hidden="true"
          className={status === "loading" ? "status-spinner" : undefined}
        />
      </span>
      <div className="data-state-panel-body">
        <h3>{heading}</h3>
        <p>{description}</p>
        {onRetry && status === "error" && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="data-state-retry-button"
            onClick={onRetry}
          >
            <RefreshCw size={14} aria-hidden="true" />
            మళ్లీ ప్రయత్నించండి
          </Button>
        )}
      </div>
    </div>
  );
}
