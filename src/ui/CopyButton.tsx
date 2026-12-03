import { useEffect, useRef, useState } from 'react';

/**
 * Copies text to the clipboard. Where the page isn't allowed to (some embedded views), it shows the
 * text selected in a box instead, ready for Ctrl/Cmd+C.
 */
export function CopyButton({ label, getText, className = '' }: { label: string; getText: () => string; className?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const [text, setText] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (state === 'manual') box.current?.select();
    if (state !== 'copied') return;
    const t = setTimeout(() => setState('idle'), 2000);
    return () => clearTimeout(t);
  }, [state]);

  const copy = async () => {
    const t = getText();
    setText(t);
    try {
      await navigator.clipboard.writeText(t);
      setState('copied');
    } catch {
      setState('manual');
    }
  };

  return (
    <div className={className}>
      <button onClick={copy} className="w-full rounded border border-slate-600 px-2 py-1 text-xs text-slate-200 hover:bg-slate-800">
        {state === 'copied' ? 'Copied ✓' : label}
      </button>
      {state === 'manual' && (
        <div className="mt-1 space-y-1">
          <p className="text-[11px] text-amber-300">Copying isn't allowed here: press Ctrl+C (⌘C on a Mac) to copy the selected text, then paste it in the chat.</p>
          <textarea ref={box} readOnly value={text} onFocus={(e) => e.currentTarget.select()} className="h-24 w-full rounded border border-slate-600 bg-slate-950 p-1 font-mono text-[10px] text-slate-200" />
          <button onClick={() => setState('idle')} className="text-[11px] text-slate-400 underline">Close</button>
        </div>
      )}
    </div>
  );
}
