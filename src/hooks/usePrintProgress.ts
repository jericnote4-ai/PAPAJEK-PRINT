import { useCallback, useEffect, useRef, useState } from 'react';

export function usePrintWithDashboardReturn(onCompleteToDashboard: () => void) {
  const [printingOpen, setPrintingOpen] = useState(false);
  const [progress, setProgress] = useState(0);
  const [label, setLabel] = useState('Preparing 300 DPI print sheet...');
  const timerRefs = useRef<number[]>([]);
  const finishedRef = useRef(false);

  const clearTimers = useCallback(() => {
    timerRefs.current.forEach((id) => window.clearTimeout(id));
    timerRefs.current = [];
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const finishAndReturn = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearTimers();
    setProgress(100);
    setLabel('Print complete — returning to Dashboard...');
    const doneTimer = window.setTimeout(() => {
      setPrintingOpen(false);
      setProgress(0);
      onCompleteToDashboard();
    }, 900);
    timerRefs.current.push(doneTimer);
  }, [clearTimers, onCompleteToDashboard]);

  const runPrintJob = useCallback(
    (executePrintDialog: () => Promise<void> | void) => {
      clearTimers();
      finishedRef.current = false;
      setPrintingOpen(true);
      setProgress(25);
      setLabel('Preparing 300 DPI print sheet...');

      const t1 = window.setTimeout(() => {
        setProgress(55);
        setLabel('Sending sheet to printer...');
      }, 150);
      timerRefs.current.push(t1);

      const handleAfterPrint = () => {
        window.removeEventListener('afterprint', handleAfterPrint);
        finishAndReturn();
      };
      window.addEventListener('afterprint', handleAfterPrint);

      const t2 = window.setTimeout(async () => {
        setProgress(78);
        setLabel('Printing in progress...');
        try {
          await executePrintDialog();
        } finally {
          const fallbackTimer = window.setTimeout(() => {
            window.removeEventListener('afterprint', handleAfterPrint);
            finishAndReturn();
          }, 300);
          timerRefs.current.push(fallbackTimer);
        }
      }, 280);
      timerRefs.current.push(t2);
    },
    [clearTimers, finishAndReturn]
  );

  const returnImmediately = useCallback(() => {
    clearTimers();
    finishedRef.current = true;
    setPrintingOpen(false);
    setProgress(0);
    onCompleteToDashboard();
  }, [clearTimers, onCompleteToDashboard]);

  return {
    printingOpen,
    progress,
    label,
    runPrintJob,
    returnImmediately,
  };
}
