import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Boxes,
  Calculator,
  CheckCircle2,
  Droplets,
  IndianRupee,
  Landmark,
  LayoutDashboard,
  Package,
  PackageCheck,
  Receipt,
  RotateCcw,
  Settings,
  Shirt,
  Sparkles,
} from 'lucide-react';

const FLOW_STEPS = {
  hinglish: [
    '1. Setup & Packing',
    '2. Maal Inward (Stock)',
    '3. Daily Orders & Returns',
    '4. Return QC / Wash Hold',
    '5. Bank Payout & Profit',
  ],
  english: [
    '1. Setup & Packing',
    '2. Stock Inward',
    '3. Daily Orders & Returns',
    '4. Return QC / Wash Hold',
    '5. Bank Payout & Profit',
  ],
};

const GUIDE_SECTIONS = {
  hinglish: [
    {
      step: 'Step 1',
      title: 'Settings & Business Profile Setup',
      subtitle: 'Sabse pehle apni store details aur default kharche save karein',
      to: '/settings',
      cta: 'Settings Kholein',
      icon: Settings,
      accent: 'brand',
      points: [
        'Owner Name, Business Name (NextStyle), aur Brand Name (NestStyle) set karein.',
        'Agar GST number hai toh GSTIN box me daalein — state automatically detect ho jayega.',
        'Default Packaging Cost (jaise ₹12), Return Buffer (15%), aur Target Margin (20%) set karein — ye dashboard ke Price Calculator me automatic use hota hai.',
      ],
    },
    {
      step: 'Step 2',
      title: 'Packaging & Packing Recipes Banayein',
      subtitle: 'Polybag, tape, tag aur label ka hisab — per piece rupee tak',
      to: '/inventory',
      cta: 'Packaging Tab Kholein',
      icon: Package,
      accent: 'accent',
      points: [
        'Inventory → Packaging & Consumables me jaakar "One-Click Starter Kit" dabayein (Meesho/Flipkart/Amazon polybag, inner cover, tag, tape, thermal label sab add ho jayega).',
        '"+ Bundle" par click karke batayein kitne ₹ me kitne pcs laaye (jaise 500 polybag ₹950 me → ₹1.90/pc auto-calculate).',
        '"Packing Recipes" tab me Meesho/Flipkart ke liye 1 order me lagne wali packing items select karein — order dispatch hone par ye apne aap minus hote hain.',
      ],
    },
    {
      step: 'Step 3',
      title: 'Inventory: Design Add & Manufacturer Lot Inward',
      subtitle: 'Sirf wholesale purchase stock — koi selling price ya SKU typing nahi',
      to: '/inventory',
      cta: 'Products & Date Ledger Kholein',
      icon: Shirt,
      accent: 'brand',
      points: [
        '"+ New Design" me sirf Design Name (jaise 4-Way Lycra Track Pant), Manufacturer, Wholesale Cost/pc, Extra Tag Cost aur Color × Size (M, L, XL, XXL) quantity daalein.',
        'Jab dubara factory se naya maal aaye, usi design par "+ Add Lot" dabayein aur lot date + nayi quantity daalein. Weighted average rate apne aap update hota hai.',
        'Har product ke niche "Date-Wise Stock & Order Ledger" dikhta hai jisme Inward (+), Daily Orders (-), aur Return QC Hold sab date-wise ek jagah dikhta hai.',
      ],
    },
    {
      step: 'Step 4',
      title: 'Daily Orders & Returns Entry (Bina AWB / Customer Name)',
      subtitle: 'Roz shaam ko 30 second me pure din ka order & return record daalein',
      to: '/orders',
      cta: 'Orders & Packing Kholein',
      icon: PackageCheck,
      accent: 'accent',
      points: [
        '"+ Log Daily Orders / Returns" dabakar Platform (Meesho/Flipkart/Amazon), Date, aur har product ke kitne pcs dispatch hue wo daalein.',
        'Order save hote hi garment stock aur platform packing kit dono automatic minus ho jaate hain (Payout/pc optional hai — sirf stock track karna ho toh 0 chhod sakte hain).',
        'RTO ya Customer Return aane par "Today\'s Returns & RTO" tab use karein. Return entry karne par stock turant nahi badhta — pehle QC Queue me hold hota hai!',
      ],
    },
    {
      step: 'Step 5',
      title: 'Return QC & Wash Queue (Manual Checking System)',
      subtitle: 'Bina check kiye koi return piece sellable stock me nahi jayega',
      to: '/inventory',
      cta: 'Return QC Queue Kholein',
      icon: RotateCcw,
      accent: 'brand',
      points: [
        'Inventory → "Return QC & Wash Queue" me saare RTO aur Customer Returns alag dikhte hain (0 added to stock).',
        '✓ Add to Stock: Piece bilkul fresh hai → click karte hi sellable stock me +qty add ho jayega.',
        '🧼 Move to Wash → ✓ Washed & Add: Piece ganda hai ya repack chahiye → wash queue me rakhein, saaf hone ke baad stock me add karein.',
        '✕ Mark Damaged: Piece phata ya galat swap aaya → sellable stock me add nahi hoga, damage loss record ho jayega.',
      ],
    },
    {
      step: 'Step 6',
      title: 'Expenses, Bank Payouts & Dashboard Profit',
      subtitle: 'Kharcha, bank settlement aur asli kamai (Net Profit) ka pura hisab',
      to: '/expenses',
      cta: 'Expenses & Settlements Kholein',
      icon: Landmark,
      accent: 'accent',
      points: [
        'Expenses me wholesale bills, polybag purchase, aur Meesho/Flipkart Ads add karein (GST Input Credit bhi track hota hai).',
        '"Bank Settlements & Reconciliation" me jab bank me NEFT/UTR paisa aaye, "Record Bank Payout" se settled orders match karein.',
        'Dashboard par aapko True Net Profit (bina double-counting ke), Pending Receivable, Low Stock alerts, Price Calculator aur 1-Click CSV Excel download milta hai.',
      ],
    },
  ],
  english: [
    {
      step: 'Step 1',
      title: 'Settings & Business Profile Setup',
      subtitle: 'Save your store identity and default cost buffers first',
      to: '/settings',
      cta: 'Open Settings',
      icon: Settings,
      accent: 'brand',
      points: [
        'Set your Owner Name, Legal Business Name (NextStyle), and Brand Name (NestStyle).',
        'Add your 15-digit GSTIN (optional) to auto-detect state and keep reports ready.',
        'Configure default Packaging Cost, Return Buffer %, and Target Margin % used by the dashboard pricing calculator.',
      ],
    },
    {
      step: 'Step 2',
      title: 'Packaging & Platform Packing Recipes',
      subtitle: 'Track polybags, tags, labels & tape down to the last rupee',
      to: '/inventory',
      cta: 'Open Packaging Tab',
      icon: Package,
      accent: 'accent',
      points: [
        'Go to Inventory → Packaging & Consumables and click "One-Click Starter Kit" to load common Meesho/Flipkart/Amazon consumables.',
        'Use "+ Bundle" to enter bundle quantity & cost (e.g., 500 polybags for ₹950 → ₹1.90/pc auto-calculated).',
        'Set up a Packing Recipe per platform so every dispatched order auto-deducts exact polybags, tags, and labels.',
      ],
    },
    {
      step: 'Step 3',
      title: 'Inventory: Designs & Manufacturer Lot Inwards',
      subtitle: 'Strictly purchase-based stock — no selling price or SKU typing needed',
      to: '/inventory',
      cta: 'Open Products & Ledger',
      icon: Shirt,
      accent: 'brand',
      points: [
        'Click "+ New Design" and enter Design Name, Manufacturer, Wholesale Cost/pc, Extra Tag Cost, and Color × Size quantities.',
        'When fresh manufacturer stock arrives later, click "+ Add Lot" on the design card to record the lot date and incoming size counts.',
        'Review the embedded "Date-Wise Stock & Order Ledger" under every design showing Inwards (+), Orders (-), and Return QC Holds.',
      ],
    },
    {
      step: 'Step 4',
      title: 'Daily Orders & Returns Entry (No AWB Required)',
      subtitle: 'Log daily product-wise order and return totals in seconds',
      to: '/orders',
      cta: 'Open Orders & Packing',
      icon: PackageCheck,
      accent: 'accent',
      points: [
        'Click "+ Log Daily Orders / Returns", choose Platform & Date, and enter today’s quantity per product/size.',
        'Saving immediately deducts garment stock and platform packing kits (Payout/pc is optional if you only want stock deduction).',
        'Use the "Today’s Returns & RTO" tab to log returns — pieces are sent straight to QC Hold (never auto-added to sellable stock).',
      ],
    },
    {
      step: 'Step 5',
      title: 'Return QC & Wash Queue (Manual Inspection)',
      subtitle: 'Only verified fresh or washed garments re-enter sellable stock',
      to: '/inventory',
      cta: 'Open Return QC Queue',
      icon: RotateCcw,
      accent: 'brand',
      points: [
        'All RTO and Customer Returns wait in Inventory → "Return QC & Wash Queue" with 0 added to sellable stock.',
        '✓ Add to Stock: Piece is fresh and resellable → immediately increments sellable stock.',
        '🧼 Move to Wash → ✓ Washed & Add: Hold dirty/wrinkled items in Wash Queue, then restock after cleaning & repacking.',
        '✕ Mark Damaged: Permanently excludes torn/swapped items from sellable inventory and logs garment loss.',
      ],
    },
    {
      step: 'Step 6',
      title: 'Expenses, Bank Settlements & Dashboard',
      subtitle: 'Reconcile bank payouts, track GST ITC, and monitor True Net Profit',
      to: '/expenses',
      cta: 'Open Expenses & Settlements',
      icon: Landmark,
      accent: 'accent',
      points: [
        'Log wholesale bills, packaging purchases, and marketplace ads in Expenses (with GST Input Credit tracking).',
        'Use "Record Bank Payout" to match NEFT/UTR credits against delivered orders and track Pending Receivable.',
        'Visit Dashboard for True Net Business Profit, Low Stock alerts, Listing Price Calculator, and 1-Click CSV exports.',
      ],
    },
  ],
};

const QUICK_CHEATSHEET = {
  hinglish: [
    {
      action: '+ New Design / + Add Lot',
      where: 'Inventory → Products & Date Ledger',
      effect: 'Naya design ya factory se aaya naya maal add karta hai aur Date Ledger update karta hai.',
      badge: 'Stock +',
    },
    {
      action: '+ Today’s Orders (Dispatch)',
      where: 'Orders & Packing',
      effect: 'Aaj ke total orders record karta hai; garments aur packing kit apne aap minus hote hain.',
      badge: 'Stock -',
    },
    {
      action: 'Today’s Returns & RTO',
      where: 'Orders & Packing',
      effect: 'Return entry karta hai aur pieces ko seedha QC Hold me bhejta hai (0 auto-add).',
      badge: 'QC Hold',
    },
    {
      action: 'Add to Stock / Wash Hold / Damaged',
      where: 'Inventory → Ledger ya Return QC Queue',
      effect: 'Inspect karne ke baad fresh piece restock, wash hold ya damaged loss mark karta hai.',
      badge: 'QC Check',
    },
    {
      action: '+ Bundle / Packing Recipe',
      where: 'Inventory → Packaging & Recipes',
      effect: 'Polybag/label ka per-piece cost nikalta hai aur platform kit set karta hai.',
      badge: 'Packing',
    },
    {
      action: 'Record Bank Payout',
      where: 'Expenses & Settlements',
      effect: 'Bank UTR credit ko delivered orders se match karke Pending Receivable clear karta hai.',
      badge: 'Bank ₹',
    },
  ],
  english: [
    {
      action: '+ New Design / + Add Lot',
      where: 'Inventory → Products & Date Ledger',
      effect: 'Adds a new design or incoming manufacturer lot and logs it in the Date Ledger.',
      badge: 'Stock +',
    },
    {
      action: '+ Today’s Orders (Dispatch)',
      where: 'Orders & Packing',
      effect: 'Logs daily product-wise order counts and auto-deducts garments + packing kits.',
      badge: 'Stock -',
    },
    {
      action: 'Today’s Returns & RTO',
      where: 'Orders & Packing',
      effect: 'Logs RTO or Customer Returns and holds items in Return QC Queue (0 auto-restocked).',
      badge: 'QC Hold',
    },
    {
      action: 'Add to Stock / Wash Hold / Damaged',
      where: 'Inventory → Ledger or Return QC Queue',
      effect: 'Approves fresh pieces into stock, holds items for wash/repack, or logs damage loss.',
      badge: 'QC Check',
    },
    {
      action: '+ Bundle / Packing Recipe',
      where: 'Inventory → Packaging & Recipes',
      effect: 'Calculates per-piece polybag/label cost and sets auto-deduction kits per marketplace.',
      badge: 'Packing',
    },
    {
      action: 'Record Bank Payout',
      where: 'Expenses & Settlements',
      effect: 'Matches bank NEFT/UTR payouts to orders and clears Pending Receivable.',
      badge: 'Bank ₹',
    },
  ],
};

export default function GuidePage() {
  const [lang, setLang] = useState('hinglish');
  const sections = GUIDE_SECTIONS[lang];
  const flow = FLOW_STEPS[lang];
  const cheatSheet = QUICK_CHEATSHEET[lang];

  return (
    <div className="space-y-6">
      {/* 1. HERO BANNER WITH MEESHO / NESTSTYLE PALETTE ACCENTS */}
      <section className="relative overflow-hidden rounded-2xl border border-[#f43397]/30 bg-gradient-to-br from-[#130b2c] via-[#1c103a] to-[#2b092c] p-6 sm:p-7 shadow-[0_12px_40px_rgba(19,11,44,0.65)]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2.5 max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f43397]/40 bg-[#f43397]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#ffd5e9]">
              <BookOpen className="h-3.5 w-3.5 text-[#f43397]" />
              NestStyle Seller Guide • Easy Walkthrough
            </span>
            <h2 className="text-2xl sm:text-[28px] font-bold tracking-tight text-white">
              {lang === 'hinglish'
                ? 'Website Kaise Use Karein — Pura Seller Management Guide'
                : 'How to Use NestStyle Hub — Complete Seller Guide'}
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              {lang === 'hinglish'
                ? 'Simple bhasha me samjhein ki Inventory, Daily Orders, Return QC / Wash Hold, Expenses aur Bank Payout ek dusre se kaise jude hain.'
                : 'A simple step-by-step guide explaining how Inventory, Daily Orders, Return QC / Wash Hold, Expenses, and Bank Settlements work together.'}
            </p>
          </div>

          {/* Language Switcher Pill */}
          <div className="inline-flex self-start rounded-xl border border-white/[0.12] bg-[#0B0D14]/80 p-1 shrink-0">
            <button
              type="button"
              onClick={() => setLang('hinglish')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                lang === 'hinglish'
                  ? 'bg-[#f43397] text-white shadow-[0_0_18px_rgba(244,51,151,0.4)]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Simple Hinglish
            </button>
            <button
              type="button"
              onClick={() => setLang('english')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                lang === 'english'
                  ? 'bg-[#3c29b7] text-white shadow-[0_0_18px_rgba(120,113,255,0.4)]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Simple English
            </button>
          </div>
        </div>

        {/* Connected Workflow Strip */}
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {flow.map((item, idx) => (
            <div key={item} className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-xl border border-[#7871ff]/35 bg-[#130b2c]/85 px-3 py-1.5 text-xs font-semibold text-white">
                {item}
              </span>
              {idx < flow.length - 1 && (
                <ArrowRight className="h-3.5 w-3.5 text-[#f43397] shrink-0 hidden sm:inline" />
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 2. STEP-BY-STEP MANAGEMENT CARDS */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {sections.map((sec) => {
          const Icon = sec.icon;
          const isBrand = sec.accent === 'brand';
          return (
            <div
              key={sec.step}
              className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#111522] p-5 sm:p-6 shadow-[0_8px_30px_rgba(0,0,0,0.35)] hover:border-[#7871ff]/35 transition-colors"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                        isBrand
                          ? 'border-[#f43397]/35 bg-[#f43397]/15 text-[#f43397]'
                          : 'border-[#7871ff]/35 bg-[#3c29b7]/25 text-[#7871ff]'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          isBrand
                            ? 'bg-[#f43397]/15 text-[#ffd5e9] border border-[#f43397]/30'
                            : 'bg-[#3c29b7]/25 text-[#ccc3ff] border border-[#7871ff]/30'
                        }`}
                      >
                        {sec.step}
                      </span>
                      <h3 className="mt-1 text-base font-bold text-white">{sec.title}</h3>
                    </div>
                  </div>
                </div>

                <p className="text-xs font-medium text-slate-400">{sec.subtitle}</p>

                <ul className="space-y-2.5 rounded-xl border border-white/[0.06] bg-[#0D101B] p-4 text-xs sm:text-[13px] text-slate-200 leading-relaxed">
                  {sec.points.map((pt, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          isBrand ? 'text-[#f43397]' : 'text-[#7871ff]'
                        }`}
                      />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-4 flex justify-end border-t border-white/[0.06] pt-3.5">
                <Link
                  to={sec.to}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-colors ${
                    isBrand
                      ? 'bg-[#f43397] hover:bg-[#d6157a] shadow-[0_0_18px_rgba(244,51,151,0.3)]'
                      : 'bg-[#3c29b7] hover:bg-[#4e38d6] shadow-[0_0_18px_rgba(60,41,183,0.35)]'
                  }`}
                >
                  {sec.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          );
        })}
      </section>

      {/* 3. QUICK FEATURE CHEAT SHEET ("KISSE KYA HOTA HAIN?") */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111522] shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] bg-[#130b2c]/70 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-[#f43397]" />
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white">
                {lang === 'hinglish'
                  ? 'Quick Cheat-Sheet — Kisse Kya Hota Hai?'
                  : 'Quick Cheat-Sheet — What Every Button Does'}
              </h3>
              <p className="text-xs text-slate-400">
                {lang === 'hinglish'
                  ? 'Ek nazar me har button aur tab ka kaam samjhein'
                  : 'At-a-glance reference for every major workflow'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#f43397]/30 bg-[#f43397]/15 px-2.5 py-0.5 text-[#ffd5e9]">
              <Droplets className="h-3 w-3" /> QC Safe
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#7871ff]/30 bg-[#3c29b7]/25 px-2.5 py-0.5 text-[#ccc3ff]">
              <Calculator className="h-3 w-3" /> Auto Math
            </span>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto bg-[#0D101B]">
          <table className="min-w-full divide-y divide-white/[0.06] text-xs sm:text-sm">
            <thead className="bg-[#130b2c]/40 text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-5 py-3.5">Button / Action</th>
                <th className="px-4 py-3.5">Kahan Milega (Page / Tab)</th>
                <th className="px-4 py-3.5">Type</th>
                <th className="px-5 py-3.5">Kya Kaam Karta Hai</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {cheatSheet.map((row) => (
                <tr key={row.action} className="hover:bg-white/[0.02]">
                  <td className="px-5 py-3.5 font-semibold text-white whitespace-nowrap">
                    {row.action}
                  </td>
                  <td className="px-4 py-3.5 text-xs font-medium text-[#ccc3ff] whitespace-nowrap">
                    {row.where}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span className="rounded-full border border-[#f43397]/30 bg-[#f43397]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#ffd5e9]">
                      {row.badge}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-xs sm:text-sm text-slate-300">{row.effect}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-white/[0.06] bg-[#0D101B] md:hidden">
          {cheatSheet.map((row) => (
            <div key={row.action} className="p-4 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-white">{row.action}</span>
                <span className="rounded-full border border-[#f43397]/30 bg-[#f43397]/15 px-2 py-0.5 text-[10.5px] font-semibold text-[#ffd5e9]">
                  {row.badge}
                </span>
              </div>
              <p className="text-[11px] font-medium text-[#7871ff]">{row.where}</p>
              <p className="text-slate-300">{row.effect}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. QUICK START FOOTER LINKS */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-[#7871ff]/25 bg-[#130b2c]/60 p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#f43397]/35 bg-[#f43397]/15 text-[#f43397]">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-white">
              {lang === 'hinglish'
                ? 'Roz ka Simple Routine (2 Minute Daily)'
                : 'Simple 2-Minute Daily Routine'}
            </p>
            <p className="text-xs text-slate-300">
              {lang === 'hinglish'
                ? '1) Aaj ke orders daalein → 2) Aaye hue returns QC me check karein → 3) Bank payout aane par reconcile karein.'
                : '1) Log today’s dispatched orders → 2) Inspect returns in QC Queue → 3) Reconcile bank payouts when received.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#161B2E] px-3.5 py-2 text-xs font-semibold text-white hover:border-[#7871ff]/50"
          >
            <LayoutDashboard className="h-3.5 w-3.5 text-[#7871ff]" /> Dashboard
          </Link>
          <Link
            to="/inventory"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#161B2E] px-3.5 py-2 text-xs font-semibold text-white hover:border-[#f43397]/50"
          >
            <Boxes className="h-3.5 w-3.5 text-[#f43397]" /> Inventory
          </Link>
          <Link
            to="/expenses"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#161B2E] px-3.5 py-2 text-xs font-semibold text-white hover:border-[#7871ff]/50"
          >
            <Receipt className="h-3.5 w-3.5 text-emerald-400" /> Expenses
          </Link>
          <Link
            to="/orders"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#f43397] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#d6157a]"
          >
            <IndianRupee className="h-3.5 w-3.5" /> Start Logging
          </Link>
        </div>
      </section>
    </div>
  );
}
