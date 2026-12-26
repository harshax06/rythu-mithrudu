import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  CloudSun,
  Home,
  Info,
  MapPin,
  MessageCircle,
  Mic,
  Send,
  ShieldCheck,
  Sprout,
  Store,
  type LucideIcon,
} from "lucide-react";
import { useState, type FormEvent } from "react";

import { DataStatusBadge, DataStatusBanner } from "@/components/DataStatusState";
import { Button } from "@/components/ui/button";
import {
  NO_EVIDENCE_REPLY,
  SUPPORTED_CROPS,
  getCropOption,
} from "@/lib/agriculture-data";
import type { CropCode } from "@/types/api";

type Screen = "home" | "market" | "weather" | "assistant" | "advisory";
type ChatMessage = { role: "assistant" | "user"; text: string };

const navigation: { id: Screen; label: string; english: string; icon: LucideIcon }[] = [
  { id: "home", label: "హోమ్", english: "Home", icon: Home },
  { id: "market", label: "మార్కెట్", english: "Market", icon: Store },
  { id: "weather", label: "వాతావరణం", english: "Weather", icon: CloudSun },
  { id: "assistant", label: "సహాయకుడు", english: "Assistant", icon: MessageCircle },
  { id: "advisory", label: "పంట సలహా", english: "Advisory", icon: BookOpen },
];

const suggestions = [
  "ఈరోజు మిర్చి ధర ఎంత?",
  "గుంటూరులో వరి ధర ఎంత?",
  "రేపు వర్షం పడుతుందా?",
  "టమోటా పంటకు ఎలాంటి జాగ్రత్తలు తీసుకోవాలి?",
];

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "రైతు మిత్రుడు | Rythu Mithrudu" },
      {
        name: "description",
        content:
          "గుంటూరు రైతుల కోసం మార్కెట్, వాతావరణం మరియు పంట సలహా సమాచారం — తెలుగులో, మూలాల స్పష్టతతో.",
      },
      { property: "og:title", content: "రైతు మిత్రుడు | Rythu Mithrudu" },
      {
        property: "og:description",
        content: "గుంటూరు రైతుల కోసం తెలుగులో వ్యవసాయ సమాచార నమూనా.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const [screen, setScreen] = useState<Screen>("home");
  const [selectedCrop, setSelectedCrop] = useState<CropCode>("paddy");
  const [question, setQuestion] = useState("");
  const [microphoneNotice, setMicrophoneNotice] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "నమస్కారం! పంట ధరలు, వాతావరణం లేదా సలహాల గురించి అడగండి. ధృవీకరించిన సమాచారం లేకపోతే నేను స్పష్టంగా చెబుతాను.",
    },
  ]);
  const crop = getCropOption(selectedCrop);

  function askQuestion(value: string) {
    const trimmed = value.trim();
    if (!trimmed) return;

    setMessages((current) => [
      ...current,
      { role: "user", text: trimmed },
      { role: "assistant", text: NO_EVIDENCE_REPLY },
    ]);
    setQuestion("");
    setMicrophoneNotice(false);
    setScreen("assistant");
  }

  function handleQuestionSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    askQuestion(question);
  }

  return (
    <div className="app-frame">
      <aside className="desktop-sidebar" aria-label="ప్రధాన నావిగేషన్">
        <Brand />
        <div className="sidebar-caption">మీకు కావలసిన సమాచారం</div>
        <NavigationButtons active={screen} onNavigate={setScreen} />
        <div className="sidebar-bottom">
          <div className="sidebar-help-icon" aria-hidden="true">
            <ShieldCheck size={19} />
          </div>
          <p>నమ్మకమైన సమాచారం ముఖ్యం</p>
          <span>మూలం తెలియనప్పుడు, మేము స్పష్టంగా చెబుతాము.</span>
          <button className="sidebar-help-link" onClick={() => setScreen("advisory")}>
            సమాచార విధానం <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
        <div className="sidebar-location">
          <span className="location-dot" />
          గుంటూరు జిల్లా
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div className="mobile-brand"><Brand compact /></div>
          <div className="topbar-location">
            <span className="location-icon-wrap"><MapPin size={16} aria-hidden="true" /></span>
            <span>గుంటూరు, ఆంధ్రప్రదేశ్</span>
          </div>
          <div className="prototype-status">
            <span className="status-dot" />
            నమూనా · ప్రత్యక్ష డేటా లేదు
          </div>
        </header>

        <main className="page-main">
          {screen === "home" && (
            <HomeScreen
              crop={crop}
              selectedCrop={selectedCrop}
              onSelectCrop={setSelectedCrop}
              onNavigate={setScreen}
            />
          )}
          {screen === "market" && (
            <MarketScreen crop={crop} selectedCrop={selectedCrop} onSelectCrop={setSelectedCrop} />
          )}
          {screen === "weather" && <WeatherScreen />}
          {screen === "assistant" && (
            <AssistantScreen
              messages={messages}
              question={question}
              microphoneNotice={microphoneNotice}
              onQuestionChange={setQuestion}
              onSubmit={handleQuestionSubmit}
              onAsk={askQuestion}
              onMicrophone={() => setMicrophoneNotice(true)}
            />
          )}
          {screen === "advisory" && (
            <AdvisoryScreen
              selectedCrop={selectedCrop}
              onSelectCrop={setSelectedCrop}
              onOpenMarket={() => setScreen("market")}
            />
          )}
        </main>
      </div>

      <nav className="mobile-navigation" aria-label="మొబైల్ నావిగేషన్">
        <NavigationButtons active={screen} onNavigate={setScreen} compact />
      </nav>
    </div>
  );
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand-lockup${compact ? " brand-lockup-compact" : ""}`}>
      <span className="brand-mark" aria-hidden="true"><Sprout size={24} strokeWidth={2.2} /></span>
      <span className="brand-words">
        <strong>రైతు మిత్రుడు</strong>
        {!compact && <span>RYTHU MITHRUDU</span>}
      </span>
    </div>
  );
}

function NavigationButtons({
  active,
  onNavigate,
  compact = false,
}: {
  active: Screen;
  onNavigate: (screen: Screen) => void;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "mobile-navigation-items" : "sidebar-navigation-items"}>
      {navigation.map(({ id, label, english, icon: Icon }) => (
        <button
          key={id}
          type="button"
          className={`nav-item${active === id ? " nav-item-active" : ""}`}
          aria-label={`${label} — ${english}`}
          aria-current={active === id ? "page" : undefined}
          onClick={() => onNavigate(id)}
        >
          <Icon size={20} strokeWidth={active === id ? 2.2 : 1.8} aria-hidden="true" />
          <span>{label}</span>
          {!compact && <span className="nav-item-english">{english}</span>}
        </button>
      ))}
    </div>
  );
}

function PageHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="page-heading">
      <div className="eyebrow">{eyebrow}</div>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
  );
}

function CropSelector({
  selected,
  onSelect,
}: {
  selected: CropCode;
  onSelect: (crop: CropCode) => void;
}) {
  return (
    <div className="crop-selector" role="group" aria-label="పంటను ఎంచుకోండి">
      {SUPPORTED_CROPS.map((item) => (
        <Button
          key={item.code}
          type="button"
          variant="ghost"
          className={`crop-option${selected === item.code ? " crop-option-active" : ""}`}
          aria-pressed={selected === item.code}
          onClick={() => onSelect(item.code)}
        >
          <span>{item.label}</span>
          <small>{item.labelEn}</small>
        </Button>
      ))}
    </div>
  );
}

function HomeScreen({
  crop,
  selectedCrop,
  onSelectCrop,
  onNavigate,
}: {
  crop: ReturnType<typeof getCropOption>;
  selectedCrop: CropCode;
  onSelectCrop: (crop: CropCode) => void;
  onNavigate: (screen: Screen) => void;
}) {
  return (
    <>
      <div className="home-greeting-row">
        <div>
          <div className="eyebrow greeting-eyebrow"><span className="greeting-sun" /> గుంటూరు రైతుల కోసం</div>
          <h1 className="greeting-title">నమస్కారం రైతు గారు!</h1>
          <p className="greeting-description">మీ పంటకు సరైన సమాచారం — మీ భాషలో.</p>
        </div>
        <div className="home-location-pill"><MapPin size={16} aria-hidden="true" /> గుంటూరు, ఆంధ్రప్రదేశ్</div>
      </div>

      <section className="welcome-panel" aria-labelledby="welcome-title">
        <div className="welcome-copy">
          <div className="welcome-kicker"><span className="welcome-kicker-dot" /> రైతు మిత్రుడు</div>
          <h2 id="welcome-title">సరైన ధర తెలుసుకోండి<br />సరైన సమయంలో అమ్మండి</h2>
          <p>మార్కెట్, వాతావరణం, పంట సలహా — స్పష్టమైన మూలాలతో, సులభమైన తెలుగులో.</p>
          <Button className="welcome-cta" onClick={() => onNavigate("assistant")}>
            <MessageCircle size={17} aria-hidden="true" />
            రైతును అడగండి
            <ArrowRight size={16} aria-hidden="true" />
          </Button>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="sun-disc" />
          <div className="field-hill field-hill-back" />
          <div className="field-hill field-hill-front" />
          <div className="welcome-plant plant-one"><Sprout size={80} strokeWidth={1.15} /></div>
          <div className="welcome-plant plant-two"><Sprout size={54} strokeWidth={1.2} /></div>
          <div className="welcome-art-label"><span /> గుంటూరు జిల్లా</div>
        </div>
      </section>

      <section className="home-section crop-section">
        <div className="section-heading-row">
          <div>
            <h2>మీ పంటను ఎంచుకోండి</h2>
            <p>మీరు ఎంచుకున్న పంట: <strong>{crop.label}</strong></p>
          </div>
          <span className="small-muted-label">SUPPORTED CROPS · 03</span>
        </div>
        <CropSelector selected={selectedCrop} onSelect={onSelectCrop} />
      </section>

      <div className="section-heading-row today-heading">
        <div>
          <h2>మీకు కావలసిన సమాచారం</h2>
          <p>నిజమైన మూలం లేనప్పుడు, అంచనాలను చూపించము.</p>
        </div>
        <span className="honesty-chip"><ShieldCheck size={14} aria-hidden="true" /> ధృవీకరణ ముఖ్యం</span>
      </div>

      <div className="home-data-grid">
        <button className="overview-card market-overview" onClick={() => onNavigate("market")}>
          <div className="overview-card-top">
            <span className="overview-icon market-icon"><Store size={20} aria-hidden="true" /></span>
            <span className="unavailable-tag"><span /> అందుబాటులో లేదు</span>
          </div>
          <div className="overview-card-title-row"><h3>మార్కెట్ ధర</h3><ArrowUpRight size={18} aria-hidden="true" /></div>
          <div className="overview-value">ధృవీకరించిన ధర లేదు</div>
          <p>{crop.label} · గుంటూరు జిల్లా</p>
          <span className="overview-footnote">మూలం మరియు తేదీ అందుబాటులో లేవు</span>
        </button>

        <button className="overview-card weather-overview" onClick={() => onNavigate("weather")}>
          <div className="overview-card-top">
            <span className="overview-icon weather-icon"><CloudSun size={21} aria-hidden="true" /></span>
            <span className="unavailable-tag"><span /> తాజా వివరాలు లేవు</span>
          </div>
          <div className="overview-card-title-row"><h3>వాతావరణం</h3><ArrowUpRight size={18} aria-hidden="true" /></div>
          <div className="overview-value">సమాచారం అందుబాటులో లేదు</div>
          <p>గుంటూరు జిల్లా</p>
          <span className="overview-footnote">నిజమైన సూచన లేదా పరిశీలన లేదు</span>
        </button>
      </div>

      <section className="assistant-prompt-card">
        <div className="assistant-prompt-icon"><MessageCircle size={22} aria-hidden="true" /></div>
        <div className="assistant-prompt-copy">
          <span>సులభమైన సంభాషణ</span>
          <h2>మీ సందేహం తెలుగులో అడగండి</h2>
          <p>ధృవీకరించిన సమాచారం లేకపోతే, సమాధానం లేదని స్పష్టంగా చెబుతాము.</p>
        </div>
        <Button variant="outline" className="assistant-prompt-button" onClick={() => onNavigate("assistant")}>
          అడగండి <ChevronRight size={17} aria-hidden="true" />
        </Button>
      </section>

      <div className="trust-note">
        <Info size={17} aria-hidden="true" />
        <p><strong>మీ నమ్మకం మా బాధ్యత.</strong> ధరలు భవిష్యత్తు హామీ కావు; ఈ నమూనాలో నిజమైన మార్కెట్ లేదా వాతావరణ సమాచారం ఇంకా జతచేయబడలేదు.</p>
      </div>
    </>
  );
}

function MarketScreen({
  crop,
  selectedCrop,
  onSelectCrop,
}: {
  crop: ReturnType<typeof getCropOption>;
  selectedCrop: CropCode;
  onSelectCrop: (crop: CropCode) => void;
}) {
  return (
    <>
      <PageHeading
        eyebrow="MARKET PRICES · గుంటూరు జిల్లా"
        title="మార్కెట్ ధరలు"
        description="మార్కెట్ పరిశీలనలను వాటి తేదీ, మార్కెట్ పేరు, మూలంతో చూడండి."
      />
      <DataStatusBanner
        status="demo"
        englishText="DEMO DATA — NOT LIVE MARKET PRICES"
        teluguText="ఈ నమూనాలో నిజమైన మార్కెట్ ధరలు లేవు."
        className="market-banner"
      />
      <section className="content-card market-content-card">
        <div className="section-heading-row market-selector-heading">
          <div><h2>పంటను ఎంచుకోండి</h2><p>మద్దతు ఉన్న పంటలు మాత్రమే</p></div>
          <div className="market-location"><MapPin size={15} aria-hidden="true" /> గుంటూరు జిల్లా</div>
        </div>
        <CropSelector selected={selectedCrop} onSelect={onSelectCrop} />

        <div className="market-observation-head">
          <div><span className="eyebrow">LATEST OBSERVATIONS</span><h2>{crop.label} మార్కెట్ పరిశీలనలు</h2></div>
          <DataStatusBadge status="unavailable" />
        </div>
        <div className="market-metrics" aria-label="ధర వివరాలు">
          <Metric label="కనిష్ఠ ధర" value="—" unit="మూల ధర లేదు" />
          <Metric label="మోడల్ ధర" value="—" unit="మూల ధర లేదు" />
          <Metric label="గరిష్ఠ ధర" value="—" unit="మూల ధర లేదు" />
        </div>
        <div className="unavailable-panel market-unavailable">
          <span className="empty-icon"><Store size={23} aria-hidden="true" /></span>
          <div>
            <h3>ధృవీకరించిన మార్కెట్ పరిశీలనలు లేవు</h3>
            <p>ఈ పంటకు గుంటూరు జిల్లాలో ధృవీకరించిన నమోదు అందుబాటులో లేదు. ధర లేదా తేదీని అంచనా వేసి చూపించము.</p>
          </div>
        </div>
        <div className="metadata-row">
          <span><strong>మూలం</strong> ధృవీకరించబడలేదు</span>
          <span><strong>పరిశీలన తేదీ</strong> అందుబాటులో లేదు</span>
          <span><strong>చివరి పొందిన సమయం</strong> అందుబాటులో లేదు</span>
        </div>
      </section>

      <section className="content-card history-card">
        <div className="section-heading-row history-heading">
          <div><span className="eyebrow">HISTORICAL PRICES</span><h2>చారిత్రక ధరలు</h2></div>
          <span className="period-chip">గత 7 క్యాలెండర్ రోజులు</span>
        </div>
        <div className="history-empty">
          <div className="history-empty-lines" aria-hidden="true"><span /><span /><span /><span /></div>
          <div className="history-empty-message"><Info size={18} aria-hidden="true" /><span>ఏడు రోజుల నిజమైన ధర చరిత్ర అందుబాటులో లేదు. ఖాళీ తేదీలను పూరించలేదు.</span></div>
        </div>
        <p className="history-footnote">ధోరణి అంటే గత పరిశీలనల సమాచారం మాత్రమే — భవిష్యత్తు ధర అంచనా కాదు.</p>
      </section>
    </>
  );
}

function Metric({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="metric-cell">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{unit}</small>
    </div>
  );
}

function WeatherScreen() {
  return (
    <>
      <PageHeading
        eyebrow="WEATHER · గుంటూరు జిల్లా"
        title="వాతావరణ సమాచారం"
        description="పరిశీలన, సూచన, అధికారిక హెచ్చరికలు — మూలం మరియు సమయంతో."
      />
      <DataStatusBanner
        status="demo"
        englishText="DEMO DATA — NOT A LIVE FORECAST"
        teluguText="ఇది ప్రస్తుత వాతావరణ సూచన కాదు."
        className="weather-banner"
      />
      <section className="weather-hero-card">
        <div className="weather-hero-top">
          <div>
            <span className="weather-location"><MapPin size={15} aria-hidden="true" /> గుంటూరు జిల్లా, ఆంధ్రప్రదేశ్</span>
            <h2>ధృవీకరించిన వాతావరణ సమాచారం లేదు</h2>
            <p>వాతావరణ మూలం నుండి పరిశీలన లేదా సూచన ఇంకా అందుబాటులో లేదు.</p>
          </div>
          <div className="weather-cloud-illustration" aria-hidden="true"><CloudSun size={56} strokeWidth={1.2} /></div>
        </div>
        <div className="weather-quick-stats">
          <Metric label="ఉష్ణోగ్రత" value="—" unit="అందుబాటులో లేదు" />
          <Metric label="వర్షపాతం / సూచన" value="—" unit="అందుబాటులో లేదు" />
          <Metric label="అధికారిక హెచ్చరిక" value="—" unit="ధృవీకరించబడలేదు" />
        </div>
      </section>
      <div className="weather-detail-grid">
        <section className="content-card weather-detail-card">
          <div className="detail-card-icon"><CloudSun size={19} aria-hidden="true" /></div>
          <span className="eyebrow">OBSERVATION & FORECAST</span>
          <h3>పరిశీలన మరియు సూచన</h3>
          <p>గుంటూరు జిల్లాకు సంబంధించిన ధృవీకరించిన పరిశీలన లేదా సూచన అందుబాటులో లేదు.</p>
          <div className="detail-meta"><span>మూలం</span><strong>అందుబాటులో లేదు</strong></div>
          <div className="detail-meta"><span>పరిశీలించిన / జారీ సమయం</span><strong>అందుబాటులో లేదు</strong></div>
          <div className="detail-meta"><span>చివరి పొందిన సమయం</span><strong>అందుబాటులో లేదు</strong></div>
        </section>
        <section className="content-card weather-detail-card warning-detail-card">
          <div className="detail-card-icon warning-icon"><CircleAlert size={19} aria-hidden="true" /></div>
          <span className="eyebrow">OFFICIAL WARNINGS</span>
          <h3>అధికారిక హెచ్చరికలు</h3>
          <p>హెచ్చరిక లేదని నిర్ధారించడానికి ధృవీకరించిన సమాచారం అందుబాటులో లేదు.</p>
          <div className="warning-unavailable"><Info size={16} aria-hidden="true" /> హెచ్చరిక స్థితి నిర్ధారించబడలేదు</div>
          <div className="detail-meta"><span>మూలం / జారీ సమయం</span><strong>అందుబాటులో లేదు</strong></div>
        </section>
      </div>
      <div className="trust-note weather-trust-note">
        <ShieldCheck size={17} aria-hidden="true" />
        <p>ధృవీకరించిన సమాచారం లేకుండా ఉష్ణోగ్రత, వర్షం లేదా హెచ్చరికలను అంచనా వేసి చూపించము.</p>
      </div>
    </>
  );
}

function AssistantScreen({
  messages,
  question,
  microphoneNotice,
  onQuestionChange,
  onSubmit,
  onAsk,
  onMicrophone,
}: {
  messages: ChatMessage[];
  question: string;
  microphoneNotice: boolean;
  onQuestionChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onAsk: (value: string) => void;
  onMicrophone: () => void;
}) {
  return (
    <>
      <PageHeading
        eyebrow="TELUGU ASSISTANT · సమాచార ఆధారిత సమాధానాలు"
        title="రైతును అడగండి"
        description="తెలుగులో టైప్ చేయండి. సమాధానాలు ధృవీకరించిన మార్కెట్, వాతావరణ లేదా సలహా సమాచారంపైనే ఆధారపడాలి."
      />
      <DataStatusBanner
        status="unavailable"
        englishText="సమాచారం లేనప్పుడు — సమాధానం లేదు"
        teluguText="ఈ నమూనా నిజమైన రికార్డులను పొందడం లేదు."
        className="assistant-banner"
      />
      <div className="assistant-layout">
        <section className="content-card conversation-card" aria-label="సంభాషణ">
          <div className="conversation-topline">
            <div className="assistant-avatar"><Sprout size={18} aria-hidden="true" /></div>
            <div><strong>రైతు మిత్రుడు</strong><span>తెలుగు · ఆధారాలతో మాత్రమే</span></div>
            <span className="conversation-status"><span /> నమూనా</span>
          </div>
          <div className="chat-messages" aria-live="polite" aria-relevant="additions">
            {messages.map((message, index) => (
              <div className={`message-row message-${message.role}`} key={`${message.role}-${index}`}>
                {message.role === "assistant" && <span className="message-avatar"><Sprout size={15} aria-hidden="true" /></span>}
                <div className="message-bubble">
                  <p>{message.text}</p>
                  {message.role === "assistant" && index > 0 && <span className="no-evidence-label"><Info size={12} aria-hidden="true" /> ధృవీకరించిన ఆధారాలు లేవు</span>}
                </div>
              </div>
            ))}
          </div>
          <form className="assistant-input-row" onSubmit={onSubmit}>
            <label className="sr-only" htmlFor="farmer-question">మీ ప్రశ్నను టైప్ చేయండి</label>
            <input
              id="farmer-question"
              value={question}
              onChange={(event) => onQuestionChange(event.target.value)}
              placeholder="మీ ప్రశ్నను తెలుగులో టైప్ చేయండి..."
              maxLength={1000}
            />
            <Button
              type="button"
              variant="ghost"
              className="microphone-button"
              aria-label="వాయిస్ ఇన్‌పుట్ — నమూనాలో అందుబాటులో లేదు"
              title="నమూనాలో వాయిస్ గుర్తింపు అందుబాటులో లేదు"
              onClick={onMicrophone}
            >
              <Mic size={19} aria-hidden="true" />
            </Button>
            <Button type="submit" className="send-button" aria-label="ప్రశ్న పంపండి" disabled={!question.trim()}>
              <Send size={17} aria-hidden="true" />
            </Button>
          </form>
          {microphoneNotice && (
            <p className="voice-notice" role="status">ఈ నమూనాలో వాయిస్ గుర్తింపు అందుబాటులో లేదు. దయచేసి ప్రశ్నను టైప్ చేయండి.</p>
          )}
          <div className="voice-footnote"><Mic size={14} aria-hidden="true" /> వాయిస్ సౌకర్యం MVPలో అందుబాటులోకి వస్తుంది · టెక్స్ట్ ఇప్పుడే ఉపయోగించవచ్చు</div>
        </section>

        <aside className="content-card suggestions-card">
          <span className="eyebrow">SUGGESTED QUESTIONS</span>
          <h2>ఇలా అడగవచ్చు</h2>
          <p>సూచనను ఎంచుకుంటే సంభాషణలో చూపిస్తాము.</p>
          <div className="suggestion-list">
            {suggestions.map((suggestion) => (
              <button type="button" className="suggestion-button" key={suggestion} onClick={() => onAsk(suggestion)}>
                <span>{suggestion}</span><ArrowUpRight size={15} aria-hidden="true" />
              </button>
            ))}
          </div>
          <div className="assistant-safety-note"><ShieldCheck size={17} aria-hidden="true" /><span>ధృవీకరించని ధరలు, సూచనలు లేదా పంట చికిత్సలను మేము కల్పించము.</span></div>
        </aside>
      </div>
    </>
  );
}

function AdvisoryScreen({
  selectedCrop,
  onSelectCrop,
  onOpenMarket,
}: {
  selectedCrop: CropCode;
  onSelectCrop: (crop: CropCode) => void;
  onOpenMarket: () => void;
}) {
  return (
    <>
      <PageHeading
        eyebrow="CROP ADVISORY · మూలాధారిత సమాచారం"
        title="పంట సలహా"
        description="అధికారిక మూలం లభించినప్పుడే పంటకు సంబంధించిన సమాచారం చూపిస్తాము."
      />
      <DataStatusBanner
        status="unavailable"
        englishText="సలహా మూలాలు ఇంకా అందుబాటులో లేవు"
        teluguText="అంచనా చికిత్సలు లేదా మోతాదులు లేవు."
        className="advisory-banner"
      />
      <div className="section-heading-row advisory-heading-row">
        <div><h2>మద్దతు ఉన్న పంటలు</h2><p>ధృవీకరించిన సలహా అందుబాటులో లేనప్పుడు ఖాళీగా చూపిస్తాము.</p></div>
        <span className="small-muted-label">3 CROPS</span>
      </div>
      <div className="advisory-grid">
        {SUPPORTED_CROPS.map((item) => (
          <article className={`advisory-card${selectedCrop === item.code ? " advisory-card-selected" : ""}`} key={item.code}>
            <div className="advisory-card-top">
              <span className="advisory-crop-icon"><Sprout size={21} aria-hidden="true" /></span>
              <span className="unavailable-tag"><span /> సలహా లేదు</span>
            </div>
            <span className="advisory-crop-english">{item.labelEn}</span>
            <h3>{item.label}</h3>
            <div className="advisory-rule" />
            <AdvisoryDetail label="వాతావరణ మార్గదర్శకం" value="ధృవీకరించిన సమాచారం లేదు" />
            <AdvisoryDetail label="మార్కెట్ సమాచారం" value="నమోదు అందుబాటులో లేదు" />
            <AdvisoryDetail label="సాధారణ సాగు సలహా" value="ఆమోదించిన మూలం లేదు" />
            <div className="advisory-source"><span>మూలం</span><strong>అందుబాటులో లేదు</strong></div>
            <Button
              variant={selectedCrop === item.code ? "default" : "outline"}
              className="advisory-card-button"
              onClick={() => onSelectCrop(item.code)}
            >
              {selectedCrop === item.code ? <><CheckCircle2 size={16} aria-hidden="true" /> ఎంచుకున్నారు</> : <>ఈ పంటను ఎంచుకోండి <ArrowRight size={15} aria-hidden="true" /></>}
            </Button>
          </article>
        ))}
      </div>
      <div className="advisory-bottom-note">
        <div className="advisory-note-icon"><Info size={18} aria-hidden="true" /></div>
        <div><strong>వ్యవసాయ అధికారుల సలహాకు ప్రత్యామ్నాయం కాదు.</strong><p>ఈ నమూనాలో మూలాధారిత పంట సలహాలు లేవు. పురుగుమందుల మోతాదు లేదా చికిత్స వివరాలు కల్పించబడవు.</p></div>
        <button className="inline-link-button" onClick={onOpenMarket}>మార్కెట్ చూడండి <ChevronRight size={15} aria-hidden="true" /></button>
      </div>
    </>
  );
}

function AdvisoryDetail({ label, value }: { label: string; value: string }) {
  return <div className="advisory-detail"><span>{label}</span><strong>{value}</strong></div>;
}
