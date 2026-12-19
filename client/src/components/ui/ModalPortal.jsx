import { useEffect } from 'react';
import { createPortal } from 'react-dom';

let activeModalCount = 0;
let savedBodyOverflow = '';
let savedHtmlOverflow = '';
let savedBodyPaddingRight = '';
let savedBodyOverscroll = '';
let savedHtmlOverscroll = '';

function acquireScrollLock() {
  if (typeof document === 'undefined') return;
  if (activeModalCount === 0) {
    const htmlEl = document.documentElement;
    const bodyEl = document.body;
    savedBodyOverflow = bodyEl.style.overflow;
    savedHtmlOverflow = htmlEl.style.overflow;
    savedBodyPaddingRight = bodyEl.style.paddingRight;
    savedBodyOverscroll = bodyEl.style.overscrollBehavior;
    savedHtmlOverscroll = htmlEl.style.overscrollBehavior;
    const scrollbarWidth = window.innerWidth - htmlEl.clientWidth;
    if (scrollbarWidth > 0) {
      const computedPad = Number.parseFloat(window.getComputedStyle(bodyEl).paddingRight) || 0;
      bodyEl.style.paddingRight = `${computedPad + scrollbarWidth}px`;
    }
    htmlEl.style.overflow = 'hidden';
    bodyEl.style.overflow = 'hidden';
    htmlEl.style.overscrollBehavior = 'none';
    bodyEl.style.overscrollBehavior = 'none';
  }
  activeModalCount += 1;
}

function releaseScrollLock() {
  if (typeof document === 'undefined') return;
  activeModalCount = Math.max(0, activeModalCount - 1);
  if (activeModalCount === 0) {
    const htmlEl = document.documentElement;
    const bodyEl = document.body;
    htmlEl.style.overflow = savedHtmlOverflow;
    bodyEl.style.overflow = savedBodyOverflow;
    bodyEl.style.paddingRight = savedBodyPaddingRight;
    htmlEl.style.overscrollBehavior = savedHtmlOverscroll;
    bodyEl.style.overscrollBehavior = savedBodyOverscroll;
  }
}

export default function ModalPortal({
  children,
  onBackdropClick,
  className = '',
  align = 'center',
  zIndexClass = 'z-[1200]',
  raw = false,
}) {
  useEffect(() => {
    acquireScrollLock();
    return () => {
      releaseScrollLock();
    };
  }, []);

  if (typeof document === 'undefined') return null;

  if (raw) {
    return createPortal(children, document.body);
  }

  const alignCls =
    align === 'top'
      ? 'items-start pt-14 sm:pt-20'
      : 'items-center';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      onClick={onBackdropClick}
      className={`fixed inset-0 ${zIndexClass} flex justify-center ${alignCls} bg-slate-900/55 p-3 sm:p-5 backdrop-blur-sm overscroll-contain ${className}`}
    >
      {children}
    </div>,
    document.body
  );
}
