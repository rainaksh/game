import {
  CheckCircle2,
  FileText,
  HelpCircle,
  Info,
  Mail,
  MapPin,
  Package,
  Send,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import React, {useState} from 'react';
import {submitContactMessage} from '../services/memberService.ts';
import {PlatformLegalConfig} from '../types.ts';
import {PopupDialog} from './PopupDialog.tsx';

export type InfoSectionTab =
  | 'about'
  | 'products'
  | 'contact'
  | 'faq'
  | 'privacy'
  | 'terms'
  | 'disclaimer';

interface PlatformInfoModalProps {
  open: boolean;
  initialTab?: InfoSectionTab;
  legalConfig: PlatformLegalConfig | null;
  onClose: () => void;
}

export function PlatformInfoModal({
  open,
  initialTab = 'about',
  legalConfig,
  onClose,
}: PlatformInfoModalProps) {
  const [tab, setTab] = useState<InfoSectionTab>(initialTab);
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [subject, setSubject] = useState('Membership & Support Query');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ok: boolean; text: string} | null>(null);
  const [brokenAboutImgs, setBrokenAboutImgs] = useState<Record<number, boolean>>({});

  React.useEffect(() => {
    if (open && initialTab) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  if (!open || !legalConfig) return null;

  const tabs: Array<{id: InfoSectionTab; label: string; icon: React.ReactNode}> = [
    {id: 'about', label: 'About Us', icon: <Users className="w-3.5 h-3.5" />},
    {id: 'products', label: 'Products & Services', icon: <Package className="w-3.5 h-3.5" />},
    {id: 'contact', label: 'Contact Us', icon: <Mail className="w-3.5 h-3.5" />},
    {id: 'faq', label: 'FAQ', icon: <HelpCircle className="w-3.5 h-3.5" />},
    {id: 'privacy', label: 'Privacy Policy', icon: <ShieldCheck className="w-3.5 h-3.5" />},
    {id: 'terms', label: 'Terms', icon: <FileText className="w-3.5 h-3.5" />},
    {id: 'disclaimer', label: 'Disclaimer', icon: <ShieldAlert className="w-3.5 h-3.5" />},
  ];

  const handleSendContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSending(true);
    try {
      const res = await submitContactMessage({
        senderName,
        senderEmail,
        subject,
        message,
      });
      setFeedback({ok: true, text: res.message});
      setMessage('');
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to send message.',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <PopupDialog
      open={open}
      onClose={onClose}
      title="RAINAKSH WORLD · Trust, Products & Policies"
      subtitle="About Us · Pricing · Telegram & Contact · FAQ · Privacy (AdSense) · Terms · Disclaimer"
      maxWidthClass="max-w-5xl"
      headerAccent="navy"
    >
      <div className="p-3 sm:p-6 space-y-4 text-slate-800">
        {/* Responsive Horizontal Wrapping Tabs (Never clips on 320px mobile!) */}
        <div className="flex flex-wrap gap-1.5 pb-2 border-b border-slate-200">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                tab === item.id ? 'btn-3d-blue' : 'btn-3d-white'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        {/* ABOUT US */}
        {tab === 'about' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <h3 className="font-display text-lg sm:text-xl font-extrabold text-slate-900">
                {legalConfig.aboutTitle}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {legalConfig.aboutStory}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {legalConfig.aboutImages.map((imgUrl, idx) => {
                const normalizedUrl = imgUrl
                  .replace('/src/assets/images/hero_rainaksh_arena_1795788443058.jpg', './images/hero-world-hub.jpg')
                  .replace('/src/assets/images/card_3d_studio_1795788443701.jpg', './images/card-3d-studio.jpg')
                  .replace('/src/assets/images/card_typing_academy_1795788444238.jpg', './images/card-typing-academy.jpg')
                  .replace(/^\/images\//, './images/');
                return (
                  <div
                    key={idx}
                    className="group relative rounded-xl overflow-hidden border border-slate-200 bg-gradient-to-br from-[#172337] to-[#2874F0] aspect-video shadow-xs"
                  >
                    {!brokenAboutImgs[idx] ? (
                      <img
                        src={normalizedUrl}
                        alt={`RAINAKSH WORLD showcase ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenAboutImgs((prev) => ({...prev, [idx]: true}))
                        }
                        className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-white text-xs font-bold">
                        RAINAKSH Showcase {idx + 1}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 space-y-1">
                <div className="text-xs font-extrabold text-blue-900">Our Mission</div>
                <p className="text-xs text-blue-800 leading-relaxed">{legalConfig.aboutMission}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                <div className="text-xs font-extrabold text-emerald-900">Team &amp; Operations</div>
                <p className="text-xs text-emerald-800 leading-relaxed">
                  {legalConfig.aboutTeamNote}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* PRODUCTS & SERVICES */}
        {tab === 'products' && (
          <div className="space-y-4">
            <div>
              <h3 className="font-display text-lg sm:text-xl font-extrabold text-slate-900">
                {legalConfig.productsTitle}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Transparent breakdown of every membership tier, virtual item, and creative service.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {legalConfig.products.map((prod, idx) => (
                <div
                  key={idx}
                  className="fk-card fk-card-hover p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 text-[10px] font-bold bg-[#2874F0] text-white rounded">
                        {prod.badge}
                      </span>
                      <span className="font-mono text-xs font-extrabold text-emerald-700">
                        {prod.priceLabel}
                      </span>
                    </div>
                    <h4 className="font-bold text-sm text-slate-900">{prod.name}</h4>
                    <p className="text-xs text-slate-600 leading-relaxed">{prod.summary}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CONTACT US (Telegram + Email + Address + Form) */}
        {tab === 'contact' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 space-y-3">
              <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 space-y-2">
                <div className="text-xs font-extrabold text-sky-900 flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5 text-sky-600" />
                  Official Telegram Support
                </div>
                <div className="text-xs text-slate-700">
                  Username: <strong className="font-mono">{legalConfig.contactTelegramUser}</strong>
                </div>
                <a
                  href={legalConfig.contactTelegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-3d-blue inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold"
                >
                  Open Telegram ({legalConfig.contactTelegramUser})
                </a>
              </div>

              <div className="fk-card p-3.5 space-y-2 text-xs">
                <div className="flex items-start gap-2">
                  <Mail className="w-4 h-4 text-[#2874F0] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900">Support Email</div>
                    <div className="font-mono text-slate-600 break-all">
                      {legalConfig.contactEmail}
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-[#FB641B] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900">Office Address</div>
                    <div className="text-slate-600">{legalConfig.contactOfficeAddress}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {legalConfig.contactHours}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <form
              onSubmit={handleSendContact}
              className="lg:col-span-7 fk-card p-4 space-y-3"
            >
              <h4 className="font-bold text-sm text-slate-900">Send a Direct Message to Admin</h4>
              {feedback && (
                <div
                  className={`p-2.5 rounded-lg text-xs font-semibold flex items-center gap-2 ${
                    feedback.ok
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{feedback.text}</span>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Your Name"
                  className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
                <input
                  type="email"
                  required
                  value={senderEmail}
                  onChange={(e) => setSenderEmail(e.target.value)}
                  placeholder="Your Email"
                  className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
              <textarea
                rows={3}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write your query, payment check, or account review request..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                disabled={sending}
                className="btn-3d-orange px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sending ? 'Sending...' : 'Submit Message'}</span>
              </button>
            </form>
          </div>
        )}

        {/* FAQ */}
        {tab === 'faq' && (
          <div className="space-y-2.5">
            {legalConfig.faqItems.map((faq, idx) => (
              <div
                key={idx}
                className="fk-card p-3.5 space-y-1"
              >
                <div className="text-xs sm:text-sm font-bold text-slate-900 flex items-start gap-2">
                  <HelpCircle className="w-4 h-4 text-[#2874F0] shrink-0 mt-0.5" />
                  <span>{faq.question}</span>
                </div>
                <p className="text-xs text-slate-600 pl-6 leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        )}

        {/* PRIVACY POLICY (Data Collection + Google AdSense) */}
        {tab === 'privacy' && (
          <div className="space-y-3">
            <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 space-y-1.5">
              <div className="text-xs sm:text-sm font-extrabold text-blue-950 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#2874F0]" />
                <span>1. User Data, Cookies, Name &amp; Email Collection</span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                {legalConfig.privacyPolicySummary}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5">
              <div className="text-xs sm:text-sm font-extrabold text-amber-950 flex items-center gap-1.5">
                <Info className="w-4 h-4 text-amber-600" />
                <span>2. Google AdSense &amp; Advertising Cookies Disclosure</span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                {legalConfig.privacyAdsenseDisclosure}
              </p>
            </div>
          </div>
        )}

        {/* TERMS */}
        {tab === 'terms' && (
          <div className="fk-card p-4 space-y-2">
            <h3 className="font-bold text-sm text-slate-900">Terms &amp; Conditions of Use</h3>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {legalConfig.termsOfServiceSummary}
            </p>
          </div>
        )}

        {/* DISCLAIMER */}
        {tab === 'disclaimer' && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
            <h3 className="font-bold text-sm text-rose-950">Platform Disclaimer</h3>
            <p className="text-xs sm:text-sm text-rose-900 leading-relaxed">
              {legalConfig.disclaimerText}
            </p>
          </div>
        )}
      </div>
    </PopupDialog>
  );
}
